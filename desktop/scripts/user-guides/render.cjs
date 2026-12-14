const { app, BrowserWindow } = require('electron')
const { writeFile, readFile } = require('node:fs/promises')
const [jobFile, tmp] = process.argv.slice(-2)
app.setPath('userData', tmp); app.disableHardwareAcceleration(); app.on('window-all-closed', () => undefined)
process.on('unhandledRejection', (e) => { console.error(e); app.exit(1) })
app.whenReady().then(async () => {
  const jobs = JSON.parse(await readFile(jobFile, 'utf8'))
  for (const job of jobs) {
    const win = new BrowserWindow({ show: false, width: 900, height: 1200, webPreferences: { webSecurity: false } })
    await win.loadFile(job.html)
    await win.webContents.executeJavaScript(`Promise.all([document.fonts.ready, ...[...document.images].map(i => i.complete ? 1 : new Promise(r => { i.onload = i.onerror = r }))]).then(() => [...document.images].filter(i => !i.naturalWidth).length)`).then((n) => { if (n) console.log(job.pdf, 'broken images', n) })
    const print = () => win.webContents.printToPDF({ pageSize: 'A4', printBackground: true, preferCSSPageSize: true, generateTaggedPDF: true, generateDocumentOutline: true, displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: `<div style="width:100%;font:8px Cairo,Arial;color:#667;padding:0 14mm;display:flex;justify-content:space-between;direction:rtl"><span>${job.footer}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`, margins: { top: 0.55, bottom: 0.65, left: 0.5, right: 0.5 } })
    // First pass finds each topic's page; the second prints those numbers into the contents.
    const first = (await print()).toString('latin1')
    const start = {}; for (const m of first.matchAll(/(?:^|\n)(\d+) 0 obj\b/g)) start[m[1]] = m.index + m[0].length
    const object = (n) => start[n] === undefined ? '' : first.slice(start[n], first.indexOf('endobj', start[n]))
    const order = []; const walk = (n) => { const o = object(n); const kids = /\/Kids\s+\[([^\]]*)\]/.exec(o); if (/\/Type\s+\/Pages\b/.test(o) && kids) for (const k of kids[1].matchAll(/(\d+) 0 R/g)) walk(k[1]); else order.push(Number(n)) }
    walk(/\/Type\s+\/Catalog\s+\/Pages\s+(\d+) 0 R/.exec(first)[1])
    const pages = {}; for (const m of object(/\/Dests\s+(\d+) 0 R/.exec(first)[1]).matchAll(/\/([\w-]+)\s+\[(\d+) 0 R/g)) pages[m[1]] = order.indexOf(Number(m[2])) + 1
    const unresolved = await win.webContents.executeJavaScript(`(()=>{const p=${JSON.stringify(pages)};let n=0;document.querySelectorAll('.toc a').forEach(a=>{const v=p[a.getAttribute('href').slice(1)];if(v)a.querySelector('b').textContent=v;else n++});return n})()`)
    if (unresolved) console.log(job.pdf, 'contents entries without a page', unresolved)
    const pdf = await print()
    await writeFile(job.pdf, pdf); console.log(job.pdf.split('/').pop(), (pdf.length / 1048576).toFixed(1) + ' MB', order.length + ' pages'); win.destroy()
  }
  app.exit(0)
})
