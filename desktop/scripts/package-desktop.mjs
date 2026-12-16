/** Reproducible target preparation; retry transient downloads without discarding valid caches. */
import { spawn } from 'node:child_process'
import { delimiter, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const testing = args.includes('--test')
const requested = args.filter(arg => ['mac', 'win', 'linux'].includes(arg))
const targets = requested.length ? [...new Set(requested)] : [process.platform === 'darwin' ? 'mac' : process.platform === 'win32' ? 'win' : 'linux']
// --starter=<folder>: a private build for one customer that carries its company (see Script/build_company.py).
// It is written to <folder>/installer and never mixes with the public installers in dist.
const starterFolder = args.find(arg => arg.startsWith('--starter='))?.slice('--starter='.length)
const starter = starterFolder ? resolve(starterFolder) : null
const dist = starter ? resolve(starter, 'installer') : resolve(root, 'dist')
const forwarded = args.filter(arg => arg !== '--test' && !arg.startsWith('--starter=') && !['mac', 'win', 'linux'].includes(arg))
if (targets.includes('mac') && process.platform !== 'darwin') throw new Error('Build macOS DMGs on a Mac (or use the macOS release workflow).')
const env = { ...process.env }
const pathKey = Object.keys(env).find(key => key.toLowerCase() === 'path') ?? 'PATH'
env[pathKey] = `${dirname(process.execPath)}${delimiter}${env[pathKey] ?? ''}`
delete env.ELECTRON_RUN_AS_NODE
if (testing) { env.CSC_IDENTITY_AUTO_DISCOVERY = 'false'; delete env.CSC_LINK; delete env.CSC_KEY_PASSWORD }

async function command(script, parameters = [], retry = false, extraEnv = {}) {
  for (let attempt = 1; ; attempt++) {
    let tail = ''
    const child = spawn(process.execPath, [script, ...parameters], { cwd: root, env: { ...env, ...extraEnv }, stdio: ['inherit', 'pipe', 'pipe'] })
    for (const [stream, output] of [[child.stdout, process.stdout], [child.stderr, process.stderr]]) stream.on('data', data => { output.write(data); tail = (tail + data).slice(-40_000) })
    const code = await new Promise((resolve, reject) => { child.on('error', reject); child.on('exit', (code, signal) => signal ? reject(new Error(`Build interrupted: ${signal}`)) : resolve(code)) })
    if (code === 0) return
    if (!retry || attempt >= 3 || !/ETIMEDOUT|ECONNRESET|EAI_AGAIN|socket hang up|fetch failed|network timeout|HTTP (?:429|5\d\d)|status code (?:429|5\d\d)/i.test(tail)) throw new Error(`${script} failed (${code}). Valid download caches were retained; rerun after fixing the reported error.`)
    console.log(`Transient download failure. Retrying ${attempt + 1}/3 using the existing cache…`)
    await new Promise(resolve => setTimeout(resolve, attempt * 3000))
  }
}

/** company.zip + starter.json, with the activation key when <folder>/activation-key.txt exists. */
function stageStarter(folder) {
  const { name } = JSON.parse(readFileSync(resolve(folder, 'starter.json'), 'utf8'))
  const keyFile = resolve(folder, 'activation-key.txt')
  const activationKey = existsSync(keyFile) ? readFileSync(keyFile, 'utf8').trim() : ''
  if (activationKey) {
    const { server, key } = JSON.parse(Buffer.from(activationKey.replace(/^MZ1\./, ''), 'base64url').toString('utf8'))
    if (!activationKey.startsWith('MZ1.') || typeof key !== 'string' || !(testing || String(server).startsWith('https://'))) throw new Error('activation-key.txt must hold the complete MZ1 key from the license administrator.')
  } else if (!existsSync(resolve(folder, 'license.json'))) console.warn('No activation-key.txt: the program will ask for the key on its first start, then set the company up by itself.')
  const staged = resolve(folder, 'starter')
  rmSync(staged, { recursive: true, force: true })
  mkdirSync(staged, { recursive: true, mode: 0o700 })
  copyFileSync(resolve(folder, 'company.zip'), resolve(staged, 'company.zip'))
  writeFileSync(resolve(staged, 'starter.json'), JSON.stringify({ name, ...(activationKey ? { activationKey } : {}) }))
  // license.json (Script/portable_license.py): the company works on any computer with no activation at all.
  const portable = resolve(folder, 'license.json')
  if (existsSync(portable)) {
    const { payload } = JSON.parse(readFileSync(portable, 'utf8'))
    if (JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')).kind !== 'portable') throw new Error('license.json must be a portable license made by Script/portable_license.py.')
    copyFileSync(portable, resolve(staged, 'license.json'))
  }
  // Readable by the installed program for whichever Windows or Mac user runs it.
  for (const file of ['company.zip', 'starter.json', 'license.json']) if (existsSync(resolve(staged, file))) chmodSync(resolve(staged, file), 0o644)
  return staged
}

await command('node_modules/electron-vite/bin/electron-vite.js', ['build'])
await command('scripts/prepare-backend.mjs', [], true)
await command('scripts/verify-distribution.mjs', ['--staged-only'])
// Use the exact release checksums distributed in the installed Electron package.
// This retains integrity verification and lets verified cached archives work offline.
const builderConfig = resolve(root, 'build/packaging.config.json')
const packaging = { extends: resolve(root, 'electron-builder.yml'), electronDownload: { force: false, checksums: JSON.parse(readFileSync(resolve(root, 'node_modules/electron/checksums.json'), 'utf8')) } }
if (starter) {
  const base = createRequire(import.meta.url)('js-yaml').load(readFileSync(resolve(root, 'electron-builder.yml'), 'utf8'))
  packaging.directories = { ...base.directories, output: dist }
  packaging.extraResources = [...base.extraResources, { from: stageStarter(starter), to: 'starter' }]
  packaging.win = { ...base.win, artifactName: 'XO-Arcade-Setup-${version}-company.${ext}' }
}
writeFileSync(builderConfig, JSON.stringify(packaging))
for (const target of targets) {
  const runtimePlatform = { mac: 'darwin', win: 'win32', linux: 'linux' }[target]
  const arches = target === 'mac' ? ['x64', 'arm64'] : target === 'win' ? ['x64'] : [process.arch]
  for (const arch of arches) await command('scripts/fetch-php.mjs', [runtimePlatform, arch], true)
  const flags = target === 'mac' && testing ? ['--mac','dir','--x64','--arm64','--publish=never',...forwarded] : [`--${target}`, '--publish=never', ...forwarded]
  flags.push(`--config=${builderConfig}`)
  // Documents/iCloud/File Provider can recreate Finder metadata while signing.
  // Seal Mac bundles on local temporary storage, then copy the finished DMGs.
  const macOutput = target === 'mac' ? mkdtempSync(resolve(tmpdir(), 'manzoma-macos-build-')) : null
  if (macOutput) { flags.push(`--config.directories.output=${macOutput}`); console.log(`macOS signing workspace: ${macOutput}`) }
  if (testing && target === 'mac') flags.push('--config.mac.identity=-', '--config.mac.notarize=false', '--config.mac.hardenedRuntime=false', '--config.mac.timestamp=none')
  await command('node_modules/electron-builder/cli.js', flags, true)
  if (macOutput) {
    if (testing) for (const arch of arches) await command('scripts/create-test-dmg.mjs',[resolve(macOutput,arch==='arm64'?'mac-arm64':'mac','XO Arcade.app'),arch,macOutput])
    mkdirSync(dist, { recursive: true })
    for (const name of readdirSync(macOutput)) if (/\.(dmg|blockmap)$/.test(name)) copyFileSync(resolve(macOutput, name), resolve(dist, name))
    for (const name of ['mac', 'mac-arm64']) if (existsSync(resolve(macOutput, name))) {
      rmSync(resolve(dist, name), { recursive: true, force: true })
      symlinkSync(resolve(macOutput, name), resolve(dist, name), 'dir')
    }
  }
}
await command('scripts/verify-distribution.mjs', [`--dist=${dist}`])
if (starter) console.log('PRIVATE build: it contains customer data. Give it to that customer only; never publish it.')
console.log(testing ? `TEST installers ready in ${dist}. These are not signed/notarized public releases.` : `Installers ready in ${dist}. Check signing status and the acceptance checklist before distribution.`)
