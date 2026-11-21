/** Visual/accessibility review of the built game page. Run `npm run build` first. */
import { mkdtemp } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'
import electron from 'electron'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
if (!existsSync(resolve(root, 'out/renderer/game.html'))) throw new Error('Build first: npm run build')
const output = await mkdtemp(resolve(tmpdir(), 'xo-arcade-ui-review-'))
const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE
const child = spawn(electron, [resolve(root, 'scripts/verify-game-ui-electron.cjs'), root, output], { env, stdio: 'inherit' })
child.on('error', (error) => { console.error(error); process.exitCode = 1 })
child.on('exit', (code) => { process.exitCode = code ?? 1 })
