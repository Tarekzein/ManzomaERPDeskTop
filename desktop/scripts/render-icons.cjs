/**
 * Electron helper for generate-icons.mjs: renders SVG sources to exact-size,
 * transparent PNGs with Chromium (offscreen, device scale factor 1).
 * Usage (spawned): electron render-icons.cjs <jobs.json>
 */
const { app, BrowserWindow } = require('electron')
const { readFileSync, writeFileSync } = require('node:fs')

app.commandLine.appendSwitch('force-device-scale-factor', '1')
app.commandLine.appendSwitch('high-dpi-support', '1')
app.disableHardwareAcceleration()

const jobs = JSON.parse(readFileSync(process.argv[process.argv.length - 1], 'utf8'))
// Each job destroys its window; without this, Electron quits once none remain.
app.on('window-all-closed', () => undefined)

app.whenReady().then(async () => {
  try {
    for (const job of jobs) {
      let svg = readFileSync(job.svg, 'utf8')
      if (job.viewBox) svg = svg.replace(/viewBox="[^"]*"/, `viewBox="${job.viewBox}"`)
      svg = svg.replace(/\swidth="\d+"/, ` width="${job.size}"`).replace(/\sheight="\d+"/, ` height="${job.size}"`)
      const win = new BrowserWindow({
        width: job.size, height: job.size, useContentSize: true, show: false, frame: false, transparent: true,
        backgroundColor: '#00000000', webPreferences: { offscreen: true, sandbox: true, contextIsolation: true },
      })
      const html = `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:transparent;overflow:hidden}svg{display:block}</style></head><body>${svg}</body></html>`
      const page = job.out.replace(/\.png$/, '.html')
      writeFileSync(page, html)
      await win.loadFile(page)
      await new Promise((resolve) => setTimeout(resolve, 120))
      const image = await win.webContents.capturePage({ x: 0, y: 0, width: job.size, height: job.size })
      const sized = image.getSize().width === job.size ? image : image.resize({ width: job.size, height: job.size, quality: 'best' })
      writeFileSync(job.out, sized.toPNG())
      win.destroy()
    }
    app.exit(0)
  } catch (error) {
    console.error(error)
    app.exit(1)
  }
})
