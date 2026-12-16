#!/usr/bin/env python3
"""Convert the وتر تك legacy files into files ManzomaERP can import.

    python3 Script/convert_mostafa_data.py [SOURCE] [--out Script/output]

SOURCE defaults to ~/Desktop/MostafaERPData. It is only read, never changed.
Needs `pip install xlrd` for the three .xls sheets.

What is read
  وتر تك عملاء/**/*.doc   one service card per installed filter
  حوافز.xls               visits per month, with the technician, and the overdue list
  مديونيات.xls            money customers owe
  اقساط.xls               instalments: red text is paid, blue text is still owed

What is written (import in this order from the app's import screens)
  1-products.csv            filter models and cartridges
  maintenance-profiles.json replacement schedules (Script/build_company.py creates them)
  2-customers.csv           customers, notes and opening balances
  3-customer-units-NN.csv   filters with their full replacement history
  review.csv                every row a person should check, and what was done with it
  summary.json              control totals, used to prove nothing was lost
  codes.json                keeps customer/filter codes stable when the script runs again

The output is private customer data: Script/output is git-ignored.
"""
import argparse
import collections
import csv
import datetime as dt
import difflib
import functools
import json
import os
import re
import sys
import unicodedata

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from legacy_office import word_text  # noqa: E402

# Card column order. Months are the company's own habit, rounded from the gaps
# between ~64,000 recorded replacements (medians: 3.2, 3.8, 6.4, 6.5, 31, 35, 36, 33).
STAGES = [
    ("s5m", "شمعة 5 ميكرون (5m)", "5 micron sediment", "SH-5M", 3),
    ("s1m", "شمعة 1 ميكرون (1m)", "1 micron sediment", "SH-1M", 4),
    ("carbon", "شمعة كربون", "Carbon", "SH-CARBON", 6),
    ("block", "شمعة بلوك", "Carbon block", "SH-BLOCK", 6),
    ("post", "شمعة بوست", "Post carbon", "SH-POST", 30),
    ("calcite", "شمعة كالسيت", "Calcite", "SH-CALCITE", 36),
    ("infrared", "شمعة انفراريد", "Infrared", "SH-INFRARED", 36),
    ("membrane", "ممبرين", "Membrane", "SH-MEMBRANE", 36),
]
KEYS = [stage[0] for stage in STAGES]
SHORT = ["5m", "1m", "كربون", "بلوك", "بوست", "كالسيت", "انفراريد", "ممبرين"]
LONG_LIFE = set(KEYS[4:])
# Only stages a card really uses are scheduled, so nobody is chased for a part
# the filter does not have. Four schedules cover every card.
PROFILES = [
    ("أساسي", ["s5m", "carbon", "block"]),
    ("أساسي مع 1m", ["s5m", "s1m", "carbon", "block"]),
    ("7 مراحل", [k for k in KEYS if k != "s1m"]),
    ("7 مراحل مع 1m", list(KEYS)),
]
# Spellings of the same model. Anything else used on fewer than 5 cards goes to
# "other", and the original wording stays in the filter's notes.
MODELS = [
    ("FLT-OUT", "فلتر خارجي", "خارجي خارحي خلرجي خاجي تانك_خارجي"),
    ("FLT-BELLA", "فلتر بيلا", "بيلا"),
    ("FLT-HEALTHY", "فلتر هيلثي لايف", "هيلثي هيلثي_لايف هيلثي_ليف هيثي_لايف هليلثي هيلثيلايف"),
    ("FLT-5", "فلتر خماسي", "خماسي جهاز_خماسي 5مراحل 5_مراحل"),
    ("FLT-5OUT", "فلتر خماسي خارجي", "خماسي_خارجي خارجي_خماسي"),
    ("FLT-3", "فلتر ثلاثي", "ثلاثي"),
    ("FLT-ORIGINAL", "فلتر اورجينال", "اورجينال اوريجنال"),
    ("FLT-AQUAJET", "فلتر اكوا جيت", "اكوا_جيت اكواجيت"),
    ("FLT-AQUAMAN", "فلتر اكوا مان", "اكوا_مان اكوامان"),
    ("FLT-AQUAFIT", "فلتر اكوا فيت", "اكوا_فيت اكوافيت"),
    ("FLT-AQUAPLUS", "فلتر اكوا بلاس", "اكوا_بلاس اكوابلاس"),
    ("FLT-VERONA", "فلتر فيرونا", "فيرونا"),
    ("FLT-ULTRA", "فلتر الترا", "الترا"),
    ("FLT-SULTRA", "فلتر سوبر الترا", "سوبر_الترا"),
    ("FLT-USOFT", "فلتر الترا سوفت", "الترا_سوفت التراسوفت"),
    ("FLT-STARLITE", "فلتر ستار لايت", "ستار_لايت"),
    ("FLT-STAR", "فلتر ستار", "ستار"),
    ("FLT-WHITE", "فلتر وايت", "وايت"),
    ("FLT-BLUESKY", "فلتر بلو سكاي", "بلوسكاي بلو_سكاي"),
    ("FLT-STAND", "فلتر استاند", "استاند"),
    ("FLT-MAXTRA", "فلتر ماكسترا", "ماكسترا"),
    ("FLT-SQUALITY", "فلتر سوبر كواليتي", "سوبر_كواليتي سوبر_كوالتي"),
    ("FLT-WGUARD", "فلتر ووتر جارد", "ووتر_جارد وتر_جارد ووتر_جارد_ازرق جارد"),
    ("FLT-COGEN", "فلتر كوجين", "كوجين"),
    ("FLT-MAN", "فلتر مان", "مان"),
]
OTHER_MODEL = ("FLT-OTHER", "فلتر مياه (نوع آخر)")
UNKNOWN_MODEL = ("FLT-UNKNOWN", "فلتر مياه (النوع غير مسجل)")

