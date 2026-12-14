/** Realistic Arabic sample company, created through the public API only. */
export const PASSWORD = 'Guide-Pass-2026'
export const ROLES = {
  admin: { name: 'أحمد الشريف' }, sales_manager: { name: 'هاني فؤاد' }, salesperson: { name: 'كريم مصطفى' }, cashier: { name: 'سارة إبراهيم' },
  service_coordinator: { name: 'نهى عادل' }, technician: { name: 'محمد علي' }, storekeeper: { name: 'محمود حسن' }, purchaser: { name: 'شريف نبيل' }, accountant: { name: 'منى سمير' },
}
const pad = (n) => String(n).padStart(2, '0')
export const day = (offset = 0) => { const d = new Date(Date.now() + offset * 86400000); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }

export async function seed(baseUrl) {
  const call = (token) => async (method, path, body, headers = {}) => {
    const r = await fetch(`${baseUrl}/api${path}`, { method, headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'Accept-Language': 'ar', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined })
    const text = await r.text()
    if (!r.ok) throw new Error(`${method} ${path} → ${r.status} ${text.slice(0, 600).replace(/\\u([0-9a-f]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))}`)
    return text ? JSON.parse(text) : null
  }
  const login = await call()('POST', '/auth/login', { username: 'admin', password: PASSWORD, device_name: 'guide-seed' })
  const api = call(login.token)
  const get = (p) => api('GET', p), post = async (p, b, h) => { const r = await api('POST', p, b, h); return r?.data ?? r }, put = (p, b) => api('PUT', p, b)
  let lookups = await get('/lookups')
  const id = {}
  const wh = lookups.warehouses[0].id
  const branch = lookups.branches[0].id

  await put('/settings', { values: { 'company.name': 'النيل لفلاتر المياه', 'company.phone': '0222746500', 'company.address': '15 شارع عباس العقاد، مدينة نصر، القاهرة', 'company.tax_number': '527-418-903' } })
  await post('/setup-guide', { action: 'pause' }).catch(() => undefined)

  // ── Users, one per role
  const users = { admin: login.user.id }
  const cash = lookups.cash_accounts[0].id
  for (const [role, info] of Object.entries(ROLES)) {
    if (role === 'admin') { await put('/auth/profile', { name: info.name, email: null, phone: '01000000001' }); continue }
    users[role] = (await post('/users', { name: info.name, username: role, password: PASSWORD, locale: 'ar', branch_id: branch, default_warehouse_id: wh, default_cash_account_id: cash, roles: [role], is_active: true,
      is_salesperson: ['salesperson', 'sales_manager'].includes(role), commission_rate: role === 'salesperson' ? 2 : 0, max_discount_percent: role === 'sales_manager' ? 20 : 10 })).id
  }
  // ── Places and money
  id.wh = wh
  id.van = (await post('/master/warehouses', { code: 'VAN1', name: 'سيارة الفني محمد علي', branch_id: branch, kind: 'van', technician_id: users.technician, is_active: true })).id
  id.wh2 = (await post('/master/warehouses', { code: 'WH2', name: 'مخزن الجيزة', branch_id: branch, kind: 'store', is_active: true })).id
  id.cash = cash
  id.bank = (await post('/cash-accounts', { type: 'bank', code: 'NBE1', name: 'البنك الأهلي المصري - جاري', bank_name: 'البنك الأهلي المصري', account_number: '1003344556677', currency: 'EGP', branch_id: branch, is_active: true })).id
  await post('/master/cost-centers', { code: 'ADM', name: 'الإدارة العامة', is_active: true })
  await post('/master/cost-centers', { code: 'SAL', name: 'المبيعات', is_active: true })
  id.cat = (await post('/master/categories', { code: 'FLT', name: 'أجهزة فلاتر' })).id
  id.cat2 = (await post('/master/categories', { code: 'CRT', name: 'شمعات وقطع غيار' })).id
  await post('/master/brands', { name: 'أكوا بيور' })
  lookups = await get('/lookups')
  const unit = lookups.units[0].id
  const unitBox = lookups.units[2]?.id ?? lookups.units[1].id
  const vat = lookups.tax_rates.find((r) => r.type === 'vat' && r.is_default)?.id ?? lookups.tax_rates[0].id

  // ── Items
  const product = async (key, data, qty = 0, cost = 0) => {
    id[key] = (await post('/products', { type: 'stock', base_unit_id: unit, tax_rate_id: vat, is_active: true, reorder_level: 0, reorder_qty: 0, units: [{ unit_id: unit, factor: 1, barcode: data.barcode ?? null, is_default_sale: true, is_default_purchase: true, prices: {} }, ...(data.box ? [{ unit_id: unitBox, factor: 12, barcode: null, sale_price: null, purchase_price: null, is_default_sale: false, is_default_purchase: false, prices: {} }] : [])], ...data, barcode: undefined, box: undefined,
      ...(qty ? { initial_stock: { warehouse_id: wh, quantity: qty, unit_cost: cost, date: day(-40), ...(data.track_serials ? { serial_numbers: Array.from({ length: qty }, (_, i) => `RO7-${1001 + i}`) } : {}), ...(data.track_batches ? { batch_no: 'B-2611', expiry_date: day(45) } : {}) } } : {}) })).id
  }
  await product('sed', { code: 'P-SED', name: 'شمعة قطن 5 ميكرون', category_id: id.cat2, sale_price: 60, purchase_price: 28, min_sale_price: 45, reorder_level: 40, reorder_qty: 100, barcode: '6221000001', box: true }, 180, 28)
  await product('carbon', { code: 'P-CRB', name: 'شمعة كربون', category_id: id.cat2, sale_price: 85, purchase_price: 42, reorder_level: 30, reorder_qty: 80, barcode: '6221000002' }, 120, 42)
  await product('mem', { code: 'P-MEM', name: 'ممبرين 75 جالون', category_id: id.cat2, sale_price: 420, purchase_price: 260, reorder_level: 20, reorder_qty: 20, barcode: '6221000003' }, 8, 260)
  await product('screw', { code: 'P-SCR', name: 'طقم مسامير تثبيت', category_id: id.cat2, sale_price: 15, purchase_price: 6, reorder_level: 20, reorder_qty: 100 }, 200, 6)
  await product('salt', { code: 'P-SLT', name: 'محلول تعقيم الخزان', category_id: id.cat2, sale_price: 95, purchase_price: 55, track_batches: true }, 60, 55)
  await product('ro5', { code: 'P-RO5', name: 'فلتر 5 مراحل منزلي', category_id: id.cat, sale_price: 3200, purchase_price: 2100, barcode: '6221000010', uses_spare_parts: true, spare_parts: [{ product_id: id.screw, quantity_per_unit: 2 }], reorder_level: 5, reorder_qty: 10 }, 25, 2100)
  await product('ro7', { code: 'P-RO7', name: 'فلتر 7 مراحل ديجيتال', category_id: id.cat, sale_price: 5400, purchase_price: 3700, barcode: '6221000011', track_serials: true, reorder_level: 10, reorder_qty: 5 }, 10, 3700)
  await product('cooler', { code: 'P-CLR', name: 'مبرد مياه مكتبي', category_id: id.cat, sale_price: 4600, purchase_price: 3300 }, 6, 3300)
  await product('srvVisit', { code: 'S-VIS', name: 'زيارة صيانة', type: 'service', sale_price: 150, purchase_price: 0 })
  await product('srvInst', { code: 'S-INS', name: 'خدمة تركيب فلتر', type: 'service', sale_price: 250, purchase_price: 0 })

  // ── Parties
  const party = async (key, data) => { id[key] = (await post('/parties', { kind: 'individual', is_active: true, ...data })).id }
  await party('walk', { is_customer: true, name: 'عميل نقدي', code: 'C-CASH' })
  await party('ahmed', { is_customer: true, name: 'أحمد سمير عبد الله', mobile: '01001234561', city: 'القاهرة', address: 'شارع مكرم عبيد، مدينة نصر', notes: 'يفضّل المواعيد بعد العصر' })
  await party('mona', { is_customer: true, name: 'منى خالد حسن', mobile: '01112345672', city: 'الجيزة', address: 'شارع فيصل، الجيزة' })
  await party('omar', { is_customer: true, name: 'عمر محمود السيد', mobile: '01223456783', city: 'القاهرة', address: 'المعادي، شارع 9' })
  await party('sara', { is_customer: true, name: 'سارة عادل', mobile: '01098765434', city: 'القاهرة', address: 'التجمع الخامس' })
  await party('nour', { is_customer: true, kind: 'company', name: 'شركة النور للمقاولات', phone: '0224015566', mobile: '01001112225', city: 'القاهرة', address: 'شارع التسعين، القاهرة الجديدة', payment_terms_days: 30, credit_limit: 60000, salesperson_id: users.salesperson, tax_number: '310-200-115' })
  await party('hotel', { is_customer: true, kind: 'company', name: 'فندق النيل الذهبي', phone: '0233456789', city: 'القاهرة', payment_terms_days: 15, credit_limit: 10000, salesperson_id: users.salesperson })
  await party('aqua', { is_supplier: true, kind: 'company', name: 'شركة أكوا للاستيراد', phone: '0225789000', city: 'القاهرة', payment_terms_days: 30, tax_number: '100-447-882' })
  await party('delta', { is_supplier: true, kind: 'company', name: 'الدلتا لقطع الغيار', phone: '0402334455', city: 'طنطا', payment_terms_days: 14 })

  // ── Opening money
  const accounts = (await get('/accounts')).data
  const flat = []; const walk = (rows) => rows.forEach((a) => { flat.push(a); if (a.children) walk(a.children) }); walk(accounts)
  id.accounts = flat
  const cashList = (await get('/cash-accounts')).data
  const gl = (cid) => cashList.find((c) => c.id === cid).account_id
  id.cashGl = gl(cash)
  await post('/fiscal/opening-balances', { date: day(-40), lines: [{ account_id: gl(cash), debit: 60000, credit: 0 }, { account_id: gl(id.bank), debit: 250000, credit: 0 }, { account_id: flat.find((a) => a.system_key === 'capital')?.id ?? flat.find((a) => a.type === 'equity' && !a.children?.length).id, debit: 0, credit: 310000 }] })

  // ── Purchasing: order → receipt → invoice; direct invoice; return; drafts
  const line = (p, q, price, extra = {}) => ({ product_id: id[p], quantity: q, unit_price: price, ...extra })
  const doc = (type, body) => post(`/documents/${type}`, { date: day(-20), warehouse_id: wh, ...body })
  const act = (type, d, action, body = {}) => post(`/documents/${type}/${d}/${action}`, body)
  const po = await doc('purchase_order', { party_id: id.aqua, date: day(-30), lines: [line('sed', 100, 28), line('carbon', 60, 42), line('mem', 10, 262)] })
  await act('purchase_order', po.id, 'confirm'); id.po = po.id
  const gr = await post(`/documents/purchase_order/${po.id}/convert`, { target: 'purchase_receipt' }); await act('purchase_receipt', gr.id, 'post'); id.gr = gr.id
  const pi = await post(`/documents/purchase_receipt/${gr.id}/convert`, { target: 'purchase_invoice' }); await put(`/documents/purchase_invoice/${pi.id}`, { date: day(-28), due_date: day(2), party_id: id.aqua, warehouse_id: wh, reference: 'AQ-8823', lines: pi.lines.map((l) => ({ ...l })) }).catch(() => undefined); await act('purchase_invoice', pi.id, 'post'); id.pi = pi.id
  const pi2 = await doc('purchase_invoice', { party_id: id.delta, date: day(-15), reference: 'DL-441', lines: [line('screw', 100, 6), line('cooler', 4, 3250)] }); await act('purchase_invoice', pi2.id, 'post', { payment: { amount: 5000, cash_account_id: id.bank, method: 'bank_transfer' } }); id.pi2 = pi2.id
  const pr = await post(`/documents/purchase_invoice/${pi2.id}/convert`, { target: 'purchase_return' }); id.pr = pr.id
  const po2 = await doc('purchase_order', { party_id: id.aqua, date: day(-3), lines: [line('mem', 20, 262)] }); await act('purchase_order', po2.id, 'confirm'); id.po2 = po2.id
  id.poDraft = (await doc('purchase_order', { party_id: id.delta, date: day(-1), lines: [line('screw', 200, 6)] })).id
  id.piDraft = (await doc('purchase_invoice', { party_id: id.aqua, date: day(0), reference: 'AQ-9001', lines: [line('sed', 50, 28)] })).id

  // ── Sales
  const sell = async (party, offset, lines, opts = {}, { terms = 0, ...extra } = {}) => { const d = await doc('sales_invoice', { party_id: id[party], date: day(offset), due_date: day(offset + terms), salesperson_id: users.salesperson, lines, ...extra }); await act('sales_invoice', d.id, 'post', { override_credit: true, ...opts }); return d.id }
  const paid = (amount, method = 'cash', acc = cash) => ({ payment: { amount, cash_account_id: acc, method } })
  id.inv1 = await sell('ahmed', -25, [line('ro7', 1, 5400, { serial_numbers: ['RO7-1001'] })], paid(6156))
  id.inv2 = await sell('mona', -18, [line('ro5', 1, 3200), line('srvInst', 1, 250)], paid(2000))
  id.inv3 = await sell('nour', -38, [line('ro5', 4, 3100), line('cooler', 2, 4500)], {}, { terms: 30 })
  id.inv4 = await sell('walk', -6, [line('sed', 6, 60), line('carbon', 3, 85)], paid(701.1))
  id.inv5 = await sell('omar', -4, [line('ro7', 1, 5400, { serial_numbers: ['RO7-1002'] })], paid(6156))
  id.inv6 = await sell('sara', -1, [line('ro5', 1, 3200)], paid(3648))
  id.inv7 = await sell('hotel', 0, [line('cooler', 1, 4600), line('sed', 10, 58)], {}, { terms: 15 })
  id.invCredit = (await doc('sales_invoice', { party_id: id.hotel, date: day(0), due_date: day(15), salesperson_id: users.salesperson, lines: [line('cooler', 2, 4600), line('ro5', 1, 3200)] })).id
  id.invDraft = (await doc('sales_invoice', { party_id: id.sara, date: day(0), salesperson_id: users.salesperson, lines: [line('sed', 2, 60), line('carbon', 1, 85)] })).id
  const ret = await post(`/documents/sales_invoice/${id.inv4}/convert`, { target: 'sales_return' }); id.retDraft = ret.id
  const ret2 = await post(`/documents/sales_invoice/${id.inv3}/convert`, { target: 'sales_return', lines: undefined }); await api('PUT', `/documents/sales_return/${ret2.id}`, { date: day(-10), party_id: id.nour, warehouse_id: wh, lines: ret2.lines.slice(1).map((l) => ({ product_id: l.product_id, product_unit_id: l.product_unit_id, quantity: 1, unit_price: l.unit_price, source_line_id: l.source_line_id, tax_rate_id: l.tax_rate_id })) }); await act('sales_return', ret2.id, 'post'); id.ret = ret2.id
  const invVoid = await sell('walk', -2, [line('sed', 1, 60)], paid(68.4)); await act('sales_invoice', invVoid, 'void', { reason: 'فاتورة مكررة' }).catch(() => undefined); id.invVoid = invVoid
  const qt = await doc('sales_quotation', { party_id: id.hotel, date: day(0), valid_until: day(20), salesperson_id: users.salesperson, warehouse_id: undefined, lines: [line('ro5', 6, 3100), line('srvInst', 6, 200)] }); await act('sales_quotation', qt.id, 'send'); id.qt = qt.id
  id.qtDraft = (await doc('sales_quotation', { party_id: id.nour, date: day(0), valid_until: day(14), salesperson_id: users.salesperson, warehouse_id: undefined, lines: [line('cooler', 3, 4500)] })).id
  const so = await doc('sales_order', { party_id: id.nour, date: day(-5), salesperson_id: users.salesperson, lines: [line('ro5', 3, 3100), line('sed', 24, 55)] }); await act('sales_order', so.id, 'confirm'); id.so = so.id
  id.soDraft = (await doc('sales_order', { party_id: id.hotel, date: day(-1), salesperson_id: users.salesperson, lines: [line('cooler', 1, 4600)] })).id

  // ── Stock documents
  const sdoc = (type, body) => post(`/stock-documents/${type}`, { date: day(-3), warehouse_id: wh, ...body })
  const tr = await sdoc('transfer', { date: day(-7), to_warehouse_id: id.van, lines: [line('sed', 20), line('carbon', 12), line('mem', 2)].map(({ unit_price, ...l }) => l) })
  const sent = await post(`/stock-documents/transfer/${tr.id}/post`, {}); await post(`/stock-documents/transfer/${tr.id}/receive`, { date: day(-7), lines: sent.lines.map((l) => ({ id: l.id, received_quantity: Number(l.quantity) })) }); id.tr = tr.id
  const tr2 = await sdoc('transfer', { date: day(-1), to_warehouse_id: id.wh2, lines: [{ product_id: id.ro5, quantity: 2 }, { product_id: id.sed, quantity: 15 }] }); await post(`/stock-documents/transfer/${tr2.id}/post`, {}); id.trTransit = tr2.id
  id.trDraft = (await sdoc('transfer', { date: day(0), to_warehouse_id: id.van, lines: [{ product_id: id.carbon, quantity: 5 }] })).id
  const adj = await sdoc('adjustment', { date: day(-9), reason: 'damage', notes: 'شمعات تالفة أثناء النقل', lines: [{ product_id: id.sed, quantity: 3, direction: 'out' }] }); await post(`/stock-documents/adjustment/${adj.id}/post`, {}); id.adj = adj.id
  id.adjDraft = (await sdoc('adjustment', { date: day(0), reason: 'damage', notes: 'كسر أثناء التخزين', lines: [{ product_id: id.carbon, quantity: 2, direction: 'out' }] })).id
  const cnt = await sdoc('count', { date: day(0), warehouse_id: id.van, lines: [] }).catch(() => null)
  if (cnt) { await post(`/stock-documents/count/${cnt.id}/start`, {}); id.cnt = cnt.id }
  const cnt2 = await sdoc('count', { date: day(0), warehouse_id: id.wh2, lines: [] }).catch(() => null); if (cnt2) id.cntDraft = cnt2.id

  // ── Service
  const stages = [
    { stage_key: 'stage_1', label_ar: 'المرحلة الأولى - قطن', label_en: 'Stage 1', replacement_product_id: id.sed, interval_count: 3, interval_unit: 'months' },
    { stage_key: 'stage_2', label_ar: 'المرحلة الثانية - كربون', label_en: 'Stage 2', replacement_product_id: id.carbon, interval_count: 6, interval_unit: 'months' },
    { stage_key: 'membrane', label_ar: 'الممبرين', label_en: 'Membrane', replacement_product_id: id.mem, interval_count: 24, interval_unit: 'months' }]
  const prof = {}
  prof.ro5 = (await post('/maintenance/profiles', { product_id: id.ro5, name: 'برنامج فلتر 5 مراحل', stages })).id
  prof.ro7 = (await post('/maintenance/profiles', { product_id: id.ro7, name: 'برنامج فلتر 7 مراحل', stages })).id
  const addr = async (p, label, street) => (await post(`/parties/${id[p]}/addresses`, { label, governorate: 'القاهرة', city: 'القاهرة', street, building: '12', floor: '3', apartment: '7', is_default: true })).id
  const a1 = await addr('ahmed', 'المنزل', 'شارع مكرم عبيد'), a2 = await addr('mona', 'المنزل', 'شارع فيصل'), a3 = await addr('omar', 'الشقة', 'شارع 9 المعادي')
  const custUnit = (p, code, pr, profile, address, purchased) => post('/customer-units', { party_id: id[p], product_id: id[pr], profile_id: profile, unit_code: code, address_id: address, purchased_on: purchased })
  const u1 = await custUnit('ahmed', 'WF-10001', 'ro5', prof.ro5, a1, day(-200)); await post(`/customer-units/${u1.id}/install`, { installed_on: day(-100) }); id.u1 = u1.id
  const u2 = await custUnit('mona', 'WF-10002', 'ro5', prof.ro5, a2, day(-120)); await post(`/customer-units/${u2.id}/install`, { installed_on: day(-88) }); id.u2 = u2.id
  const u3 = await custUnit('omar', 'WF-10003', 'ro5', prof.ro5, a3, day(-4)); id.u3 = u3.id
  const u4 = await custUnit('sara', 'WF-10004', 'ro5', prof.ro5, null, day(-400)); await post(`/customer-units/${u4.id}/install`, { installed_on: day(-185) }); id.u4 = u4.id
  const req = (p, u, type, description, priority = 'normal') => post('/service-requests', { party_id: id[p], unit_id: u, type, priority, description })
  const r1 = await req('ahmed', u1.id, 'maintenance', 'تغيير شمعات المرحلة الأولى'), r2 = await req('mona', u2.id, 'repair', 'تسريب مياه أسفل الفلتر', 'high'), r3 = await req('omar', u3.id, 'installation', 'تركيب فلتر جديد'), r4 = await req('sara', u4.id, 'maintenance', 'تغيير جميع الشمعات')
  await req('nour', null, 'complaint', 'ضعف تدفق المياه في الدور الثالث', 'high')
  id.r1 = r1.id; id.r2 = r2.id
  const visit = (r, d, h, extra = {}) => post('/service-visits', { request_id: r.id, technician_id: users.technician, warehouse_id: id.van, schedule: true, scheduled_start: `${day(d)}T${pad(h)}:00:00Z`, scheduled_end: `${day(d)}T${pad(h)}:45:00Z`, ...extra })
  const v1 = await visit(r1, 0, 8, { parts: [{ product_id: id.sed, quantity: 1, unit_price: 60, billing: 'billable' }], report: 'تم فحص الجهاز قبل التغيير' }); id.v1 = v1.id
  const v2 = await visit(r2, 0, 11); await post(`/service-visits/${v2.id}/transition`, { status: 'in_progress' }); id.v2 = v2.id
  const v3 = await visit(r3, 1, 9); id.v3 = v3.id
  const sched = (await get(`/customer-units/${u4.id}`)).data.schedules
  const v4 = await visit(r4, -1, 10, { parts: [{ product_id: id.sed, quantity: 1, unit_price: 60, billing: 'billable' }, { product_id: id.carbon, quantity: 1, unit_price: 85, billing: 'billable' }], stage_actions: sched.slice(0, 2).map((s) => ({ schedule_id: s.id, action: 'replace', replaced_on: day(-1) })), report: 'تم تغيير شمعتي القطن والكربون واختبار جودة المياه.' })
  await api('POST', `/service-visits/${v4.id}/complete`, { completed_on: day(-1) }, { 'Idempotency-Key': 'guide-complete-0001' }); id.v4 = v4.id
  await post('/maintenance/templates', { key: 'due_reminder', locale: 'ar', body: 'مرحباً {{customer}}، حان موعد تغيير {{stage}} لجهازكم {{unit}} بتاريخ {{due_date}}. {{company}}' })

  // ── Money
  const voucher = async (body, postIt = true) => post('/vouchers', { date: day(-5), cash_account_id: cash, method: 'cash', ...body, post: postIt })
  id.rv = (await voucher({ type: 'receipt', party_id: id.nour, amount: 8000, description: 'دفعة من الحساب', auto_allocate: true })).id
  id.rvDraft = (await voucher({ type: 'receipt', date: day(0), party_id: id.mona, amount: 500, description: 'دفعة من المتبقي' }, false)).id
  id.pv = (await voucher({ type: 'payment', party_id: id.delta, amount: 3000, description: 'سداد جزء من الفاتورة', auto_allocate: true })).id
  const leafExp = flat.filter((a) => a.type === 'expense' && (a.allow_manual ?? true) && !a.is_group && !(a.children?.length))
  const exp = (re) => (leafExp.find((a) => re.test(a.name)) ?? leafExp[0]).id
  id.ev = (await voucher({ type: 'payment', date: day(-6), account_id: exp(/إيجار/), amount: 6000, description: 'إيجار المخزن' })).id
  await voucher({ type: 'payment', date: day(-3), account_id: exp(/كهرباء|مياه/), amount: 1140, tax_rate_id: vat, description: 'فاتورة الكهرباء' })
  await voucher({ type: 'payment', date: day(-2), account_id: exp(/نقل|انتقال/), amount: 350, description: 'وقود سيارة الصيانة' })
  id.tv = (await voucher({ type: 'transfer', date: day(-4), to_cash_account_id: id.bank, amount: 15000, method: 'bank_transfer', description: 'إيداع نقدية بالبنك' })).id
  id.chq = (await voucher({ type: 'receipt', date: day(-3), party_id: id.nour, amount: 5000, method: 'cheque', cash_account_id: null, auto_allocate: true, cheque: { number: '334901', bank_name: 'بنك مصر', due_date: day(4) } })).cheque_id
  id.chqOut = (await voucher({ type: 'payment', date: day(-2), party_id: id.aqua, amount: 4000, method: 'cheque', cash_account_id: id.bank, auto_allocate: true, cheque: { number: '700125', bank_name: 'البنك الأهلي المصري', due_date: day(6), cash_account_id: id.bank } })).cheque_id
  // Lists open on the current month, so today needs movements of every kind too.
  await voucher({ type: 'receipt', date: day(0), party_id: id.hotel, amount: 1500, description: 'دفعة نقدية', auto_allocate: true })
  await voucher({ type: 'payment', date: day(0), party_id: id.aqua, amount: 2000, description: 'دفعة للمورد', auto_allocate: true })
  await voucher({ type: 'payment', date: day(0), account_id: exp(/نقل|انتقال/), amount: 220, description: 'نقل بضاعة للعميل' })
  await voucher({ type: 'payment', date: day(0), account_id: exp(/كهرباء|مياه/), amount: 480, description: 'فاتورة مياه' })
  await voucher({ type: 'transfer', date: day(0), to_cash_account_id: id.bank, amount: 3000, method: 'bank_transfer', description: 'إيداع نقدية' })
  await post('/backups', {}).catch(() => undefined)
  const manual = flat.filter((a) => !a.is_group && !(a.children?.length) && a.allow_manual !== false)
  const e1 = exp(/إيجار/), e2 = manual.find((a) => a.type === 'liability' && !a.system_key)?.id ?? manual.find((a) => a.type === 'equity')?.id
  id.je = (await post('/journals', { date: day(-2), description: 'تسوية إيجار مستحق', lines: [{ account_id: e1, debit: 500, credit: 0 }, { account_id: e2, debit: 0, credit: 500 }], post: true })).id
  id.jeDraft = (await post('/journals', { date: day(0), description: 'قيد تسوية تحت المراجعة', lines: [{ account_id: e1, debit: 250, credit: 0 }, { account_id: e2, debit: 0, credit: 250 }] })).id

  // ── CRM
  const src = lookups.crm_sources
  const lead = (data) => post('/crm/leads', { status: 'new', ...data })
  const l1 = await lead({ name: 'محمد عبد الرحمن', company_name: 'هايبر ماركت الريان', mobile: '01001112233', source_id: src[0]?.id, status: 'qualified', expected_value: 45000, city: 'القاهرة', owner_id: users.salesperson }); id.lead = l1.id
  await lead({ name: 'ياسمين فاروق', company_name: 'مطاعم بيت الكرم', mobile: '01224445566', source_id: src[1]?.id, status: 'contacted', expected_value: 18000, city: 'الجيزة', owner_id: users.salesperson })
  await lead({ name: 'عمرو شوقي', mobile: '01117778899', source_id: src[2]?.id, expected_value: 5400, city: 'القاهرة', owner_id: users.sales_manager })
  await post('/crm/activities', { type: 'call', subject: 'مكالمة تعريفية بالمنتجات', outcome: 'interested', lead_id: l1.id, occurred_at: `${day(-2)}T11:00:00Z` })
  await post('/crm/activities', { type: 'visit', subject: 'زيارة الفرع وعرض العينات', outcome: 'positive', lead_id: l1.id, occurred_at: `${day(-1)}T12:00:00Z` })
  await post('/crm/activities', { type: 'call', subject: 'الاتصال لتأكيد موعد الصيانة', outcome: 'contacted', party_id: id.ahmed, occurred_at: `${day(0)}T07:00:00Z` })
  for (const who of ['salesperson', 'sales_manager', 'service_coordinator', 'admin']) {
    await post('/crm/tasks', { title: 'الاتصال بمدير المشتريات لتأكيد العرض', lead_id: l1.id, due_at: `${day(0)}T14:00:00Z`, priority: 'high', assigned_to: users[who] })
    await post('/crm/tasks', { title: 'متابعة تحصيل المتبقي', party_id: id.nour, due_at: `${day(-1)}T10:00:00Z`, priority: 'high', assigned_to: users[who] })
    await post('/crm/tasks', { title: 'زيارة العميل لعرض الفلاتر الجديدة', lead_id: l1.id, due_at: `${day(3)}T10:00:00Z`, priority: 'normal', assigned_to: users[who] })
  }
  id.users = users
  return id
}
