/** Turns captured screens into one Arabic PDF per role. Usage: node pdf.mjs <capture output> <control output> */
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import electron from 'electron'
import { electronRun, root } from './lib.mjs'
import { topics } from './content-a.mjs'
import './content-b.mjs'
import './content-c.mjs'
import { CHAPTERS, ROLE_META, GLOSSARY, SHORTCUTS, FAQ, CONTROL_TOPICS } from './meta.mjs'
const here = dirname(fileURLToPath(import.meta.url))
const [cap, ctl] = process.argv.slice(2)
const out = resolve(root, '../docs/user-guides'); await mkdir(out, { recursive: true })
const work = join(cap.split(',').at(-1), 'html'); await mkdir(work, { recursive: true })
// Later captures replace earlier ones, so a few screens can be retaken without repeating everything.
const result = { shots: {} }; for (const dir of cap.split(',')) Object.assign(result.shots, JSON.parse(await readFile(join(dir, 'result.json'), 'utf8')).shots)
const guide = JSON.parse(await readFile(join(cap.split(',').at(-1), 'guide.json'), 'utf8')), control = JSON.parse(await readFile(join(ctl, 'result.json'), 'utf8'))
const usersTsx = await readFile(join(root, 'src/renderer/src/features/settings/UsersRoles.tsx'), 'utf8')
const PERM = Object.fromEntries([...usersTsx.slice(usersTsx.indexOf('PERMISSION_LABELS')).matchAll(/'([a-z_]+\.[a-z_.]+)': \['([^']+)'/g)].map((m) => [m[1], m[2]]))
const GROUPS = { forms: 'النماذج', service: 'الخدمة والصيانة', settings: 'النظام', users: 'النظام', audit: 'النظام', backup: 'النظام', customers: 'العملاء', suppliers: 'الموردون', crm: 'متابعة العملاء', products: 'المنتجات والمخزون', stock: 'المنتجات والمخزون', inventory: 'المنتجات والمخزون', sales: 'المبيعات', pricing: 'المبيعات', purchases: 'المشتريات', accounts: 'الحسابات', journals: 'الحسابات', finance: 'الحسابات', fiscal: 'الحسابات', taxes: 'الحسابات', treasury: 'الخزينة', vouchers: 'الخزينة', expenses: 'الخزينة', cheques: 'الخزينة' }
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
const md = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b dir="auto">$1</b>')
const font = (subset, w) => pathToFileURL(join(root, `node_modules/@fontsource/cairo/files/cairo-${subset}-${w}-normal.woff2`)).href
const css = `${['arabic', 'latin'].flatMap((s) => [400, 600, 700].map((w) => `@font-face{font-family:Cairo;font-weight:${w};src:url(${font(s, w)}) format('woff2');unicode-range:${s === 'arabic' ? 'U+0600-06FF,U+0750-077F,U+200C-200F,U+FB50-FDFF,U+FE70-FEFF' : 'U+0000-00FF,U+2000-200B,U+2010-206F,U+2190-21FF,U+25A0-25FF'}}`)).join('')}
*{box-sizing:border-box}body{margin:0;font:11.5pt/1.75 Cairo,Arial,sans-serif;color:#1b2436}
h1,h2,h3{line-height:1.4;break-after:avoid;margin:0}a{color:inherit;text-decoration:none}
.cover{height:255mm;display:flex;flex-direction:column;justify-content:center;break-after:page;background:#1a2438;color:#fff;border-radius:14px;padding:24mm 20mm}
.cover small{font-size:13pt;color:#b9c6e4}.cover h1{font-size:34pt;margin:6mm 0 4mm}.cover p{font-size:14pt;color:#dbe3f5;max-width:130mm;margin:0 0 14mm}.cover .meta{font-size:11pt;color:#b9c6e4;border-top:1px solid #465779;padding-top:6mm}
.page{break-before:page}.chapter{break-before:page;background:#eef2fa;border-inline-start:7px solid #485e8b;border-radius:10px;padding:7mm 8mm;margin-bottom:7mm}.chapter h2{font-size:22pt;color:#26365a}.chapter span{color:#5d6b88}
.topic{margin:0 0 9mm}.topic h3{font-size:15pt;color:#26365a;border-bottom:2px solid #dbe2f0;padding-bottom:1.5mm;margin-bottom:2.5mm}
.nav{font-size:9.5pt;color:#485e8b;font-weight:600;break-after:avoid}.adv{display:inline-block;background:#fdf1d8;color:#80560a;border-radius:20px;padding:0 9px;font-size:9pt;font-weight:600;margin-inline-start:6px;vertical-align:middle}
.topic p{margin:1mm 0 2mm;break-after:avoid}ol{margin:1mm 0 3mm;padding-inline-start:7mm}ol li{margin-bottom:.8mm;break-inside:avoid}ol li::marker{font-weight:700;color:#485e8b}
figure{margin:3mm 0 4mm;break-inside:avoid}figure img{display:block;max-width:100%;max-height:112mm;margin:0 auto;border:1px solid #cbd4e4;border-radius:8px}figcaption{font-size:9.5pt;color:#4c5a75;text-align:center;margin-top:1.5mm}.legend{display:flex;flex-wrap:wrap;gap:1mm 4mm;justify-content:center;font-size:9.5pt;margin-top:1mm}.legend i{font-style:normal;display:inline-block;width:16px;height:16px;border-radius:50%;background:#e0452f;color:#fff;font:700 9px/16px Arial;text-align:center;margin-inline-end:4px}
.note{background:#f4f7fc;border-inline-start:4px solid #485e8b;border-radius:6px;padding:2mm 4mm;margin:2mm 0;font-size:10.5pt;break-inside:avoid}.note ul{margin:0;padding-inline-start:5mm}
table{width:100%;border-collapse:collapse;font-size:10.5pt;margin:2mm 0 5mm}th,td{border:1px solid #d5dcea;padding:1.6mm 3mm;text-align:start;vertical-align:top}th{background:#eef2fa}tr{break-inside:avoid}
.toc h2,.sec h2{font-size:20pt;color:#26365a;margin-bottom:4mm}.toc h4{margin:4mm 0 1mm;font-size:12pt;color:#26365a;break-after:avoid}.toc a{display:flex;gap:2mm;font-size:10.5pt;line-height:1.9;break-inside:avoid}.toc a b{width:9mm;text-align:end;font-weight:600;color:#485e8b}.toc a u{flex:1;border-bottom:1px dotted #b8c3d8;text-decoration:none;margin-bottom:1.6mm}
.kbd{direction:ltr;unicode-bidi:isolate;font-weight:600;white-space:nowrap}.two{columns:2;column-gap:8mm}`
const img = (shot) => `<img src="${pathToFileURL(shot.file).href}" style="${shot.h > shot.w * 1.02 ? 'max-height:175mm' : ''}">`
const legendOf = (l) => l?.length ? `<div class="legend">${l.map((t, i) => `<span><i>${i + 1}</i>${esc(t)}</span>`).join('')}</div>` : ''
let missing = []
const topicHtml = (t, shots) => `<section class="topic" id="t-${t.id}"><h3>${esc(t.title)}${t.adv ? '<span class="adv">أداة متقدمة</span>' : ''}</h3>${t.nav ? `<div class="nav">المسار: ${esc(t.nav)}</div>` : ''}<p>${md(t.intro)}</p><ol>${t.steps.map((s) => `<li>${md(s)}</li>`).join('')}</ol>${t.notes?.length ? `<div class="note"><b>ملاحظات</b><ul>${t.notes.map((n) => `<li>${md(n)}</li>`).join('')}</ul></div>` : ''}${shots.map(([shot, caption]) => `<figure>${img(shot)}<figcaption>${esc(caption)}</figcaption>${legendOf(shot.legend)}</figure>`).join('')}</section>`
const doc = (title, body) => `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${css}</style></head><body>${body}</body></html>`
const today = new Date().toLocaleDateString('ar-EG-u-nu-latn', { year: 'numeric', month: 'long', day: 'numeric' })
const cover = (role, summary, kind = 'دليل المستخدم') => `<section class="cover"><small>${kind}</small><h1>${esc(role)}</h1><p>${esc(summary)}</p><div class="meta">منظومة ERP — XO Arcade · الإصدار 1.1.0<br>${today}<br>الصور من شركة تجريبية؛ كل الأسماء والأرقام فيها للتوضيح فقط.</div></section>`
const toc = (groups) => `<section class="toc page"><h2>المحتويات</h2><div class="two">${groups.map(([h, items]) => `<h4>${esc(h)}</h4>${items.map(([id, title]) => `<a href="#${id}"><span>${esc(title)}</span><u></u><b></b></a>`).join('')}`).join('')}</div></section>`
const appendix = `<section class="sec page" id="a-keys"><h2>اختصارات لوحة المفاتيح</h2><p>على ماك استخدم Cmd بدلاً من Ctrl.</p><table><tr><th>الاختصار</th><th>الوظيفة</th></tr>${SHORTCUTS.map(([k, v]) => `<tr><td><span class="kbd">${k}</span></td><td>${v}</td></tr>`).join('')}</table></section><section class="sec" id="a-faq"><h2>حل المشكلات الشائعة</h2><table><tr><th style="width:34%">المشكلة</th><th>الحل</th></tr>${FAQ.map(([q, a]) => `<tr><td>${q}</td><td>${a}</td></tr>`).join('')}</table></section><section class="sec" id="a-words"><h2>معاني المصطلحات</h2><table>${GLOSSARY.map(([q, a]) => `<tr><th style="width:26%">${q}</th><td>${a}</td></tr>`).join('')}</table></section>`
const appendixToc = ['ملاحق', [['a-keys', 'اختصارات لوحة المفاتيح'], ['a-faq', 'حل المشكلات الشائعة'], ['a-words', 'معاني المصطلحات']]]
const has = (role, p) => guide.roles[role].admin || guide.roles[role].permissions.includes(p)
const included = (role, t) => (!t.roles || t.roles.includes(role)) && (!t.p || t.p.some((p) => has(role, p))) && (!t.all || t.all.every((p) => has(role, p))) && (!t.not || t.not.every((p) => !has(role, p)))
const jobs = []
for (const [role, meta] of Object.entries(ROLE_META)) {
  const mine = topics.filter((t) => included(role, t)), perms = guide.roles[role]
  const list = perms.admin ? Object.keys(PERM) : perms.permissions
  const grouped = {}; for (const p of list) if (PERM[p]) (grouped[GROUPS[p.split('.')[0]]] ??= []).push(PERM[p])
  const not = Object.keys(PERM).filter((p) => !list.includes(p)); const deniedGroups = {}; for (const p of not) (deniedGroups[GROUPS[p.split('.')[0]]] ??= []).push(PERM[p])
  const chapters = Object.keys(CHAPTERS).map((c) => [c, mine.filter((t) => t.ch === c)]).filter(([, l]) => l.length)
  const body = cover(meta.title, meta.summary) + toc([['عن دورك', [['r-about', 'مهام الدور والروتين اليومي'], ['r-perms', 'ما يمكنك وما لا يمكنك عمله']]], ...chapters.map(([c, l]) => [CHAPTERS[c], l.map((t) => ['t-' + t.id, t.title + (t.adv ? ' (متقدم)' : '')])]), appendixToc])
    + `<section class="sec page" id="r-about"><h2>مهام ${esc(meta.title)}</h2><p>${esc(meta.summary)}</p><h3>الروتين اليومي المقترح</h3><ol>${meta.daily.map((d) => `<li>${md(d)}</li>`).join('')}</ol><div class="note"><b>كيف تستخدم هذا الدليل</b><ul><li>الأرقام الحمراء على الصور تشير إلى الأزرار، ومعناها مكتوب أسفل كل صورة.</li><li>«المسار» أعلى كل موضوع يوضح كيف تصل إلى الشاشة.</li><li>المواضيع المعلّمة «أداة متقدمة» تحتاج تفعيل «إظهار الأدوات المتقدمة» من الإعدادات.</li><li>الدليل مبني على صلاحيات الدور الافتراضية. إذا عدّل مدير النظام صلاحياتك فقد تختلف بعض الأزرار.</li></ul></div></section><section class="sec" id="r-perms"><h2>ما يمكنك عمله</h2><table><tr><th style="width:24%">القسم</th><th>الصلاحيات</th></tr>${Object.entries(grouped).map(([g, l]) => `<tr><td>${g}</td><td>${l.join('، ')}</td></tr>`).join('')}</table>${not.length && !perms.admin ? `<h2>ما يحتاج صلاحية شخص آخر</h2><table><tr><th style="width:24%">القسم</th><th>غير متاح لدورك</th></tr>${Object.entries(deniedGroups).map(([g, l]) => `<tr><td>${g}</td><td>${l.join('، ')}</td></tr>`).join('')}</table>` : ''}</section>`
    + chapters.map(([c, l]) => `<div class="chapter" id="c-${c}"><h2>${CHAPTERS[c]}</h2><span>عدد المواضيع: ${l.length}</span></div>` + l.map((t) => topicHtml(t, t.shots.map((s, i) => { const shot = result.shots[s.ext ? 'ext/' + s.ext : `${role}/${t.id}-${i}`]; if (!shot) missing.push(`${role}: ${t.id}-${i}`); return shot && [shot, s.c] }).filter(Boolean))).join('')).join('') + appendix
  const html = join(work, role + '.html'); await writeFile(html, doc('دليل ' + meta.title, body)); jobs.push({ html, pdf: join(out, meta.file + '.pdf'), footer: 'دليل المستخدم — ' + meta.title })
}
{
  const items = CONTROL_TOPICS.map(([id, title, intro, steps, notes, shots]) => ({ id, title, intro, steps, notes, shots: shots.map(([k, c]) => { const s = control.shots['control/' + k]; if (!s) missing.push('control: ' + k); return s && [s, c] }).filter(Boolean) }))
  const body = cover('مسؤول التراخيص', 'إدارة تراخيص العملاء والأجهزة والشركات ونقلها أونلاين ونشر إصدارات سطح المكتب من لوحة ‎/control.') + toc([['لوحة التراخيص', items.map((t) => ['t-' + t.id, t.title])]]) + `<section class="sec page"><h2>مهام مسؤول التراخيص</h2><ol><li>إنشاء ترخيص لكل عميل وإرسال مفتاح التفعيل.</li><li>متابعة التراخيص الموشكة على الانتهاء وتجديدها.</li><li>متابعة الأجهزة وإلغاء المفقود منها.</li><li>متابعة عمليات نقل الشركات أونلاين وحل المتعثر.</li><li>رفع ونشر إصدارات سطح المكتب.</li></ol><div class="note">هذا الدليل لصاحب النظام ومسؤولي التراخيص فقط، وليس لموظفي الشركات العميلة.</div></section><div class="chapter"><h2>${CHAPTERS.control}</h2><span>عدد المواضيع: ${items.length}</span></div>` + items.map((t) => topicHtml(t, t.shots)).join('')
  const html = join(work, 'control.html'); await writeFile(html, doc('دليل مسؤول التراخيص', body)); jobs.push({ html, pdf: join(out, '10-دليل-مسؤول-التراخيص.pdf'), footer: 'دليل المستخدم — مسؤول التراخيص' })
}
if (missing.length) console.log('MISSING', missing.length, missing.join(' | '))
await writeFile(join(work, 'jobs.json'), JSON.stringify(jobs))
const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE
await electronRun(electron, [join(here, 'render.cjs'), join(work, 'jobs.json'), join(work, 'profile')], env)