FIRST_YEAR = 2012
TITLES = set("الحاج الحاجه حاج حاجه م د ا ك دكتور الدكتور مهندس المهندس استاذ الاستاذ كابتن الشيخ مدام".split())


# ── Text helpers ────────────────────────────────────────────────────────────
def clean(value) -> str:
    text = unicodedata.normalize("NFC", str(value or ""))
    text = re.sub("[‎‏‪-‮\x00-\x08\x0b-\x1f]", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def fold(value) -> str:
    """Spelling-insensitive Arabic: ى/ي, ة/ه, hamzas, joined عبد and ابو."""
    text = re.sub("[ً-ْـ]", "", clean(value))
    text = re.sub("[إأآٱ]", "ا", text)
    text = text.translate(str.maketrans("ىةؤئگ", "يهويك"))
    text = re.sub(r"[^\w\s]|_", " ", text)
    text = re.sub(r"(?<=[^\W\d])(\d+)", r" \1", text)
    text = re.sub(r"\b(عبد|ابو)\s+(?=\S)", r"\1", text)
    return re.sub(r"\s+", " ", text).strip()


@functools.lru_cache(maxsize=None)
def person(value):
    """(name words, device number): 'الحاج/محمد علي2' -> (('محمد','علي'), 2)."""
    words, number = fold(value).split(), 0
    if len(words) > 1 and words[-1].isdigit():
        number = int(words.pop())
    while len(words) > 1 and words[0] in TITLES:
        words.pop(0)
    return tuple(words), number


@functools.lru_cache(maxsize=None)
def place(value) -> str:
    text = fold(value).replace(" ", "").replace("ث", "ت")
    return re.sub("^(ال)", "", text)


@functools.lru_cache(maxsize=None)
def same_place(a, b) -> bool:
    a, b = place(a), place(b)
    return bool(a and b) and (a == b or a in b or b in a or difflib.SequenceMatcher(None, a, b).ratio() >= 0.85)


@functools.lru_cache(maxsize=None)
def alike(a, b) -> bool:
    return a == b or (min(len(a), len(b)) >= 4 and difflib.SequenceMatcher(None, a, b).ratio() >= 0.8)


def shared_words(a, b) -> int:
    """Words the names share in the same order; 0 when the first names differ."""
    if not a or not b or not alike(a[0], b[0]):
        return 0
    row = [0] * (len(b) + 1)
    for x in a:
        last = 0
        for j, y in enumerate(b):
            last, row[j + 1] = row[j + 1], last + 1 if alike(x, y) else max(row[j + 1], row[j])
    return row[-1]


# ── Dates ───────────────────────────────────────────────────────────────────
STRICT = re.compile(r"(\d{1,2})/(\d{1,2})/(20[12]\d)(?!\d(?!\d?/))")
LOOSE = re.compile(r"(\d{1,2})/\*?(\d{1,2})(?:/(\d*))?/?")


def make_date(year, month, day):
    try:
        return dt.date(int(year), int(month), int(day))
    except ValueError:
        return None


def split_cell(text, today):
    """(good dates, broken dates as (day, month, year text, original), other text)."""
    good, broken = [], []

    def strict(match):
        found = make_date(match[3], match[2], match[1])
        if found and found.year >= FIRST_YEAR and found <= today:
            good.append(found)
        else:
            broken.append((int(match[1]), int(match[2]), match[3], match[0]))
        return " "

    def loose(match):
        broken.append((int(match[1]), int(match[2]), match[3] or "", match[0]))
        return " "

    rest = LOOSE.sub(loose, STRICT.sub(strict, text))
    return good, broken, clean(rest).strip(" .={}()-/")


def repair(token, row_dates, before, after, today):
    """A mistyped date, only when the same row or the rows around it leave one answer."""
    day, month, year, _ = token
    same_day = {d for d in row_dates if (d.day, d.month) == (day, month)}
    if len(same_day) == 1:
        return same_day.pop()
    if (day, month) == (29, 2) and year.isdigit() and FIRST_YEAR <= int(year) <= today.year:
        return dt.date(int(year), 2, 28)  # 29/2 in a year without one
    if year == "2029":  # 9 sits above 6 on the number pad; the sheets confirm these are 2026
        found = make_date(2026, month, day)
        if found and found <= today and (not before or found >= before) and (not after or found <= after):
            return found
    options = [d for y in range(FIRST_YEAR, today.year + 1)
               if (d := make_date(y, month, day)) and d <= today and (not before or d >= before) and (not after or d <= after)]
    if not (before or after):
        return None
    if year and len(options) > 1:
        closeness = lambda d: difflib.SequenceMatcher(None, year, str(d.year)).ratio()
        best = max(map(closeness, options))
        options = [d for d in options if closeness(d) == best]
    return options[0] if len(options) == 1 else None


def shifted_year(days, before, earlier, after, today):
    """The same days one year later or earlier, when only that fits between the rows around them.

    Typing last year's number in January is the usual mistake: 7/1/2020 between 10/2020 and 4/2021.
    """
    if not before or (before <= days[-1] and (not after or days[-1] <= after)):
        return None
    moved = []
    for step in (1, -1):
        new = [make_date(d.year + step, d.month, d.day) for d in days]
        if all(new) and before <= new[0] and new[-1] <= (after or today):
            moved.append(new)
    if len(moved) != 1:
        return None
    if not after and ((moved[0][0] - before).days > 200 or not earlier or not 0 <= (before - earlier).days <= 250):
        return None  # last row: the row above it must look right too
    return moved[0]


# ── Service cards ───────────────────────────────────────────────────────────
class Visits(dict):
    """date -> {'stages': set, 'notes': [..], 'tech': str}"""

    def at(self, day):
        return self.setdefault(day, {"stages": set(), "notes": [], "tech": ""})


def read_card(path, relative, today, review):
    text = word_text(path)
    start = text.find("5m")
    if start < 0:
        raise ValueError("the card has no maintenance table")
    head, cells = text[:start].replace("\x07", " "), text[start:].split("\x07")

    def field(pattern):
        found = re.search(pattern, head, re.S)
        return clean(found[1]).strip(" .:") if found else ""

    parts = relative.split("/")
    card = {
        "path": relative, "area": clean(parts[-2]), "file": clean(re.sub(r"\.doc$", "", parts[-1], flags=re.I)),
        "name": field(r"الاسم\s*[:/]?([^\r]*)"), "address": field(r"العنوان\s*[:/]?([^\r]*)"),
        "phone": field(r"رقم\s*الت\S*?\s*:([^\r]*)") or field(r"رقم\s*(?:التليفون|التيلفون)\s*([^\r]*)"),
        "model": field(r"نوع\s*الجهاز\s*[:/]?([^\r]*?)(?:تاريخ\s*التركيب|\r|$)"),
        "visits": Visits(), "notes": [], "installed": None,
    }
    for line in head.split("\r"):
        line = clean(line).strip(' "')
        if line and "شهادة متابع" not in line and not re.match(r"/?\s*(الاسم|العنوان|رقم\s*الت|نوع\s*الجهاز)", line):
            card["notes"].append(line)

    def flag(issue, detail, action):
        review.append(["بطاقة", relative, card["name"] or card["file"], issue, detail, action])

    rows = []
    for k in range(10, len(cells), 10):
        row = [clean(re.sub(r"[\r\n]+", " ", cell)) for cell in cells[k:k + 9]]
        if any(row):
            rows.append((row + [""] * 9)[:9])
    parsed = [[split_cell(cell, today) for cell in row[:8]] for row in rows]
    known = [sorted({d for good, _, _ in row for d in good}) for row in parsed]
    for i, days in enumerate(known):
        if not days:
            continue
        above = [known[j][-1] for j in range(i - 1, -1, -1) if known[j]][:2] + [None, None]
        below = next((known[j][0] for j in range(i + 1, len(known)) if known[j]), None)
        new = shifted_year(days, above[0], above[1], below, today)
        if new:
            change = dict(zip(days, new))
            parsed[i] = [([change[d] for d in good], broken, rest) for good, broken, rest in parsed[i]]
            known[i] = new
            rows[i][8] = " · ".join(filter(None, [rows[i][8], f"مكتوب في البطاقة {days[-1].day}/{days[-1].month}/{days[-1].year}"]))
            flag("سنة مكتوبة خطأ", f"{days[-1]} بين {above[0]} و {below or 'آخر صف'}", f"سُجل {new[-1]}")
    for i, row in enumerate(parsed):
        before = next((known[j][-1] for j in range(i - 1, -1, -1) if known[j]), None)
        after = next((known[j][0] for j in range(i + 1, len(known)) if known[j]), None)
        day_notes, dates = [], set(known[i])
        for column, (good, broken, rest) in enumerate(row):
            for token in broken:
                fixed = repair(token, known[i], before, after, today)
                if fixed:
                    good = good + [fixed]
                    dates.add(fixed)
                    flag("تاريخ مكتوب خطأ", f"{SHORT[column]}: {token[3]}", f"سُجل {fixed}")
                else:
                    day_notes.append(f"{SHORT[column]}: {token[3]}")
                    flag("تاريخ غير مفهوم", f"{SHORT[column]}: {token[3]}", "لم يُسجل كتاريخ، محفوظ في الملاحظات")
            for found in good:
                card["visits"].at(found)["stages"].add(KEYS[column])
            if rest:
                day_notes.append(f"{SHORT[column]}: {rest}")
        if rows[i][8]:
            day_notes.append(rows[i][8])
        if day_notes and dates:
            card["visits"].at(max(dates))["notes"] += day_notes
        elif day_notes:
            card["notes"].append("ملاحظة بدون تاريخ: " + " / ".join(day_notes))
        if known[i] and before and after and before <= after and not (before <= known[i][-1] <= after) \
                and min(abs((known[i][-1] - before).days), abs((known[i][-1] - after).days)) > 120:  # nearer rows are just swapped
            flag("ترتيب التواريخ غير منطقي", f"{known[i][-1]} بين {before} و {after}", "سُجل كما هو")

    written = field(r"تاريخ\s*التركيب([^\r]*)")
    good, broken, rest = split_cell(written, today)
    first = min(card["visits"], default=None)
    if broken and not good:
        fixed = repair(broken[0], [], None, first, today) if broken[0][2] else None
        if fixed and first and (first - fixed).days <= 400:
            good = [fixed]
            flag("تاريخ تركيب مكتوب خطأ", broken[0][3], f"سُجل {fixed}")
        else:
            card["notes"].append(f"تاريخ التركيب المكتوب: {broken[0][3]}")
            flag("تاريخ تركيب غير مفهوم", broken[0][3], "محفوظ في الملاحظات")
    if rest:
        card["notes"].append(rest)
    card["installed"] = min(good) if good else None
    return card


def read_cards(root, today, review):
    cards, empty = [], 0
    for folder, _, files in os.walk(root):
        for name in files:
            if not name.lower().endswith(".doc") or name.startswith("~$"):
                continue
            path = os.path.join(folder, name)
            relative = unicodedata.normalize("NFC", os.path.relpath(path, root)).replace(os.sep, "/")
            try:
                card = read_card(path, relative, today, review)
            except Exception as error:  # one damaged card must not hide behind the others
                review.append(["بطاقة", relative, "", "ملف لم يُقرأ", str(error), "لم يُستورد"])
                print(f"UNREADABLE {relative}: {error}", file=sys.stderr)
                continue
            if not card["name"] and not card["visits"] and not card["phone"]:
                empty += 1
                review.append(["بطاقة", relative, card["file"], "نموذج فارغ", "بدون اسم أو تواريخ", "لم يُستورد"])
                continue
            cards.append(card)
    cards.sort(key=lambda card: card["path"])
    return cards, empty


# ── Spreadsheets ────────────────────────────────────────────────────────────
def read_sheets(root, today, review):
    try:
        import xlrd
    except ImportError:
        sys.exit("The .xls sheets need xlrd:  python3 -m pip install xlrd")

    def day(value):
        if isinstance(value, float) and 36000 < value < 60000:
            return xlrd.xldate_as_datetime(value, 0).date()
        return None

    visits, debts, instalments = [], [], []
    for sheet in xlrd.open_workbook(os.path.join(root, "حوافز.xls")).sheets():
        for r in range(1, sheet.nrows):
            values = sheet.row_values(r)
            if not clean(values[0]):
                continue
            source = f"حوافز.xls / {clean(sheet.name)} / {r + 1}"
            when = day(values[1])
            stages = {}
            for column, key in enumerate(KEYS):
                found = day(values[3 + column])
                if found:
                    stages[key] = found
            if when and when > today:
                fixed = [make_date(y, when.month, when.day) for y in (today.year, today.year - 1)]
                fixed = next((d for d in fixed if d and d <= today), None)
                review.append(["كشف زيارات", source, clean(values[0]), "تاريخ في المستقبل", str(when), f"سُجل {fixed}"])
                stages = {key: fixed if d == when else d for key, d in stages.items()}
                when = fixed
            stages = {key: d for key, d in stages.items() if d <= today}
            name = clean(values[0])
            phone = " ".join(re.findall(r"\d{7,}", name))
            note = [clean(values[11])] if clean(values[11]) else []
            extra = re.search(r"(\S*هتتصل|\S*هيتصل)", name)
            if extra:
                note.append(extra[1])
            name = clean(re.sub(r"/?\s*\d{7,}|\S*هتتصل|\S*هيتصل|\d{1,2}/\d{1,2}", " ", name)).strip(" /")
            visits.append({"source": source, "name": name, "phone": phone, "date": when, "area": clean(values[2]),
                           "stages": stages, "note": " / ".join(note), "tech": tidy_technician(values[12])})

    sheet = xlrd.open_workbook(os.path.join(root, "مديونيات.xls")).sheet_by_index(0)
    for r in range(1, sheet.nrows):
        name, when, amount, kind = (sheet.row_values(r) + [""] * 4)[:4]
        if not clean(name):
            continue
        source, when = f"مديونيات.xls / {r + 1}", day(when)
        if not isinstance(amount, float) or amount <= 0:
            review.append(["مديونيات", source, clean(name), "مبلغ غير واضح", clean(amount), "لم يُسجل"])
            continue
        if when and when > today:
            fixed = make_date(today.year, when.month, when.day)
            review.append(["مديونيات", source, clean(name), "تاريخ في المستقبل", str(when), f"كُتب {fixed}"])
            when = fixed
        label = {"ص": "صيانة"}.get(clean(kind), clean(kind))
        if isinstance(kind, float):
            review.append(["مديونيات", source, clean(name), "رقم إضافي بجانب المبلغ", f"{amount:g} ثم {kind:g}", f"سُجل {amount:g} فقط"])
            label = f"مكتوب بجانبه {kind:g}"
        debts.append({"source": source, "name": clean(name), "amount": amount,
                      "text": f"مديونية {amount:g} بتاريخ {when or 'غير مسجل'}" + (f" ({label})" if label else "")})

    book = xlrd.open_workbook(os.path.join(root, "اقساط.xls"), formatting_info=True)
    sheet = book.sheet_by_index(0)
    for r in range(1, sheet.nrows):
        name = clean(sheet.cell_value(r, 0))
        if not name:
            continue
        source, paid, owed, order, remarks = f"اقساط.xls / {r + 1}", [], [], "", []
        for c in range(1, 13):
            cell = sheet.cell(r, c)
            if cell.ctype == xlrd.XL_CELL_TEXT and clean(cell.value):
                remarks.append(clean(cell.value))
            if cell.ctype != xlrd.XL_CELL_NUMBER:
                continue
            colour = book.font_list[book.xf_list[cell.xf_index].font_index].colour_index
            if colour not in (10, 12):
                review.append(["اقساط", source, name, "لون غير معروف", f"قسط {c}: {cell.value:g}", "حُسب كغير مدفوع"])
            (paid if colour == 10 else owed).append(cell.value)
            order += "P" if colour == 10 else "O"
        down = sheet.cell_value(r, 13)
        down = down if isinstance(down, float) else 0
        if "OP" in order:
            review.append(["اقساط", source, name, "قسط غير مدفوع قبل قسط مدفوع", f"مدفوع {sum(paid):g} / متبقي {sum(owed):g}", "سُجل المتبقي حسب الألوان، يرجى المراجعة"])
        if remarks:
            review.append(["اقساط", source, name, "ملاحظة مكتوبة داخل الأقساط", " ".join(remarks), "محفوظة في الملاحظات"])
        listed = lambda items: " + ".join(f"{n}×{v:g}" for v, n in collections.Counter(items).items()) or "0"
        instalments.append({"source": source, "name": name, "amount": sum(owed), "paid": sum(paid), "down": down,
                            "text": f"أقساط: مقدم {down:g}، مدفوع {listed(paid)}، متبقي {listed(owed)} = {sum(owed):g}"
                                    + (f" ({' '.join(remarks)})" if remarks else "")})
    return visits, debts, instalments


def tidy_technician(value):
    name = fold(value)
    return {"ابوشادي": "ابوشادي", "الجندي": "الجندي", "فواد": "فؤاد", "علي": "علي"}.get(name, clean(value))


# ── Matching ────────────────────────────────────────────────────────────────
class Directory:
    """Finds the card a spreadsheet row talks about."""

    def __init__(self, cards):
        self.people = [(card, {person(card["name"]), person(card["file"])}) for card in cards]
        self.by_day = collections.defaultdict(list)
        for entry in self.people:
            for when in {*entry[0]["visits"], entry[0]["installed"]} - {None}:
                self.by_day[when].append(entry)

    @staticmethod
    def score(words, entry):
        """(shared words, shorter name's length) for the closest of the card's two names."""
        return max(((shared_words(words, other), min(len(words), len(other))) for other, _ in entry[1]),
                   key=lambda s: (s[0] / max(s[1], 1), s[0]))

    def visit(self, row):
        """(cards, how): the cards this visit belongs to. Several cards only when all of them already show it."""
        words, number = person(row["name"])
        nearby = []
        if row["date"]:
            for shift in (0, -1, 1):
                nearby += [(abs(shift), entry) for entry in self.by_day.get(row["date"] + dt.timedelta(shift), [])]
        ranked = []
        for shift, entry in nearby:
            shared, shorter = self.score(words, entry)
            local = same_place(row["area"], entry[0]["area"])
            whole = shared == shorter and (shared >= 2 or local)
            if whole or (local and shared >= 2 and shared / shorter >= 0.66):
                right_number = any(n == number for _, n in entry[1])
                ranked.append(((whole, local, shared, right_number, -shift), entry[0]))
        ranked.sort(key=lambda item: item[0], reverse=True)
        if ranked:
            return list({id(card): card for rank, card in ranked if rank == ranked[0][0]}.values()), "dated"
        exact = [entry for entry in self.people if any(other == words for other, _ in entry[1])]
        local = [entry for entry in exact if same_place(row["area"], entry[0]["area"])]
        numbered = [entry for entry in local if any(n == number for _, n in entry[1])]
        for group in (numbered, local, exact if len(words) >= 3 else []):
            if len(group) == 1:
                return [group[0][0]], "exact"
        if local:  # several filters under one name: continue the one serviced last before this visit
            def last_before(entry):
                return max((d for d in entry[0]["visits"] if not row["date"] or d <= row["date"]), default=dt.date.min)
            return [max(numbered or local, key=last_before)[0]], "same_name"
        similar = []
        for entry in self.people:
            if same_place(row["area"], entry[0]["area"]):
                shared, shorter = self.score(words, entry)
                if shared == shorter and shared >= 2:
                    similar.append((shared, entry[0]))
        strong = [card for shared, card in similar if shared >= 3]
        if not exact and len(strong) == 1:
            return strong, "similar"
        return [], "، ".join(f"{card['name']} ({card['area']})" for card in [e[0] for e in exact] + [c for _, c in similar][:5])


def find_customer(name, customers):
    """Money goes to a customer only on a clear name; otherwise candidates are listed."""
    words, number = person(name)
    people = [(customer, {person(n)[0] for n in customer["names"]}) for customer in customers]
    exact = [customer for customer, names in people if words in names]
    if len(exact) == 1:
        return exact[0], "exact", []
    close = []
    for customer, names in people:
        for other in names:
            shared = shared_words(words, other)
            if shared >= 2 and shared == min(len(words), len(other)):
                close.append((shared, customer))
                break
    strong = [customer for shared, customer in close if shared >= 3]
    if not exact and len(strong) == 1:
        return strong[0], "similar", []
    return None, None, exact or [customer for _, customer in close]


# ── Building the import ─────────────────────────────────────────────────────
def phones(text):
    """(mobile, other phone, full text when it says more than the two numbers)."""
    numbers = re.findall(r"\d{7,}", re.sub(r"(?<=\d) (?=\d)", "", text))
    mobiles = [n for n in numbers if re.fullmatch(r"01\d{9}", n)]
    mobile = mobiles[0] if mobiles else ""
    others = [n for n in numbers if n != mobile]
    keep = re.search(r"[^\W\d_]", text) or len(others) > 1 or (numbers == [] and text.strip(" -/"))
    return mobile, others[0] if others else "", text if keep else ""


def best_name(card):
    """The file name often adds who or where the filter is (الوالده، الورشه)."""
    written, filed = card["name"], card["file"]
    if not written:
        return filed
    a, b = person(written)[0], person(filed)[0]
    return filed if len(b) > len(a) and shared_words(a, b) == len(a) else written


def group_customers(cards):
    """One customer per card, except 'name 2', 'name 3' in the same area: same person, more filters."""
    customers, index = [], {}
    for card in cards:
        words, _ = person(best_name(card))
        numbers = set(re.findall(r"\d{7,}", card["phone"].replace(" ", "")))
        numbered = any(person(card[k])[1] for k in ("name", "file"))
        home = None
        for customer in index.get((words, place(card["area"])), []):
            if (numbered or customer["numbered"]) and not (numbers and customer["phones"] and not numbers & customer["phones"]):
                home = customer
                break
        if not home:
            name = re.sub(r"\s*\d+$", "", best_name(card)) if numbered else best_name(card)
            home = {"name": clean(name) or card["file"], "names": set(), "area": card["area"], "address": "", "phone": "",
                    "phones": set(), "numbered": False, "cards": [], "money": [], "notes": [], "key": "card:" + card["path"]}
            customers.append(home)
            index.setdefault((words, place(card["area"])), []).append(home)
        home["cards"].append(card)
        home["numbered"] |= numbered
        home["phones"] |= numbers
        home["names"] |= {card["name"], card["file"]}
        home["address"] = home["address"] or card["address"]
        if card["phone"] and fold(card["phone"]) not in fold(home["phone"]):
            home["phone"] = " / ".join(filter(None, [home["phone"], card["phone"]]))
    return customers


def merge_visits(cards, rows, review):
    """Add what the monthly sheets know: the technician, and visits or customers without a card."""
    directory, created, counts = Directory(cards), {}, collections.Counter()
    for row in rows:
        found, how = directory.visit(row)
        if found:
            card = found[0]
            counts[f"rows_{how}"] += 1
            for other in found[1:]:
                for shift in (0, -1, 1):
                    if row["date"] + dt.timedelta(shift) in other["visits"]:
                        other["visits"][row["date"] + dt.timedelta(shift)]["tech"] = row["tech"]
                        break
            if how in ("similar", "same_name"):
                issue = "اسم قريب" if how == "similar" else "عدة بطاقات بنفس الاسم"
                review.append(["كشف زيارات", row["source"], row["name"], issue, f"{card['name']} / {card['area']}", "أُضيفت الزيارة لهذه البطاقة"])
        else:
            key = (person(row["name"]), place(row["area"]))
            card = created.get(key)
            if card is None:
                card = created[key] = {"path": "sheet:" + " ".join(map(str, (*key[0][0], key[0][1], key[1]))), "area": row["area"],
                                       "file": row["name"], "name": row["name"], "address": "", "phone": row["phone"], "model": "",
                                       "visits": Visits(), "notes": [f"راجع الاسم، قد يكون: {how}"] if how else [], "installed": None}
                review.append(["كشف زيارات", row["source"], row["name"], "لا توجد بطاقة واضحة لهذا الاسم", " — ".join(filter(None, [row["area"], how])), "أُضيف كعميل جديد، يرجى التأكد أنه غير مكرر"])
            counts["rows_without_card"] += 1
        # A number written only in the monthly sheet. On an uncertain match it stays a note.
        for number in re.findall(r"\d{7,}", row["phone"]):
            if number not in card["phone"].replace(" ", "") and not any(number in note for note in card["notes"]):
                counts["phones_from_sheets"] += 1
                if how in ("similar", "same_name"):
                    card["notes"].append(f"رقم في كشف الزيارات: {number}")
                else:
                    card["phone"] = " / ".join(filter(None, [card["phone"], number]))
        if not row["date"]:
            counts["rows_undated"] += 1
            card["notes"].append("من كشف الزيارات: " + " / ".join(filter(None, [row["note"], row["tech"]])))
            continue
        near = [row["date"] + dt.timedelta(shift) for shift in (0, -1, 1)]
        when = next((d for d in near if d in card["visits"]), row["date"])
        if when not in card["visits"]:
            counts["visits_added"] += 1
        visit = card["visits"].at(when)
        for key, found in row["stages"].items():
            if found == row["date"]:
                visit["stages"].add(key)
            elif not any(abs((found - d).days) <= 1 for d, v in card["visits"].items() if key in v["stages"]):
                card["visits"].at(found)["stages"].add(key)
        visit["tech"] = row["tech"] or visit["tech"]
        if row["note"] and fold(row["note"]) not in {fold(note) for note in visit["notes"]}:
            visit["notes"].append(row["note"])
    return list(created.values()), counts


def attach_money(rows, customers, review, label):
    unclear = {c["key"]: c for c in customers if c["key"].startswith("money:")}
    for row in rows:
        # The same unclear name on several rows is one account, not several.
        if known := unclear.get("money:" + " ".join(person(row["name"])[0])):
            known["money"].append(row)
            review.append([label, row["source"], row["name"], "الاسم غير مطابق لعميل واحد", "الاسم مكرر في الكشف", f"أضيف المبلغ إلى حساب {known['name']} المنفصل"])
            continue
        customer, how, candidates = find_customer(row["name"], customers)
        if customer is None:
            hint = "، ".join(f"{c['name']} ({c['area']})" for c in candidates[:6])
            customer = {"name": row["name"], "names": {row["name"]}, "area": "", "address": "", "phone": "", "phones": set(),
                        "numbered": False, "cards": [], "money": [], "notes": [f"راجع الاسم، قد يكون: {hint}"] if hint else [],
                        "key": "money:" + " ".join(person(row["name"])[0])}
            customers.append(customer)
            unclear[customer["key"]] = customer
            review.append([label, row["source"], row["name"], "الاسم غير مطابق لعميل واحد", hint or "لا يوجد اسم قريب", "سُجل كعميل منفصل بنفس المبلغ"])
        elif how == "similar":
            review.append([label, row["source"], row["name"], "اسم قريب", f"{customer['name']} ({customer['area']})", "سُجل المبلغ على هذا العميل"])
        customer["money"].append(row)


class Codes:
    """Same card, same code, on every run."""

    def __init__(self, path):
        self.path, self.known = path, {}
        if os.path.exists(path):
            with open(path, encoding="utf-8") as handle:
                self.known = json.load(handle)
        self.last = {"WT": 0, "WF": 0}
        for code in self.known.values():
            self.last[code[:2]] = max(self.last[code[:2]], int(code[3:]))

    def get(self, prefix, key):
        key = f"{prefix}|{key}"
        if key not in self.known:
            self.last[prefix] += 1
            self.known[key] = f"{prefix}-{self.last[prefix]:05d}"
        return self.known[key]

    def save(self):
        write_text(self.path, json.dumps(self.known, ensure_ascii=False, indent=0))


def choose_model(text, rare):
    name = fold(text).replace(" ", "_")
    for code, label, spellings in MODELS:
        if name in spellings.split():
            return code
    if not name:
        return UNKNOWN_MODEL[0]
    rare[clean(text)] += 1
    return OTHER_MODEL[0]


def choose_profile(stages):
    if not stages:
        return PROFILES[0][0]
    return PROFILES[2 * bool(stages & LONG_LIFE) + ("s1m" in stages)][0]


def unit_row(card, customer_code, unit_code, rare, counts):
    visits = card["visits"]
    used = set().union(*(v["stages"] for v in visits.values())) if visits else set()
    first, installed, notes = min(visits, default=None), card["installed"], []
    if installed is None and first:
        installed = first
        notes.append(f"تاريخ التركيب غير مسجل؛ استُخدم أول تاريخ صيانة {first}")
        counts["install_date_from_first_visit"] += 1
    elif installed and first and first < installed:
        notes.append(f"تاريخ التركيب المكتوب {installed} بعد أول صيانة؛ استُخدم {first}")
        installed = first
        counts["install_date_after_first_visit"] += 1
    if not installed:
        counts["units_without_any_date"] += 1
    if card["model"]:
        notes.append(f"نوع الجهاز: {card['model']}")
    notes += card["notes"]
    notes.append("المصدر: " + (card["path"] if not card["path"].startswith("sheet:") else "حوافز.xls"))
    row = {
        "unit_code": unit_code, "customer_code": customer_code, "product_code": choose_model(card["model"], rare),
        "profile_name": choose_profile(used), "address": clean(card["address"] or card["area"])[:250],
        "installed_on": str(installed or ""), "notes": "\n".join(dict.fromkeys(notes))[:4000],
    }
    for key in KEYS:
        days = sorted(d for d, v in visits.items() if key in v["stages"])
        row["stage." + key] = "|".join(map(str, days))
        counts["stage_dates"] += len(days)
    remarks = []
    for when in sorted(visits):
        words = list(dict.fromkeys(visits[when]["notes"]))
        if visits[when]["tech"]:
            words.append("الفني: " + visits[when]["tech"])
        if words:
            remarks.append(f"{when}=" + re.sub(r"[|=]", "/", " · ".join(words)))
    row["visit_notes"] = "|".join(remarks)
    counts["visit_notes"] += len(remarks)
    counts["visits"] += len(visits)
    return row


# ── Output ──────────────────────────────────────────────────────────────────
def write_text(path, text):
    with open(path + ".tmp", "w", encoding="utf-8") as handle:
        handle.write(text)
    os.replace(path + ".tmp", path)


def write_csv(path, columns, rows):
    with open(path, "w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.writer(handle)
        writer.writerow(columns)
        writer.writerows([[row.get(column, "") for column in columns] if isinstance(row, dict) else row for row in rows])


def main():
    parser = argparse.ArgumentParser(description="Convert وتر تك legacy files for ManzomaERP.")
    parser.add_argument("source", nargs="?", default=os.path.expanduser("~/Desktop/MostafaERPData"))
    parser.add_argument("--out", default=os.path.join(os.path.dirname(os.path.abspath(__file__)), "output"))
    parser.add_argument("--today", type=dt.date.fromisoformat, default=dt.date.today(), help="dates after this day are typing mistakes; also the opening balance date")
    parser.add_argument("--chunk", type=int, default=300, help="filters per CSV file (the server accepts up to 2000)")
    args = parser.parse_args()
    cards_root = os.path.join(args.source, "وتر تك عملاء")
    if not os.path.isdir(cards_root):
        sys.exit(f"Cards folder not found: {cards_root}")
    os.makedirs(args.out, mode=0o700, exist_ok=True)

    review, rare, counts = [], collections.Counter(), collections.Counter(stage_dates=0, visit_notes=0, units_without_any_date=0)
    cards, blank = read_cards(cards_root, args.today, review)
    visits, debts, instalments = read_sheets(args.source, args.today, review)
    card_dates = sum(len(v["stages"]) for card in cards for v in card["visits"].values())
    extra, matched = merge_visits(cards, visits, review)
    customers = group_customers(cards + extra)
    attach_money(debts, customers, review, "مديونيات")
    attach_money([row for row in instalments if row["amount"]], customers, review, "اقساط")

    codes = Codes(os.path.join(args.out, "codes.json"))
    customer_rows, unit_rows = [], []
    for customer in customers:
        code = codes.get("WT", customer["key"])
        mobile, phone, full = phones(customer["phone"])
        balance = round(sum(row["amount"] for row in customer["money"]), 2)
        notes = customer["notes"] + ([f"التليفون كما في البطاقة: {full}"] if full else []) + [row["text"] for row in customer["money"]]
        customer_rows.append({"code": code, "name": customer["name"][:190], "phone": phone, "mobile": mobile, "city": customer["area"][:100],
                              "address": customer["address"][:250], "notes": "\n".join(notes)[:4000],
                              "opening_balance": f"{balance:.2f}" if balance else "", "opening_date": str(args.today) if balance else ""})
        for card in customer["cards"]:
            unit_rows.append(unit_row(card, code, codes.get("WF", card["path"]), rare, counts))
    codes.save()

    used_models = {row["product_code"] for row in unit_rows}
    names = {code: label for code, label, _ in MODELS} | dict([OTHER_MODEL, UNKNOWN_MODEL])
    products = [{"code": code, "name": label, "type": "stock", "category_code": "فلاتر", "unit": "قطعة"} for code, label in names.items() if code in used_models]
    products += [{"code": code, "name": ar, "type": "stock", "category_code": "شمعات", "unit": "قطعة"} for _, ar, _, code, _ in STAGES]
    wanted = sorted({(row["product_code"], row["profile_name"]) for row in unit_rows})
    stages = {key: {"stage_key": key, "label_ar": ar, "label_en": en, "replacement_product_code": code, "interval_count": months, "interval_unit": "months"}
              for key, ar, en, code, months in STAGES}
    profiles = [{"product_code": code, "name": name, "stages": [stages[key] for key in dict(PROFILES)[name]]} for code, name in wanted]

    out = lambda name: os.path.join(args.out, name)
    for old in os.listdir(args.out):
        if re.fullmatch(r"3-customer-units-\d+\.csv", old):
            os.remove(out(old))
    write_csv(out("1-products.csv"), ["code", "name", "type", "category_code", "unit"], products)
    write_text(out("maintenance-profiles.json"), json.dumps(profiles, ensure_ascii=False, indent=1))
    write_csv(out("2-customers.csv"), ["code", "name", "phone", "mobile", "city", "address", "notes", "opening_balance", "opening_date"], customer_rows)
    unit_columns = ["unit_code", "customer_code", "product_code", "profile_name", "address", "installed_on", *("stage." + key for key in KEYS), "visit_notes", "notes"]
    for n, start in enumerate(range(0, len(unit_rows), args.chunk), 1):
        write_csv(out(f"3-customer-units-{n:02d}.csv"), unit_columns, unit_rows[start:start + args.chunk])
    write_csv(out("review.csv"), ["المصدر", "المكان", "الاسم", "الملاحظة", "التفاصيل", "ما تم"], review)
    summary = {
        "cards_read": len(cards), "blank_templates_skipped": blank, "sheet_rows": len(visits), "sheet_matching": dict(matched),
        "customers_from_sheets_only": len(extra), "customers": len(customer_rows), "units": len(unit_rows), "products": len(products), "profiles": len(profiles),
        "card_stage_dates": card_dates, **counts,
        "latest_visit": str(max((d for card in cards + extra for d in card["visits"]), default="")),
        "debts": {"rows": len(debts), "total": sum(row["amount"] for row in debts)},
        "instalments": {"rows": len(instalments), "down": sum(row["down"] for row in instalments), "paid": sum(row["paid"] for row in instalments), "owed": sum(row["amount"] for row in instalments)},
        "opening_balance_total": sum(float(row["opening_balance"] or 0) for row in customer_rows),
        "customers_with_balance": sum(bool(row["opening_balance"]) for row in customer_rows),
        "other_models": dict(rare.most_common()), "review": dict(collections.Counter(f"{row[0]}: {row[3]}" for row in review).most_common()),
    }
    write_text(out("summary.json"), json.dumps(summary, ensure_ascii=False, indent=1))
    print(json.dumps(summary, ensure_ascii=False, indent=1))
    for kind, values in (("customer", [row["code"] for row in customer_rows]), ("filter", [row["unit_code"] for row in unit_rows])):
        if len(set(values)) != len(values):
            sys.exit(f"Two records share one {kind} code: {[code for code, n in collections.Counter(values).items() if n > 1][:5]}")
    owed = summary["debts"]["total"] + summary["instalments"]["owed"]
    if abs(owed - summary["opening_balance_total"]) > 0.005:
        sys.exit(f"Money does not add up: sheets {owed}, customers {summary['opening_balance_total']}")


if __name__ == "__main__":
    main()
