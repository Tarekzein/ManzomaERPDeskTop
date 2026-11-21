/**
 * Generate every XO Arcade icon asset from the editable SVG sources:
 *
 *   resources/icon.svg        full neon board (≥128px)
 *   resources/icon-small.svg  bold X/O for small sizes (≤64px)
 *
 * Outputs (all consumed by packaging, see electron-builder.yml):
 *   resources/icon.png        canonical 1024px, macOS grid (runtime window/Dock icon)
 *   resources/icon.icns       macOS (16–1024, @1x/@2x)
 *   resources/icon.ico        Windows (16–256), tighter tile for the taskbar
 *   resources/icons/NxN.png   Linux (16–1024), tighter tile
 *
 *   node scripts/generate-icons.mjs
 */
import { spawnSync, execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync, copyFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import electron from 'electron'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const resources = join(root, 'resources')
const full = join(resources, 'icon.svg')
const small = join(resources, 'icon-small.svg')
const TIGHT = '100 100 824 824' // crop to the tile: fills Windows/Linux icon bounds
const work = mkdtempSync(join(tmpdir(), 'xo-icons-'))
const source = (size) => (size <= 64 ? small : full)

const jobs = []
const add = (name, size, viewBox) => { const out = join(work, name); jobs.push({ svg: source(size), size, viewBox, out }); return out }

// macOS iconset (grid margins), names as iconutil expects.
const macSizes = [[16, 'icon_16x16'], [32, 'icon_16x16@2x'], [32, 'icon_32x32'], [64, 'icon_32x32@2x'], [128, 'icon_128x128'], [256, 'icon_128x128@2x'], [256, 'icon_256x256'], [512, 'icon_256x256@2x'], [512, 'icon_512x512'], [1024, 'icon_512x512@2x']]
const mac = macSizes.map(([size, name]) => ({ size, name, file: add(`mac-${name}.png`, size, undefined) }))
const canonical = add('canonical-1024.png', 1024, undefined)
const winSizes = [16, 24, 32, 48, 64, 128, 256]
const win = winSizes.map((size) => ({ size, file: add(`win-${size}.png`, size, TIGHT) }))
const linuxSizes = [16, 24, 32, 48, 64, 128, 256, 512, 1024]
const linux = linuxSizes.map((size) => ({ size, file: add(`linux-${size}.png`, size, TIGHT) }))

const jobFile = join(work, 'jobs.json')
writeFileSync(jobFile, JSON.stringify(jobs))
const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE
const result = spawnSync(electron, [join(root, 'scripts/render-icons.cjs'), jobFile], { stdio: 'inherit', env })
if (result.status !== 0) throw new Error('Icon rendering failed')

/** Read width/height from a PNG header and refuse anything that is not exactly the requested size. */
function pngSize(file) {
  const b = readFileSync(file)
  if (b.toString('ascii', 1, 4) !== 'PNG') throw new Error(`Not a PNG: ${file}`)
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20), bytes: b }
}
for (const job of jobs) {
  const { width, height } = pngSize(job.out)
  if (width !== job.size || height !== job.size) throw new Error(`${job.out} is ${width}×${height}, expected ${job.size}`)
}

// Canonical runtime PNG.
copyFileSync(canonical, join(resources, 'icon.png'))

// Windows ICO: PNG-compressed entries (supported since Windows Vista).
{
  const images = win.map(({ size, file }) => ({ size, data: readFileSync(file) }))
  const header = Buffer.alloc(6 + 16 * images.length)
  header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(images.length, 4)
  let offset = header.length
  images.forEach(({ size, data }, i) => {
    const e = 6 + 16 * i
    header.writeUInt8(size >= 256 ? 0 : size, e); header.writeUInt8(size >= 256 ? 0 : size, e + 1)
    header.writeUInt8(0, e + 2); header.writeUInt8(0, e + 3)
    header.writeUInt16LE(1, e + 4); header.writeUInt16LE(32, e + 6)
    header.writeUInt32LE(data.length, e + 8); header.writeUInt32LE(offset, e + 12)
    offset += data.length
  })
  writeFileSync(join(resources, 'icon.ico'), Buffer.concat([header, ...images.map((i) => i.data)]))
}

// macOS ICNS: Apple's iconutil when available, otherwise a direct PNG-entry writer.
{
  const target = join(resources, 'icon.icns')
  const iconset = join(work, 'XO.iconset')
  mkdirSync(iconset)
  for (const { name, file } of mac) copyFileSync(file, join(iconset, `${name}.png`))
  let built = false
  if (process.platform === 'darwin' && existsSync('/usr/bin/iconutil')) {
    execFileSync('/usr/bin/iconutil', ['-c', 'icns', iconset, '-o', target])
    built = true
  }
  if (!built) {
    const types = { icon_16x16: 'icp4', icon_32x32: 'icp5', 'icon_32x32@2x': 'ic12', icon_128x128: 'ic07', 'icon_128x128@2x': 'ic13', icon_256x256: 'ic08', 'icon_256x256@2x': 'ic14', icon_512x512: 'ic09', 'icon_512x512@2x': 'ic10', 'icon_16x16@2x': 'ic11' }
    const chunks = mac.map(({ name, file }) => {
      const data = readFileSync(file), head = Buffer.alloc(8)
      head.write(types[name], 0, 'ascii'); head.writeUInt32BE(data.length + 8, 4)
      return Buffer.concat([head, data])
    })
    const body = Buffer.concat(chunks), head = Buffer.alloc(8)
    head.write('icns', 0, 'ascii'); head.writeUInt32BE(body.length + 8, 4)
    writeFileSync(target, Buffer.concat([head, body]))
  }
}

// Linux icon set.
const linuxDir = join(resources, 'icons')
rmSync(linuxDir, { recursive: true, force: true })
mkdirSync(linuxDir)
for (const { size, file } of linux) copyFileSync(file, join(linuxDir, `${size}x${size}.png`))

rmSync(work, { recursive: true, force: true })
console.log('Icons generated: icon.png (1024), icon.icns, icon.ico, icons/ (Linux).')
