/** Builds the Arabic user guides: sample company → real screens per role → PDF. Usage: node build.mjs [role,role] [--only=topic,topic] [--no-pdf] */
import { build } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import electron from 'electron'
import { isolatedBackend, electronRun, root } from './lib.mjs'
import { seed, PASSWORD, ROLES } from './seed.mjs'
import { topics } from './content-a.mjs'
import './content-b.mjs'
import './content-c.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const wanted = args.find((a) => !a.startsWith('--'))?.split(',') ?? Object.keys(ROLES)
const only = args.find((a) => a.startsWith('--only='))?.slice(7).split(',')
const b = await isolatedBackend('manzoma-guides-')
b.run(['artisan', 'migrate', '--force', '--no-interaction'])
b.boot(`app(App\\Modules\\Core\\Services\\InstallService::class)->install(['company_name'=>'النيل لفلاتر المياه','admin_password'=>'${PASSWORD}']);`)
const server = await b.start()
try {
  const id = await seed(b.baseUrl)
  b.run(['artisan', 'erp:maintenance-scan'])
  const fillIds = (v) => typeof v === 'string' ? v.replace(/\{(\w+)\}/g, (m, k) => id[k] ?? m) : Array.isArray(v) ? v.map(fillIds) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fillIds(x)])) : v
  const roles = {}
  for (const role of Object.keys(ROLES)) {
    const r = await fetch(`${b.baseUrl}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ username: role === 'admin' ? 'admin' : role, password: PASSWORD, device_name: 'guide-plan' }) }).then((x) => x.json())
    roles[role] = { permissions: r.user.permissions, admin: r.user.is_admin, name: r.user.name }
  }
  const has = (role, p) => roles[role].admin || roles[role].permissions.includes(p)
  const included = (role, t) => (!t.roles || t.roles.includes(role)) && (!t.p || t.p.some((p) => has(role, p))) && (!t.all || t.all.every((p) => has(role, p))) && (!t.not || t.not.every((p) => !has(role, p)))
  const selection = Object.fromEntries(Object.keys(ROLES).map((role) => [role, topics.filter((t) => included(role, t)).map((t) => t.id)]))
  const sessions = wanted.map((role) => ({ name: role, username: role, mode: role === 'admin' ? 'local' : 'lan', shots: topics.filter((t) => selection[role].includes(t.id) && (!only || only.includes(t.id))).flatMap((t) => t.shots.map((shot, i) => {
    if (shot.ext) return null
    const path = shot.pathBy && Object.entries(shot.pathBy).find(([p]) => has(role, p))?.[1]
    return { ...fillIds(shot), key: `${t.id}-${i}`, adv: Boolean(t.adv), do: path ? [['go', path]] : fillIds(shot.do) }
  }).filter(Boolean)) }))
  if (!only || only.includes('ext')) sessions.push({ name: 'ext', query: { view: 'login' }, shots: [
    { key: 'game', file: resolve(root, 'out/renderer/game.html'), full: true },
    { key: 'gate', query: { view: 'gate' }, full: true, mark: [{ t: 'متابعة', in: 'page' }, { t: 'العودة إلى اللعبة', in: 'page' }] },
    { key: 'login', query: { view: 'login' }, full: true, mark: [{ t: 'اسم المستخدم', kind: 'field', in: 'page' }, { t: 'كلمة المرور', kind: 'field', in: 'page' }, { t: 'دخول', in: 'page' }] },
    { key: 'activate', query: { view: 'activate' }, full: true, mark: [{ t: 'مفتاح التفعيل', kind: 'field', in: 'page' }, { t: 'تفعيل هذا الجهاز', in: 'page' }] },
    { key: 'picker', query: { view: 'picker' }, full: true },
    { key: 'wizard1', query: { view: 'picker' }, do: [['click', 'إنشاء شركة على هذا الكمبيوتر'], ['fill', 'اسم الشركة', 'النيل لفلاتر المياه']], mark: ['التالي: المدير'] },
    { key: 'wizard2', query: { view: 'picker' }, do: [['click', 'إنشاء شركة على هذا الكمبيوتر'], ['fill', 'اسم الشركة', 'النيل لفلاتر المياه'], ['click', 'التالي: المدير'], ['fill', 'اسم مدير النظام', 'أحمد الشريف']], mark: ['التالي: المراجعة'] },
    { key: 'wizard3', query: { view: 'picker' }, do: [['click', 'إنشاء شركة على هذا الكمبيوتر'], ['fill', 'اسم الشركة', 'النيل لفلاتر المياه'], ['click', 'التالي: المدير'], ['fill', 'اسم مدير النظام', 'أحمد الشريف'], ['fill', 'اسم المستخدم', 'admin'], ['fill', 'كلمة المرور', 'secret-123'], ['fill', 'تأكيد كلمة المرور', 'secret-123'], ['click', 'التالي: المراجعة']], mark: ['إنشاء الشركة'] },
    { key: 'joinlan', query: { view: 'picker' }, do: [['click', 'الانضمام إلى الكمبيوتر الرئيسي']], mark: [{ t: 'رمز الربط', kind: 'field' }, 'ربط هذا الجهاز'] },
    { key: 'connect', query: { view: 'picker' }, do: [['click', 'استخدام شركة أونلاين موجودة']], mark: ['اختبار الاتصال', 'حفظ'] },
    { key: 'restore', query: { view: 'picker' }, do: [['click', 'استرجاع شركة موجودة']], mark: ['اختر النسخة واستورد'] },
    { key: 'license', query: { view: 'picker' }, do: [['click', 'ترخيص التطبيق']], mark: ['تحديث الترخيص عبر الإنترنت'] },
  ] })
  await build({ configFile: false, root: join(here, 'fixture'), base: './', logLevel: 'error', resolve: { alias: { '@': resolve(root, 'src/renderer/src'), '@shared': resolve(root, 'src/shared') } }, define: { __ERP_WEB__: 'false' }, plugins: [react(), tailwindcss()], build: { outDir: join(b.output, 'dist'), emptyOutDir: true, chunkSizeWarningLimit: 5000 } })
  await writeFile(join(b.output, 'plan.json'), JSON.stringify({ baseUrl: b.baseUrl, password: PASSWORD, sessions }))
  await electronRun(electron, [join(here, 'capture.cjs'), join(b.output, 'plan.json'), join(b.output, 'dist'), b.output], b.env)
  const result = JSON.parse(await readFile(join(b.output, 'result.json'), 'utf8'))
  await writeFile(join(b.output, 'guide.json'), JSON.stringify({ roles, selection }))
  console.log('shots', Object.keys(result.shots).length, 'problems', result.problems.length)
  for (const p of result.problems) console.log(' -', p)
} finally { server.kill(); await writeFile(join(b.output, 'server.log'), b.log()); console.log('OUTPUT ' + b.output) }
