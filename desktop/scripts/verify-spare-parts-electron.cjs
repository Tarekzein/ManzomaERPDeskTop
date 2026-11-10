const { app, BrowserWindow } = require('electron')
const { writeFile } = require('node:fs/promises')
const { join } = require('node:path')
const assert = require('node:assert/strict')
const [output, baseUrl] = process.argv.slice(2)
app.setPath('userData', join(output, 'profile'))
app.disableHardwareAcceleration()
let window
const checks = [], errors = []
const js = async code => { try { return await window.webContents.executeJavaScript(`(async () => { return ${code} })()`) } catch (error) { throw new Error(error.message + '\nExpression: ' + code) } }
async function waitFor(code) {
  const until = Date.now() + 20000
  while (Date.now() < until) {
    if (await js(`Promise.resolve(${code}).then(Boolean)`)) return
    await new Promise(resolve => setTimeout(resolve, 100))
  }
  throw new Error('Timed out: ' + code + '\n' + await js('document.body.innerText.slice(-4000)'))
}
async function check(name, code) { assert.equal(await js(code), true, name); checks.push(name) }
async function screenshot(name) {
  await js('document.fonts.ready.then(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))')
  let capture
  for (let attempt = 0; attempt < 3; attempt++) {
    try { capture = await window.webContents.capturePage(); break }
    catch (error) { if (attempt === 2) throw error; await new Promise(resolve => setTimeout(resolve, 200)) }
  }
  await writeFile(join(output, name + '.png'), capture.toPNG())
}
async function fill(label, value) {
  await waitFor(`[...document.querySelectorAll('label.field')].some(l => l.querySelector('span')?.textContent.startsWith(${JSON.stringify(label)}))`)
  await js(`(() => { const field = [...document.querySelectorAll('label.field')].find(l => l.querySelector('span')?.textContent.startsWith(${JSON.stringify(label)})); if (!field) throw new Error('Missing field: '+${JSON.stringify(label)}); const input = field.querySelector('input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(String(value))}); input.dispatchEvent(new Event('input', {bubbles:true})); input.dispatchEvent(new Event('change', {bubbles:true})); })()`)
}
async function click(text, scope = 'document') {
  await js(`(() => { const button = [...${scope}.querySelectorAll('button')].find(b => b.textContent.trim().startsWith(${JSON.stringify(text)})); if (!button) throw new Error('Missing button: '+${JSON.stringify(text)}); button.click() })()`)
}
async function open(path) { await js(`window.sparePartsReview.navigate(${JSON.stringify(path)})`); await js('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))'); await waitFor('!document.querySelector(".spinner") && document.querySelector("input")'); }
app.whenReady().then(async () => {
  try {
    window = new BrowserWindow({ width: 1280, height: 1000, show: false, webPreferences: { offscreen: true, contextIsolation: true, sandbox: true, backgroundThrottling: false } })
    window.webContents.on('console-message', event => { if (event.level === 'error') errors.push(event.message) })
    window.webContents.on('render-process-gone', (_event, details) => errors.push(JSON.stringify(details)))
    await window.loadFile(join(output, 'dist/index.html'))
    await waitFor('window.sparePartsReview')
    await js(`window.sparePartsReview.start(${JSON.stringify(baseUrl)})`)
    await waitFor('document.body.innerText.includes("Initial stock") && document.querySelector("label.field input")')
    await fill('Item name', 'مسامير اختبار'); await fill('English name', 'Verification screws'); await fill('Code', 'VERIFY-SCREW')
    await fill('Quantity (', 100); await fill('Base-unit cost', 2)
    await click('Save')
    await waitFor('window.sparePartsReview.path().split("?")[0].split("/").at(-1) > 0 && document.body.innerText.includes("On hand")')
    await js(`window.part = (await window.sparePartsReview.api.get('/products', {search:'VERIFY-SCREW'})).data[0]`)
    await check('Creating a spare part in the editor saves its initial quantity', 'Number(window.part.on_hand) === 100')
    await open('/inventory/products/new')
    await waitFor('document.body.innerText.includes("Initial stock")')
    await fill('Item name', 'منتج تجريبي طويل الاسم للتأكد من عرض المكونات'); await fill('English name', 'Verification assembly with a long display name'); await fill('Code', 'VERIFY-PRODUCT')
    await fill('Sale price', 100); await fill('Quantity (', 10); await fill('Base-unit cost', 30)
    await js(`(() => { const label=[...document.querySelectorAll('label')].find(l=>l.textContent.includes('Automatically consume spare parts when sold')); label.querySelector('input').click() })()`)
    await click('Add spare part')
    await js(`(() => { document.querySelector('section.form-section [role=combobox]').focus(); document.querySelector('section.form-section [role=combobox]').click() })()`)
    await waitFor('document.querySelector("[role=option]")?.textContent.includes("Verification screws")')
    await js('document.querySelector("[role=option]").click()')
    await fill('Quantity per', 5)
    await js(`(() => { const section=[...document.querySelectorAll('section.form-section')].find(s=>s.querySelector('h3')?.textContent.includes('Spare parts used')); section.style.scrollMarginTop='80px'; section.scrollIntoView() })()`)
    await screenshot('en-product-recipe')
    await click('Save')
    await waitFor('window.sparePartsReview.path().split("?")[0].split("/").at(-1) > 0 && document.body.innerText.includes("On hand")')
    await js(`window.parentItem = (await window.sparePartsReview.api.get('/products', {search:'VERIFY-PRODUCT'})).data[0]`)
    await check('The editor persists the optional recipe and parent stock', `window.sparePartsReview.api.get('/products/'+window.parentItem.id).then(r=>r.data.uses_spare_parts && Number(r.data.spare_parts[0].quantity_per_unit)===5 && Number(r.data.on_hand)===10)`)
    window.setSize(420, 950)
    await js('window.sparePartsReview.locale("ar")')
    await waitFor('document.body.innerText.includes("قطع الغيار المستخدمة عند البيع")')
    await js(`(() => { const section=[...document.querySelectorAll('section.form-section')].find(s=>s.querySelector('h3')?.textContent.includes('قطع الغيار المستخدمة')); section.style.scrollMarginTop='80px'; section.scrollIntoView() })()`)
    await screenshot('ar-product-narrow')
    await check('Arabic product configuration fits a narrow screen', `document.documentElement.dir==='rtl' && document.documentElement.scrollWidth <= innerWidth+1`)
    await js('window.sparePartsReview.locale("en")')
    await screenshot('en-product-narrow')
    await check('English product configuration fits a narrow screen', `document.documentElement.dir==='ltr' && document.documentElement.scrollWidth <= innerWidth+1`)
    window.setSize(1280, 1000)
    await js(`(async () => { window.customer = (await window.sparePartsReview.api.post('/parties', {name:'Verification customer', is_customer:true})).data;
      window.invoice = (await window.sparePartsReview.api.post('/documents/sales_invoice', {date:new Date().toLocaleDateString('en-CA',{timeZone:'Africa/Cairo'}),party_id:window.customer.id, warehouse_id:window.part.balances?.[0]?.warehouse_id || 1, lines:[{product_id:window.parentItem.id,quantity:2,unit_price:100}]})).data })()`)
    await open('/docs/sales_invoice/' + await js('window.invoice.id'))
    await waitFor(`document.body.innerText.includes('Spare parts required when invoiced') && document.querySelector('section[aria-label="Automatic spare parts"] tbody tr')`)
    await check('The invoice preview multiplies the recipe by sold quantity', `document.querySelector('section[aria-label="Automatic spare parts"] tbody tr td:nth-child(3)').textContent.includes('10')`)
    await screenshot('en-invoice-parts-preview')
    await click('Complete sale')
    await waitFor('document.querySelector("[role=dialog]")')
    await click('On credit', 'document.querySelector("[role=dialog]")')
    await js(`document.querySelector('[role=dialog] input[type=checkbox]').click()`)
    await click('Complete sale', 'document.querySelector("[role=dialog]")')
    await waitFor('!document.querySelector("[role=dialog]") && document.body.innerText.includes("Consumed spare parts")')
    await js(`window.invoice = (await window.sparePartsReview.api.get('/documents/sales_invoice/'+window.invoice.id)).data`)
    await check('Posting through the invoice UI deducts 2 products and 10 screws', `Promise.all([window.sparePartsReview.api.get('/products/'+window.parentItem.id),window.sparePartsReview.api.get('/products/'+window.part.id)]).then(([a,b])=>Number(a.data.on_hand)===8 && Number(b.data.on_hand)===90 && Number(window.invoice.cost_total)===80)`)
    await check('Customer invoice printing omits internal component rows', `window.sparePartsReview.print(window.invoice).then(html=>!html.includes('VERIFY-SCREW') && !html.includes('Verification screws'))`)
    await screenshot('en-invoice-posted')
    await js(`window.sparePartsReview.locale('ar')`); window.setSize(420, 950)
    await waitFor('document.body.innerText.includes("قطع الغيار المستهلكة")')
    await js(`document.querySelector('section[aria-label="قطع الغيار التلقائية"]').scrollIntoView()`)
    await screenshot('ar-invoice-parts-narrow')
    await check('Arabic component details use RTL and contain actual quantities', `document.documentElement.dir==='rtl' && document.querySelector('section[aria-label="قطع الغيار التلقائية"] tbody').textContent.includes('10')`)
    await js(`window.sparePartsReview.locale('en')`)
    await screenshot('en-invoice-parts-narrow')
    await check('Narrow invoice totals stay inside the page', `document.querySelector('.totals-sheet').getBoundingClientRect().width <= innerWidth-40`)
    window.setSize(1280, 1000)
    await js(`window.sparePartsReview.api.put('/products/'+window.parentItem.id, {name:window.parentItem.name, type:'stock', base_unit_id:window.parentItem.base_unit_id, uses_spare_parts:false})`)
    await click('Create Sales return')
    await waitFor('window.sparePartsReview.path().includes("sales_return") && document.body.innerText.includes("Expected spare-part restoration")')
    await waitFor(`document.querySelector('.dynamic-form input[type="date"]')`)
    await js(`(() => {const input=document.querySelector('table input[inputmode=decimal]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'1');input.dispatchEvent(new Event('input',{bubbles:true}))})()`)
    await waitFor(`document.querySelector('section[aria-label="Automatic spare parts"] tbody tr td:nth-child(3)').textContent.includes('5')`)
    await click('Confirm return'); await waitFor('document.querySelector("[role=dialog]")')
    await click('Confirm', 'document.querySelector("[role=dialog]")')
    await waitFor('!document.querySelector("[role=dialog]") && document.body.innerText.includes("Restored spare parts")')
    await check('A partial return restores 1 product and 5 screws after disabling the recipe', `Promise.all([window.sparePartsReview.api.get('/products/'+window.parentItem.id),window.sparePartsReview.api.get('/products/'+window.part.id)]).then(([a,b])=>Number(a.data.on_hand)===9 && Number(b.data.on_hand)===95)`)
    await screenshot('en-partial-return')
    assert.deepEqual(errors, [], 'Renderer has no console errors')
    await writeFile(join(output, 'verification.json'), JSON.stringify({ checks, errors }, null, 2))
    console.log(JSON.stringify({ result: 'passed', checks: checks.length, details: checks, screenshots: output }))
    app.exit(0)
  } catch (error) {
    console.error(error)
    if (window) await screenshot('failure').catch(() => undefined)
    console.log(JSON.stringify({ result: 'failed', completed: checks, errors, screenshots: output }))
    app.exit(1)
  }
})
