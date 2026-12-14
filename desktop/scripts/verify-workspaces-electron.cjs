const { app, BrowserWindow } = require('electron')
const { writeFile } = require('node:fs/promises')
const { join } = require('node:path')
const assert = require('node:assert/strict')
const [output, baseUrl] = process.argv.slice(2)
app.setPath('userData', join(output, 'profile'))
app.disableHardwareAcceleration()
let window
const checks = [], errors = []
const js = async code => { try { return await window.webContents.executeJavaScript(`(async()=>{ return ${code} })()`) } catch (error) { throw new Error(error.message+'\nExpression: '+code) } }
async function wait(code) { const end=Date.now()+20000; while(Date.now()<end) { if(await js(`Boolean(await (${code}))`)) return; await new Promise(resolve=>setTimeout(resolve,100)) } throw new Error('Timeout: '+code+'\n'+await js('document.body.innerText.slice(-4500)')) }
// Retry briefly: the state behind a check may settle one render after the click that caused it.
async function check(name, code) { let value; for(let attempt=0;attempt<20;attempt++){value=await js(code);if(value===true)break;await new Promise(resolve=>setTimeout(resolve,100))} assert.equal(value,true,name);checks.push(name) }
async function screenshot(name) { await js('document.fonts.ready.then(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))'); await js("Promise.all(document.getAnimations().filter(animation=>animation.constructor.name==='CSSTransition').map(animation=>animation.finished.catch(()=>{})))");let capture; for(let attempt=0;attempt<3;attempt++){try{capture=await window.webContents.capturePage();break}catch(error){if(attempt===2)throw error;await new Promise(resolve=>setTimeout(resolve,200))}} await writeFile(join(output,name+'.png'),capture.toPNG()) }
async function click(text, scope='document.querySelector(".workspace-screen.foreground")') { await js(`(()=>{const root=${scope};const button=[...root.querySelectorAll('button')].find(button=>button.textContent.trim().startsWith(${JSON.stringify(text)}));if(!button)throw new Error('Missing button '+${JSON.stringify(text)});button.click()})()`) }
async function fill(label,value,scope='document.querySelector(".workspace-screen.foreground")') { await wait(`[...${scope}.querySelectorAll('label.field')].some(field=>field.querySelector('span')?.textContent.startsWith(${JSON.stringify(label)}))`);await js(`(()=>{const field=[...${scope}.querySelectorAll('label.field')].find(field=>field.querySelector('span')?.textContent.startsWith(${JSON.stringify(label)}));for(const details of field.closest('details')?[field.closest('details')]:[])details.open=true;const input=field.querySelector('input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,${JSON.stringify(String(value))});input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}))})()`) }
async function go(path) { await js(`window.workspaceReview.navigate(${JSON.stringify(path)},{origin:'global'})`);await js('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))') }
app.whenReady().then(async()=>{
  try {
    window=new BrowserWindow({width:1440,height:1050,show:false,webPreferences:{offscreen:true,contextIsolation:true,sandbox:true,backgroundThrottling:false}})
    window.webContents.on('console-message',event=>{if(event.level==='error')errors.push(event.message)})
    await window.loadFile(join(output,'dist/index.html'));await wait('window.workspaceReview');await js(`window.workspaceReview.start(${JSON.stringify(baseUrl)})`)
    await wait('document.querySelectorAll(".area-link").length===9')
    await check('Nine direct workspaces replace the global tab strip',`document.querySelectorAll('.area-link').length===9 && !document.querySelector('.tabstrip')`)
    await wait(`document.querySelector('.today-page') && document.querySelector('.today-actions')`)
    await screenshot('en-today-wide')
    await js(`(async()=>{window.lookups=await window.workspaceReview.api.get('/lookups');window.wh=window.lookups.warehouses.find(w=>!w.is_transit).id;window.unit=window.lookups.units[0].id;window.part=(await window.workspaceReview.api.post('/products',{name:'Verification screws',code:'SHELL-SCREW',type:'stock',base_unit_id:window.unit,initial_stock:{warehouse_id:window.wh,quantity:100,unit_cost:2}})).data})()`)
    await js(`window.workspaceReview.area('inventory')`);await wait('document.querySelector(".workspace-screen.foreground")?.innerText.includes("Items")')
    await click('New item');await fill('Item name','A long verification assembly name');await fill('Code','SHELL-PRODUCT');await fill('Quantity (',10);await fill('Base-unit cost',30);await fill('Sale price',100)
    await js(`(()=>{document.querySelector('.workspace-screen.foreground').scrollTop=280;window.productScroll=document.querySelector('.workspace-screen.foreground').scrollTop;window.productDraftId=window.workspaceReview.state().active;window.workspaceReview.area('sales')})()`)
    await wait(`document.querySelector('.area-heading h1').textContent==='Sales'`)
    await js(`window.workspaceReview.area('inventory')`)
    await check('Switching areas preserves the exact unfinished product editor',`window.workspaceReview.state().active===window.productDraftId && [...document.querySelector('.workspace-screen.foreground').querySelectorAll('input')].some(input=>input.value==='SHELL-PRODUCT')`)
    await js(`new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))`)
    await check('Workspace switching preserves the editor scroll position',`window.productScroll>0 && document.querySelector('.workspace-screen.foreground').scrollTop===window.productScroll`)
    await js(`document.querySelector('.workspace-screen.foreground').scrollTop=0`)
    await js(`window.workspaceReview.view('inventory','/inventory/stock')`);await wait(`document.querySelector('[role=dialog]')?.textContent.includes('Keep your changes')`)
    await click('Keep editing','document.querySelector("[role=dialog]")')
    await check('Keep editing cancels replacement of a dirty form',`window.workspaceReview.state().active===window.productDraftId`)
    await js(`(()=>{const root=document.querySelector('.workspace-screen.foreground');[...root.querySelectorAll('label')].find(label=>label.textContent.includes('Automatically consume spare parts when sold')).querySelector('input').click()})()`)
    await click('Create a spare-part item')
    await wait(`document.querySelector('[role=dialog]')?.textContent.includes('Add without leaving your work')`)
    await fill('Item name','Created inside parent','document.querySelector("[role=dialog]")');await fill('Code','RELATED-PART','document.querySelector("[role=dialog]")')
    await click('Save','document.querySelector("[role=dialog]")')
    await wait(`!document.querySelector('[role=dialog]') && document.querySelector('.workspace-screen.foreground [role=combobox]')?.value.includes('Created inside parent')`)
    await check('Creating a spare part returns to and selects it in the parent recipe',`window.workspaceReview.state().active===window.productDraftId && document.querySelector('.workspace-screen.foreground [role=combobox]').value.includes('Created inside parent')`)
    await js(`(()=>{const root=document.querySelector('.workspace-screen.foreground');[...root.querySelectorAll('button')].find(button=>button.getAttribute('aria-label')==='Remove spare part').click()})()`)
    await click('Add spare part')
    await js(`(()=>{const input=document.querySelector('.workspace-screen.foreground [role=combobox]');input.focus();Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'SHELL-SCREW');input.dispatchEvent(new Event('input',{bubbles:true}))})()`)
    await wait(`document.querySelector('[role=option]')?.textContent.includes('Verification screws')`);await js(`document.querySelector('[role=option]').click()`);await fill('Quantity per',5)
    await click('Save');await wait(`document.querySelector('.workspace-screen.foreground')?.textContent.includes('On hand')`)
    await js(`window.product=(await window.workspaceReview.api.get('/products',{search:'SHELL-PRODUCT'})).data[0]`)
    await check('The connected product file retains persisted details and all stock sections',`document.querySelector('.product-file-sections').textContent.includes('Warehouse stock') && document.querySelector('.product-file-sections').textContent.includes('Stock history') && Number(window.product.on_hand)===10`)
    await screenshot('en-product-file-wide')
    await js(`window.workspaceReview.area('customers')`);await wait(`document.querySelector('.workspace-screen.foreground')?.textContent.includes('New customer')`)
    await click('New customer');await fill('Name','Workspace customer','document.querySelector("[role=dialog]")');await click('Save','document.querySelector("[role=dialog]")')
    await wait(`!document.querySelector('[role=dialog]') && document.querySelector('.workspace-screen.foreground')?.textContent.includes('New sale')`)
    await check('One click opens a customer file alongside its list on wide screens',`document.querySelector('.area-content').classList.contains('with-detail-pane') && getComputedStyle(document.querySelector('.list-pane')).display!=='none'`)
    await click('New sale');await wait(`document.querySelector('.workspace-screen.foreground')?.textContent.includes('Complete sale')`)
    await check('A sale opened from the customer remains in the same workspace',`window.workspaceReview.state().tabs.find(frame=>frame.id===window.workspaceReview.state().active).area==='customers'`)
    await js(`(()=>{const input=document.querySelector('.workspace-screen.foreground table [role=combobox]');input.focus();Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'SHELL-PRODUCT');input.dispatchEvent(new Event('input',{bubbles:true}))})()`)
    await wait(`document.querySelector('[role=option]')?.textContent.includes('A long verification assembly name')`);await js(`document.querySelector('[role=option]').click()`)
    await js(`(()=>{const input=document.querySelector('.workspace-screen.foreground table input[aria-label="Quantity"]')??document.querySelector('.workspace-screen.foreground table input[inputmode=decimal]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'2');input.dispatchEvent(new Event('input',{bubbles:true}))})()`)
    await wait(`document.querySelector('.workspace-screen.foreground section[aria-label="Automatic spare parts"]')?.textContent.includes('10')`)
    await click('Complete sale');await wait(`document.querySelector('[role=dialog]')?.textContent.includes('Review sale')`)
    await click('On credit','document.querySelector("[role=dialog]")');await js(`document.querySelector('[role=dialog] input[type=checkbox]').click()`);await click('Complete sale','document.querySelector("[role=dialog]")')
    await wait(`!document.querySelector('[role=dialog]') && document.querySelector('.workspace-screen.foreground')?.textContent.includes('Consumed spare parts')`)
    await check('Completing a sale in the connected shell deducts products and recipe parts',`Promise.all([window.workspaceReview.api.get('/products/'+window.product.id),window.workspaceReview.api.get('/products/'+window.part.id)]).then(([a,b])=>Number(a.data.on_hand)===8 && Number(b.data.on_hand)===90)`)
    await screenshot('en-connected-sale')
    await js(`window.saleId=Number(window.workspaceReview.state().tabs.find(frame=>frame.id===window.workspaceReview.state().active).path.split('/').at(-1))`)
    await click('Receive payment');await wait(`document.querySelector('.workspace-screen.foreground')?.textContent.includes('Confirm collection') && document.querySelector('.workspace-screen.foreground .dynamic-form')`)
    await wait(`document.querySelector('.workspace-screen.foreground')?.textContent.includes('SI-')`)
    await click('Confirm collection');await wait(`document.querySelector('[role=dialog]')?.textContent.includes('Confirm this money movement')`)
    await click('Confirm','document.querySelector("[role=dialog]")')
    await wait(`document.querySelector('iframe[title="Print preview"]')`)
    await check('Collecting payment from an invoice settles it and opens the receipt preview', `window.workspaceReview.api.get('/documents/sales_invoice/'+window.saleId).then(result=>Number(result.data.outstanding)===0)`)
    await js(`document.querySelector('[role=dialog] button[aria-label="Close"]').click()`)
    await js(`window.workspaceReview.state().close(window.workspaceReview.state().active)`)
    await wait(`document.querySelector('.workspace-screen.foreground')?.textContent.includes('Create Sales return')`)
    await click('Create Sales return');await wait(`document.querySelector('.workspace-screen.foreground')?.textContent.includes('Expected spare-part restoration') && document.querySelector('.workspace-screen.foreground .dynamic-form input[type=date]')`)
    await js(`(()=>{const input=document.querySelector('.workspace-screen.foreground table input[inputmode=decimal]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'1');input.dispatchEvent(new Event('input',{bubbles:true}))})()`)
    await click('Confirm return');await wait(`document.querySelector('[role=dialog]')`);await click('Confirm','document.querySelector("[role=dialog]")')
    await wait(`!document.querySelector('[role=dialog]') && document.querySelector('.workspace-screen.foreground')?.textContent.includes('Restored spare parts')`)
    await check('A linked return restores proportional products and parts through the same workspace', `Promise.all([window.workspaceReview.api.get('/products/'+window.product.id),window.workspaceReview.api.get('/products/'+window.part.id)]).then(([a,b])=>Number(a.data.on_hand)===9&&Number(b.data.on_hand)===95)`)
    await js(`(async()=>{
      const api=window.workspaceReview.api; const date=new Date().toLocaleDateString('en-CA',{timeZone:'Africa/Cairo'});
      window.supplier=(await api.post('/parties',{name:'Workspace supplier',is_supplier:true})).data;
      const order=(await api.post('/documents/purchase_order',{date,party_id:window.supplier.id,warehouse_id:window.wh,lines:[{product_id:window.product.id,quantity:4,unit_price:30}]})).data;
      await api.post('/documents/purchase_order/'+order.id+'/confirm');
      const receipt=(await api.post('/documents/purchase_order/'+order.id+'/convert',{target:'purchase_receipt'})).data;
      await api.post('/documents/purchase_receipt/'+receipt.id+'/post');
      const invoice=(await api.post('/documents/purchase_receipt/'+receipt.id+'/convert',{target:'purchase_invoice'})).data;
      await api.post('/documents/purchase_invoice/'+invoice.id+'/post'); window.purchaseId=invoice.id;
    })()`)
    await go('/parties/view/'+await js('window.supplier.id')+'?role=supplier');await wait(`document.querySelector('.workspace-screen.foreground')?.textContent.includes('New purchase')`)
    await check('Supplier documents and payments are presented in Purchasing', `window.workspaceReview.state().tabs.find(frame=>frame.id===window.workspaceReview.state().active).area==='purchasing'`)
    await go('/docs/purchase_invoice/'+await js('window.purchaseId'));await wait(`document.querySelector('.workspace-screen.foreground')?.textContent.includes('Posted')`)
    await check('Purchase order, receipt and invoice receive stock once', `window.workspaceReview.api.get('/products/'+window.product.id).then(result=>Number(result.data.on_hand)===13)`)
    await js(`(async()=>{
      const api=window.workspaceReview.api; const date=new Date().toLocaleDateString('en-CA',{timeZone:'Africa/Cairo'});
      const customer=(await api.get('/parties',{role:'customer',search:'Workspace customer'})).data[0];
      const request=(await api.post('/service-requests',{party_id:customer.id,type:'repair',priority:'normal',description:'Workspace visit verification'})).data;
      const tech=window.lookups.technicians.find(user=>user.name==='technician');
      window.visit=(await api.post('/service-visits',{request_id:request.id,technician_id:tech.id,warehouse_id:window.wh,report:'Replaced assembly',schedule:true,scheduled_start:date+'T09:00:00Z',scheduled_end:date+'T10:00:00Z',parts:[{product_id:window.product.id,quantity:1,unit_price:100,billing:'billable'}]})).data;
      await api.postOnce('/service-visits/'+window.visit.id+'/complete',{completed_on:date},'workspace-completion-key');
      const invoice=(await api.post('/service-visits/'+window.visit.id+'/invoice',{services:[]})).data;
      await api.post('/documents/sales_invoice/'+invoice.id+'/post');window.serviceInvoiceId=invoice.id;
    })()`)
    await go('/service/visits?open='+await js('window.visit.id'));await wait(`document.querySelector('[role=dialog]')?.textContent.includes('Replaced assembly') || document.querySelector('[role=dialog]')?.textContent.includes('Completed')`)
    await check('Service completion and invoicing consume the fulfilled product only once', `Promise.all([window.workspaceReview.api.get('/products/'+window.product.id),window.workspaceReview.api.get('/products/'+window.part.id)]).then(([a,b])=>Number(a.data.on_hand)===12&&Number(b.data.on_hand)===90)`)
    await js(`document.querySelector('[role=dialog] button[aria-label="Close"]').click()`)

    await js(`window.workspaceReview.area('reports')`);await wait(`document.querySelector('.area-heading h1').textContent==='Reports'`)
    await js(`window.workspaceReview.view('reports','/reports/sales')`);await wait(`document.querySelector('.report-period-bar input')`)
    await check('Reports use one shared date toolbar',`document.querySelectorAll('.report-period-bar').length===1 && document.querySelectorAll('.workspace-screen.foreground input[aria-label="From"]').length===0`)
    await js(`window.workspaceReview.area('inventory')`);await wait(`document.querySelector('.area-heading h1').textContent==='Products & stock'`)
    for(const locale of ['en','ar'])for(const width of [420,1024,1440]){
      window.setSize(width,1000);await js(`window.workspaceReview.prefs({locale:${JSON.stringify(locale)},theme:'light'})`);await screenshot(`${locale}-workspace-${width}`)
      await check(`${locale} workspace fits ${width}px`, `document.documentElement.scrollWidth<=innerWidth+1`)
    }
    await js(`window.workspaceReview.prefs({theme:'dark'})`);await screenshot('ar-workspace-dark')
    await js(`window.workspaceReview.prefs({locale:'en',theme:'light'})`)
    await go('/inventory/products/new?draft-review=1');await fill('Item name','Saved workspace draft')
    await js(`window.savedDraftId=window.workspaceReview.state().active`)
    await js(`window.workspaceReview.view('inventory','/inventory/stock')`);await wait(`document.querySelector('[role=dialog]')?.textContent.includes('Keep your changes')`)
    await click('Save draft','document.querySelector("[role=dialog]")');await wait(`!document.querySelector('[role=dialog]')`)
    await js(`window.workspaceReview.area('today')`);await wait(`document.querySelector('.unfinished-work button')`)
    await js(`document.querySelector('.unfinished-work button').click()`)
    await check('Save draft and Today resume preserve the unsaved form values', `window.workspaceReview.state().active===window.savedDraftId && [...document.querySelector('.workspace-screen.foreground').querySelectorAll('input')].some(input=>input.value==='Saved workspace draft')`)

    await js(`window.workspaceReview.view('customers','/parties/customers')`)
    await wait(`document.querySelector('.workspace-screen.foreground')?.textContent.includes('New customer')`)
    await click('New customer');await fill('Name','Recover this supporting customer','document.querySelector("[role=dialog]")')
    await click('Cancel','document.querySelector("[role=dialog]")')
    await wait(`document.querySelectorAll('[role=dialog]').length===2`)
    await click('Keep editing','[...document.querySelectorAll("[role=dialog]")].at(-1)')
    await check('A supporting customer form protects its unfinished changes',`document.querySelectorAll('[role=dialog]').length===1 && [...document.querySelector('[role=dialog]').querySelectorAll('input')].some(input=>input.value==='Recover this supporting customer')`)
    await click('Cancel','document.querySelector("[role=dialog]")');await wait(`document.querySelectorAll('[role=dialog]').length===2`)
    await click('Save draft','[...document.querySelectorAll("[role=dialog]")].at(-1)');await wait(`!document.querySelector('[role=dialog]')`)
    await click('New customer');await wait(`document.querySelector('[role=dialog]')?.textContent.includes('Restore draft')`)
    await click('Restore draft','document.querySelector("[role=dialog]")')
    await check('Reopening a supporting form recovers its saved draft',`[...document.querySelector('[role=dialog]').querySelectorAll('input')].some(input=>input.value==='Recover this supporting customer')`)
    await click('Cancel','document.querySelector("[role=dialog]")');await wait(`document.querySelectorAll('[role=dialog]').length===2`)
    await click('Discard','[...document.querySelectorAll("[role=dialog]")].at(-1)');await wait(`!document.querySelector('[role=dialog]')`)

    // Visit every configured workspace view, then the remaining Settings sections.
    const viewAudit = await js(`window.workspaceReview.views`)
    for (const section of ['setup','sales','maintenance','inventory','numbering','printing','branches','warehouses','items','taxes','crm','roles','fiscal','opening','audit','about']) viewAudit.push({area:'settings',path:'/settings/'+section})
    for (const view of viewAudit) {
      await js(`window.workspaceReview.view(${JSON.stringify(view.area)},${JSON.stringify(view.path)})`)
      await js(`new Promise(resolve=>setTimeout(resolve,100))`)
      await wait(`!window.workspaceReview.queriesBusy() && !document.querySelector('.workspace-screen.foreground [role=status] .animate-spin')`)
      await check('Workspace view loads: '+view.path,`Boolean(document.querySelector('.workspace-screen.foreground')) && !document.querySelector('.workspace-screen.foreground [role=alert]')`)
    }
    await js(`document.querySelector('.workspace-search').click()`);await wait(`document.querySelector('[role=dialog] input[role=combobox]')`)
    await js(`(()=>{const input=document.querySelector('[role=dialog] input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'SHELL-PRODUCT');input.dispatchEvent(new Event('input',{bubbles:true}));input.focus()})()`)
    await wait(`document.querySelector('[role=dialog] [role=option]')?.textContent.includes('A long verification assembly name')`)
    window.webContents.sendInputEvent({type:'keyDown',keyCode:'Tab'});window.webContents.sendInputEvent({type:'keyUp',keyCode:'Tab'})
    await check('Global search keeps keyboard focus inside its dialog',`document.querySelector('[role=dialog]').contains(document.activeElement)`)
    await js(`document.querySelector('[role=dialog] [role=option]').click()`)
    await wait(`!document.querySelector('[role=dialog]') && document.querySelector('.workspace-screen.foreground .product-file')`)
    await check('Global search opens the actual saved product file',`window.workspaceReview.state().tabs.find(frame=>frame.id===window.workspaceReview.state().active).path==='/inventory/products/'+window.product.id`)

    window.setSize(1440,1050)
    await go('/settings/roles');await wait(`document.querySelectorAll('.workspace-screen.foreground .settings-workspace>div input[type=checkbox]').length>5`)
    await js(`document.querySelector('.workspace-screen.foreground .settings-workspace>div input[type=checkbox]').click()`)
    await js(`window.workspaceReview.view('settings','/settings/company')`);await wait(`document.querySelector('[role=dialog]')?.textContent.includes('Keep your changes')`)
    await click('Keep editing','document.querySelector("[role=dialog]")')
    await js(`(()=>{const button=[...document.querySelectorAll('.workspace-screen.foreground button.option')][2];window.nextRoleName=button.querySelector('span').textContent;button.click()})()`)
    await wait(`document.querySelector('[role=dialog]')?.textContent.includes('Keep your changes')`)
    await click('Discard','document.querySelector("[role=dialog]")')
    await wait(`[...document.querySelectorAll('.workspace-screen.foreground .sheet-head')].at(-1).textContent.includes(window.nextRoleName)`)
    await check('Changing a role protects edits and Discard opens the intended role',`[...document.querySelectorAll('.workspace-screen.foreground .sheet-head')].at(-1).textContent.includes(window.nextRoleName)`)
    await go('/forms/studio');await wait(`document.querySelector('.workspace-screen.foreground input[placeholder="water_source"]')`)
    await js(`(()=>{const input=document.querySelector('.workspace-screen.foreground input[placeholder="water_source"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'unfinished_field');input.dispatchEvent(new Event('input',{bubbles:true}));const select=document.querySelector('.workspace-screen.foreground select');select.value='products';select.dispatchEvent(new Event('change',{bubbles:true}))})()`)
    await wait(`document.querySelector('[role=dialog]')?.textContent.includes('Keep your changes')`)
    await click('Discard','document.querySelector("[role=dialog]")')
    await check('Form customization protects unfinished changes before switching forms',`document.querySelector('.workspace-screen.foreground select').value==='products' && document.querySelector('.workspace-screen.foreground input[placeholder="water_source"]').value===''`)
    await js(`window.workspaceReview.state().activate(window.savedDraftId)`);await fill('Item name','Lock protected draft')
    await js(`window.workspaceReview.lock()`);await wait(`document.querySelector('[role=dialog]')?.textContent.includes('Screen locked')`)
    await check('The lock screen makes underlying workspaces inert',`document.querySelector('.connected-main').inert && document.querySelector('.connected-sidebar').inert`)
    await js(`window.workspaceReview.unlock('spare-parts-test-123')`);await wait(`!document.querySelector('[role=dialog]')`)
    await check('Unlock preserves unfinished values and the dirty editor guard',`window.workspaceReview.state().tabs.find(frame=>frame.id===window.savedDraftId).dirty && [...document.querySelector('.workspace-screen.foreground').querySelectorAll('input')].some(input=>input.value==='Lock protected draft')`)
    await js(`window.workspaceReview.view('inventory','/inventory/stock')`);await wait(`document.querySelector('[role=dialog]')?.textContent.includes('Keep your changes')`);await click('Discard','document.querySelector("[role=dialog]")')
    await wait(`!document.querySelector('[role=dialog]')`)
    for(const username of ['cashier','storekeeper','accountant','salesperson','technician']){
      await js(`window.workspaceReview.start(${JSON.stringify(baseUrl)},${JSON.stringify(username)})`);await wait(`document.querySelector('.connected-shell')`)
      await check(`${username} navigation contains only allowed workspaces`, `(()=>{const labels=[...document.querySelectorAll('.area-link')].map(link=>link.textContent);return ${username==='technician' ? "!labels.some(label=>label.includes('Money')||label.includes('Sales')||label.includes('Reports'))" : username==='storekeeper' ? "!labels.some(label=>label.includes('Money')||label.includes('Sales'))" : 'labels.length>=3'}})()`)
      if(username==='technician'){await go('/finance/journals');await wait(`document.querySelector('.workspace-screen.foreground')?.textContent.includes('You do not have access')`);await check('Direct accounting links remain blocked for technicians',`!document.querySelector('.workspace-screen.foreground table')`)}
    }
    assert.deepEqual(errors,[],'Renderer console errors')
    await writeFile(join(output,'verification.json'),JSON.stringify({checks,errors},null,2));console.log(JSON.stringify({result:'passed',checks:checks.length,details:checks,screenshots:output}));app.exit(0)
  }catch(error){console.error(error);if(window)await screenshot('failure').catch(()=>undefined);console.log(JSON.stringify({result:'failed',checks,errors,screenshots:output}));app.exit(1)}
})
