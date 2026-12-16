"""Read legacy Word 97-2003 (.doc) text without Word, keeping the table cells.

Generic converters (textutil, antiword...) drop empty table cells, and in the
service cards the column is the meaning: an empty cell says "this stage was not
replaced". Word stores the text with a cell mark (0x07) after every cell, so the
text is read straight from the file's piece table instead.

Standard library only.
"""
import struct

FREE = 0xFFFFFFFA  # sector numbers at or above this are markers, not sectors


class OleFile:
    """Minimal reader for the OLE2 container that holds a .doc file."""

    def __init__(self, data: bytes):
        if data[:8] != b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1":
            raise ValueError("not an OLE2 (Word 97-2003) file")
        self.data = data
        sector_shift, mini_shift = struct.unpack_from("<2H", data, 0x1E)
        self.size, self.mini_size = 1 << sector_shift, 1 << mini_shift
        directory, = struct.unpack_from("<I", data, 0x30)
        self.cutoff, mini_fat, _, difat, _ = struct.unpack_from("<5I", data, 0x38)
        fat_sectors = [s for s in struct.unpack_from("<109I", data, 0x4C) if s < FREE]
        per = self.size // 4
        while difat < FREE:
            block = struct.unpack("<%dI" % per, self._sector(difat))
            fat_sectors += [s for s in block[:-1] if s < FREE]
            difat = block[-1]
        self.fat = []
        for sector in fat_sectors:
            self.fat += struct.unpack("<%dI" % per, self._sector(sector))
        self.entries = {}
        raw = self._chain(directory)
        for i in range(0, len(raw) - 127, 128):
            length, = struct.unpack_from("<H", raw, i + 64)
            if not length:
                continue
            name = raw[i:i + length - 2].decode("utf-16le", "replace")
            start, size = struct.unpack_from("<2I", raw, i + 116)
            self.entries.setdefault(name, (raw[i + 66], start, size))
        root = next(e for e in self.entries.values() if e[0] == 5)
        self.mini_stream = self._chain(root[1]) if root[1] < FREE else b""
        table = self._chain(mini_fat) if mini_fat < FREE else b""
        self.mini_fat = struct.unpack("<%dI" % (len(table) // 4), table)

    def _sector(self, number: int) -> bytes:
        offset = (number + 1) * self.size
        return self.data[offset:offset + self.size].ljust(self.size, b"\0")

    def _chain(self, sector: int) -> bytes:
        out, seen = [], 0
        while sector < FREE:
            out.append(self._sector(sector))
            sector = self.fat[sector]
            seen += 1
            if seen > len(self.fat):
                raise ValueError("damaged sector chain")
        return b"".join(out)

    def stream(self, name: str) -> bytes:
        _, start, size = self.entries[name]
        if size >= self.cutoff:
            return self._chain(start)[:size]
        out, sector = [], start
        while sector < FREE and len(out) <= len(self.mini_fat):
            out.append(self.mini_stream[sector * self.mini_size:(sector + 1) * self.mini_size])
            sector = self.mini_fat[sector]
        return b"".join(out)[:size]


def word_text(path: str) -> str:
    """Main document text. Paragraphs end with \\r; table cells and rows end with \\x07."""
    with open(path, "rb") as handle:
        ole = OleFile(handle.read())
    document = ole.stream("WordDocument")
    flags, = struct.unpack_from("<H", document, 0x0A)
    if flags & 0x0100:
        raise ValueError("the document is password protected")
    table = ole.stream("1Table" if flags & 0x0200 else "0Table")
    length, = struct.unpack_from("<i", document, 0x4C)
    offset, size = struct.unpack_from("<2I", document, 0x1A2)
    clx, i = table[offset:offset + size], 0
    while clx[i] == 1:  # formatting runs stored before the piece table
        i += 3 + struct.unpack_from("<H", clx, i + 1)[0]
    if clx[i] != 2:
        raise ValueError("the document has no piece table")
    size, = struct.unpack_from("<I", clx, i + 1)
    pieces = clx[i + 5:i + 5 + size]
    count = (size - 4) // 12
    bounds = struct.unpack_from("<%dI" % (count + 1), pieces, 0)
    out = []
    for k in range(count):
        position, = struct.unpack_from("<I", pieces, 4 * (count + 1) + 8 * k + 2)
        chars = bounds[k + 1] - bounds[k]
        if position & 0x40000000:
            start = (position & 0x3FFFFFFF) // 2
            out.append(document[start:start + chars].decode("cp1256", "replace"))
        else:
            out.append(document[position:position + 2 * chars].decode("utf-16le", "replace"))
    return "".join(out)[:length]
