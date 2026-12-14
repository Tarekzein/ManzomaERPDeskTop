const { app, BrowserWindow } = require('electron')
const { writeFile, readFile, mkdir } = require('node:fs/promises')
const { join } = require('node:path')
const [planFile, dist, out] = process.argv.slice(-3)
app.setPath('userData', join(out, 'profile'))
app.disableHardwareAcceleration()
app.commandLine.appendSwitch('force-device-scale-factor', '1.5')
app.on('window-all-closed', () => undefined)
app.whenReady().then(async () => {
  const plan = JSON.parse(await readFile(planFile, 'utf8'))
  const result = { roles: {}, shots: {}, problems: [] }
  let win, errors = []
  const js = (code) => win.webContents.executeJavaScript(code)
  const W = 1240, H = 800
  const open = async (query, file) => {
    if (win) win.destroy()
    win = new BrowserWindow({ width: W, height: H, useContentSize: true, show: false, webPreferences: { offscreen: true, contextIsolation: false, sandbox: false, backgroundThrottling: false } })
    win.webContents.on('console-message', (e) => { if (e.level === 'error') errors.push(e.message) })
    if (file) { await win.loadFile(file); await new Promise((r) => setTimeout(r, 900)); await js('window.guide={idle:async()=>{},rect:()=>null};0'); return }
    await win.loadFile(join(dist, 'index.html'), { query })
    for (let i = 0; i < 100 && !(await js('Boolean(window.guide)')); i++) await new Promise((r) => setTimeout(r, 50))
  }
  const capture = async (key, shot, dir, session) => {
    errors = []
    try {
      const [w, h] = [shot.w || W, shot.h || H]
      win.setContentSize(w, h); await new Promise((r) => setTimeout(r, 120))
      for (const [name, ...args] of shot.do || []) {
        if (name === 'wait') { await new Promise((r) => setTimeout(r, args[0])); continue }
        if (name === 'js') { await js(args[0]); continue }
        await js(`(async()=>{ await window.guide[${JSON.stringify(name)}](...${JSON.stringify(args)}) })()`)
        await js('window.guide.idle()')
      }
      await js('window.guide.idle()')
      const { legend, missing } = shot.mark?.length ? await js(`window.guide.mark(${JSON.stringify(shot.mark)})`) : { legend: [], missing: [] }
      if (missing.length) result.problems.push(`${key}: not marked: ${missing.join(' | ')}`)
      await new Promise((r) => setTimeout(r, 120))
      let clip
      const rect = shot.full ? null : await js('window.guide.rect()')
      if (rect) { const m = 22; const x = Math.max(0, Math.floor(rect.x - m)), y = Math.max(0, Math.floor(rect.y - m)); clip = { x, y, width: Math.min(w - x, Math.ceil(rect.width + m * 2)), height: Math.min(h - y, Math.ceil(rect.height + m * 2)) } }
      let image = await win.webContents.capturePage(clip)
      const size = image.getSize()
      await mkdir(dir, { recursive: true })
      const file = join(dir, key.replace(/[^\w.-]+/g, '_') + '.jpg')
      await writeFile(file, image.toJPEG(80))
      const body = await js('document.body.innerText.slice(0,6000)')
      if (/ليس لديك صلاحية|الصفحة غير موجودة|حدث خطأ/.test(body)) result.problems.push(`${key}: shows an access or error message`)
      if (errors.length) result.problems.push(`${key}: console ${errors[0].slice(0, 160)}`)
      result.shots[(session ? session + "/" : "") + key] = { file, legend, w: size.width, h: size.height }
    } catch (error) { result.problems.push(`${key}: FAILED ${String(error.message || error).slice(0, 260)}`) }
  }
  try {
    for (const session of plan.sessions) {
      if (session.query) { for (const shot of session.shots) { await open(shot.query || session.query, shot.file); await capture(shot.key, shot, join(out, "shots", session.name), session.name) } continue }
      await open({})
      result.roles[session.name] = await js(`window.guide.start(${JSON.stringify(plan.baseUrl)}, ${JSON.stringify(session.username)}, ${JSON.stringify(plan.password)}, ${JSON.stringify(session.mode)})`)
      for (const shot of session.shots) {
        await js(`window.guide.reset(${Boolean(shot.adv)})`)
        await capture(shot.key, shot, join(out, "shots", session.name), session.name)
        // Leave any open dialog behind by reloading; role sign-in is cheap and state stays clean.
        if (await js('Boolean(window.guide.rect())') || !shot.keep) { await open({}); await js(`window.guide.start(${JSON.stringify(plan.baseUrl)}, ${JSON.stringify(session.username)}, ${JSON.stringify(plan.password)}, ${JSON.stringify(session.mode)})`) }
      }
      console.log(session.name, session.shots.length)
    }
  } catch (error) { result.problems.push('RUN: ' + error.message) }
  await writeFile(join(out, 'result.json'), JSON.stringify(result, null, 1))
  app.exit(0)
})
