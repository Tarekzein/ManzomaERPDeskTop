import { mkdtemp, writeFile, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn, spawnSync } from 'node:child_process'
import { createServer } from 'node:net'

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const backend = resolve(root, '../backend')
const php = process.env.PHP_BINARY || 'php'
export const freePort = () => new Promise((done, reject) => { const s = createServer(); s.once('error', reject); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)) }) })

/** A throw-away backend: its own database, storage and caches. Nothing of the developer's is read or written. */
export async function isolatedBackend(name, extra = {}) {
  const output = await mkdtemp(join(tmpdir(), name))
  const database = join(output, 'company.sqlite'); await writeFile(database, '')
  const port = await freePort(); const baseUrl = `http://127.0.0.1:${port}`
  await mkdir(join(output, 'storage/framework/views'), { recursive: true }); await mkdir(join(output, 'storage/framework/sessions'), { recursive: true }); await mkdir(join(output, 'storage/framework/cache/data'), { recursive: true }); await mkdir(join(output, 'storage/logs'), { recursive: true }); await mkdir(join(output, 'storage/app/control'), { recursive: true })
  const env = { ...process.env, APP_ENV: 'testing', APP_DEBUG: 'false', APP_URL: baseUrl, DB_CONNECTION: 'sqlite', DB_DATABASE: database, DB_URL: '', ERP_MULTI_COMPANY: 'false', ERP_CONTROL_ENABLED: 'false', ERP_LICENSE_ENFORCE: 'false', ERP_CONTROL_WEB_SETUP: 'false',
    ERP_STORAGE_PATH: join(output, 'storage'), ERP_BACKUP_PATH: join(output, 'backups'), CACHE_STORE: 'array', SESSION_DRIVER: 'array', APP_LOCALE: 'ar',
    APP_CONFIG_CACHE: join(output, 'config.php'), APP_SERVICES_CACHE: join(output, 'services.php'), APP_PACKAGES_CACHE: join(output, 'packages.php'), APP_ROUTES_CACHE: join(output, 'routes.php'), APP_EVENTS_CACHE: join(output, 'events.php'), PHP_CLI_SERVER_WORKERS: '', ...extra }
  delete env.ELECTRON_RUN_AS_NODE; delete env.PHP_CLI_SERVER_WORKERS
  const run = (args) => { const r = spawnSync(php, args, { cwd: backend, env, encoding: 'utf8' }); if (r.status !== 0) throw new Error(r.stderr || r.stdout); return r.stdout }
  const boot = (code) => run(['-r', `require 'vendor/autoload.php'; $app = require 'bootstrap/app.php'; $app->make(Illuminate\\Contracts\\Console\\Kernel::class)->bootstrap(); ${code}`])
  let log = ''
  const start = async () => {
    const server = spawn(php, ['-S', `127.0.0.1:${port}`, resolve(backend, 'vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php')], { cwd: resolve(backend, 'public'), env, stdio: ['ignore', 'pipe', 'pipe'] })
    server.stdout.on('data', (c) => { log += c }); server.stderr.on('data', (c) => { log += c })
    for (let i = 0; i < 80; i++) { try { if ((await fetch(`${baseUrl}/up`)).status < 600) return server } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 100)) }
    server.kill(); throw new Error('Isolated backend did not start: ' + log)
  }
  return { output, env, baseUrl, run, boot, start, log: () => log }
}
export const electronRun = (electron, args, env) => new Promise((done, reject) => { const c = spawn(electron, args, { cwd: root, env, stdio: 'inherit' }); c.on('error', reject); c.on('exit', done) })
