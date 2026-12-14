const { app, BrowserWindow, nativeTheme } = require('electron')
const { writeFile, readFile, mkdir } = require('node:fs/promises')
const { join } = require('node:path')
const [planFile, out] = process.argv.slice(-2)
app.setPath('userData', join(out, 'profile')); app.disableHardwareAcceleration(); app.commandLine.appendSwitch('force-device-scale-factor', '1.5'); app.on('window-all-closed', () => undefined)
app.whenReady().then(async () => {
  nativeTheme.themeSource = 'light'
  const plan = JSON.parse(await readFile(planFile, 'utf8')); const result = { shots: {}, problems: [] }
  const win = new BrowserWindow({ width: 1240, height: 800, useContentSize: true, show: false, webPreferences: { offscreen: true, backgroundThrottling: false } })
  const js = (c) => win.webContents.executeJavaScript(c); const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const load = async (path) => { await win.loadURL(plan.baseUrl + path).catch(() => undefined); await sleep(1400) }
  const helper = `window.__find=(t)=>[...document.querySelectorAll('button,a,label,th,[role=menuitem]')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0}).sort((a,b)=>a.textContent.trim().length-b.textContent.trim().length).find(e=>e.textContent.trim()===t)||[...document.querySelectorAll('button,a,label,th,[role=menuitem]')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0}).sort((a,b)=>a.textContent.trim().length-b.textContent.trim().length).find(e=>e.textContent.trim().startsWith(t))`
  const shot = async (key, { path, clicks = [], mark = [], h = 800 }) => {
    try {
      win.setContentSize(1240, h); if (path) await load(path); await js(helper + ';0')
      for (const c of clicks) { if (typeof c === 'number') { await sleep(c); continue } const at = await js(`(()=>{const e=${c.startsWith('js:') ? c.slice(3) : `window.__find(${JSON.stringify(c)})`};if(!e)return null;e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}})()`); if (!at) throw new Error('no ' + c); win.webContents.sendInputEvent({ type: 'mouseMove', ...at }); win.webContents.sendInputEvent({ type: 'mouseDown', button: 'left', clickCount: 1, ...at }); win.webContents.sendInputEvent({ type: 'mouseUp', button: 'left', clickCount: 1, ...at }); await sleep(900) }
      const missing = await js(`(()=>{document.getElementById('gm')?.remove();const l=document.createElement('div');l.id='gm';l.style.cssText='position:fixed;inset:0;z-index:2147483647;pointer-events:none';const miss=[];let n=0;window.__legend=[];for(const t of ${JSON.stringify(mark)}){const e=window.__find(t)||[...document.querySelectorAll('h1,h2,span,label')].find(x=>x.textContent.trim().startsWith(t));if(!e){miss.push(t);continue}const r=e.getBoundingClientRect();n++;window.__legend.push(t);const b=document.createElement('div');b.style.cssText='position:fixed;left:'+(r.left-4)+'px;top:'+(r.top-4)+'px;width:'+(r.width+8)+'px;height:'+(r.height+8)+'px;border:2.5px solid #e0452f;border-radius:10px';const g=document.createElement('div');g.textContent=n;g.style.cssText='position:fixed;left:'+(r.right-8)+'px;top:'+(r.top-15)+'px;width:24px;height:24px;border-radius:50%;background:#e0452f;color:#fff;font:700 13px/24px Cairo;text-align:center';l.append(b,g)}document.body.append(l);return miss})()`)
      if (missing.length) result.problems.push(key + ': not marked ' + missing.join('|'))
      await sleep(250); const image = await win.webContents.capturePage(); await mkdir(join(out, 'shots/control'), { recursive: true })
      const file = join(out, 'shots/control', key + '.jpg'); await writeFile(file, image.toJPEG(80)); const s = image.getSize()
      result.shots['control/' + key] = { file, legend: await js('window.__legend'), w: s.width, h: s.height }
    } catch (e) { result.problems.push(key + ': FAILED ' + e.message) }
  }
  try {
    await load('/control/login?lang=ar')
    await shot('login', { mark: ['تسجيل الدخول'] })
    await js(`(()=>{const set=(s,v)=>{const i=document.querySelector(s);i.value=v;i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}))};set('input[type=email]',${JSON.stringify(plan.email)});set('input[type=password]',${JSON.stringify(plan.password)});document.querySelector('form button[type=submit]').click()})()`)
    await sleep(3500)
    const row = (n = 0) => `js:[...document.querySelectorAll('table tbody tr')[${n}].querySelectorAll('.fi-dropdown-trigger button, .fi-dropdown-trigger')].at(-1)`
    await shot('dashboard', { path: '/control' })
    await shot('licenses', { path: '/control/licenses', mark: ['إدارة'] })
    await shot('license-new', { path: '/control/licenses', clicks: ['js:document.querySelector(".fi-header-actions-ctn button, .fi-ac button, header button.fi-btn")'], h: 950 })
    await shot('license-menu', { path: '/control/licenses', clicks: [row(2)], h: 900 })
    await shot('license-edit', { path: '/control/licenses', clicks: [row(2), 'تعديل'], h: 950 })
    await shot('license-renew', { path: '/control/licenses', clicks: [row(2), 'تجديد الترخيص'] })
    await shot('license-suspend', { path: '/control/licenses', clicks: [row(2), 'إيقاف الترخيص مؤقتاً'] })
    await shot('license-resume', { path: '/control/licenses', clicks: [row(), 'تنشيط الترخيص'] })
    await shot('license-revoke', { path: '/control/licenses', clicks: [row(2), 'إلغاء الترخيص'] })
    await shot('license-key', { path: '/control/licenses', clicks: [row(2), 'نسخ مفتاح التفعيل'] })
    await js(`document.querySelectorAll('textarea,input').forEach(e=>0)`)
    await shot('license-rotate', { path: '/control/licenses', clicks: [row(2), 'استبدال مفتاح التفعيل'] })
    await shot('license-bind', { path: '/control/licenses', clicks: [row(2), 'تخصيص شركة الخادم'] })
    await shot('devices', { path: '/control/devices' })
    await shot('devices-menu', { path: '/control/devices', clicks: [row()] })
    await shot('device-rename', { path: '/control/devices', clicks: [row(), 'تغيير اسم الجهاز'] })
    await shot('device-revoke', { path: '/control/devices', clicks: [row(), 'إلغاء الجهاز'] })
    await shot('companies', { path: '/control/companies' })
    await shot('company-menu', { path: '/control/companies', clicks: [row()] })
    await shot('company-release', { path: '/control/companies', clicks: [row(), 'تحرير التخصيص'] })
    await shot('conversions', { path: '/control/conversions' })
    await shot('conversion-menu', { path: '/control/conversions', clicks: [row()] })
    await shot('conversion-retry', { path: '/control/conversions', clicks: [row(), 'إعادة المحاولة'] })
    await shot('conversion-cancel', { path: '/control/conversions', clicks: [row(), 'إلغاء النقل'] })
    await shot('events', { path: '/control/events' })
    await shot('releases', { path: '/control/desktop-releases', mark: ['رفع إصدار سطح المكتب'] })
    await shot('release-menu', { path: '/control/desktop-releases', clicks: [row()] })
    await shot('release-upload', { path: '/control/desktop-releases/upload', h: 900 })
    await shot('release-hide', { path: '/control/desktop-releases', clicks: [row(), 'إخفاء من صفحة التنزيل'] })
    await shot('release-delete', { path: '/control/desktop-releases', clicks: [row(), 'حذف'] })
    await shot('admins', { path: '/control/admins' })
    await shot('admin-new', { path: '/control/admins', clicks: ['js:document.querySelector(".fi-header-actions-ctn button, header button.fi-btn")'], h: 900 })
    await shot('landing', { path: '/?lang=ar', h: 900 })
    await shot('browser', { path: '/app', h: 800 })
  } catch (e) { result.problems.push('RUN ' + e.message) }
  await writeFile(join(out, 'result.json'), JSON.stringify(result)); app.exit(0)
})
