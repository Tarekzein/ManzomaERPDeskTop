import { LayoutDashboard, Users, ReceiptText, Package, ShoppingCart, CalendarCheck, Wallet, BarChart3, Settings, type LucideIcon } from 'lucide-react'

export type AreaKey = 'today' | 'customers' | 'sales' | 'inventory' | 'purchasing' | 'service' | 'money' | 'reports' | 'settings'
export interface AreaView { path: string; ar: string; en: string; permission?: string | string[]; group?: string }
export interface Area { key: AreaKey; ar: string; en: string; hintAr: string; hintEn: string; icon: LucideIcon; views: AreaView[] }
const v = (path: string, ar: string, en: string, permission?: string | string[], group?: string): AreaView => ({ path, ar, en, permission, group })

export const AREAS: Area[] = [
  { key: 'today', ar: 'اليوم', en: 'Today', hintAr: 'مهامك والخطوة التالية', hintEn: 'Your tasks and next steps', icon: LayoutDashboard, views: [v('/dashboard', 'اليوم', 'Today')] },
  { key: 'customers', ar: 'العملاء', en: 'Customers', hintAr: 'العملاء والمتابعة والتواصل', hintEn: 'Customers, follow-ups and contacts', icon: Users, views: [
    v('/parties/customers', 'العملاء', 'Customers', 'customers.view'), v('/crm/leads', 'عملاء محتملون', 'Potential customers', 'crm.view'),
    v('/crm/agenda', 'المهام والمواعيد', 'Tasks & agenda', 'crm.view'), v('/crm/activities', 'سجل التواصل', 'Contact history', 'crm.view'),
  ] },
  { key: 'sales', ar: 'المبيعات', en: 'Sales', hintAr: 'بيع وفواتير ومرتجعات', hintEn: 'Sell, invoice and return', icon: ReceiptText, views: [
    v('/docs/sales_invoice', 'الفواتير', 'Invoices', ['sales.invoices', 'sales.reports']), v('/docs/sales_order', 'أوامر البيع', 'Orders', 'sales.orders'),
    v('/docs/sales_quotation', 'عروض الأسعار', 'Quotations', 'sales.quotations'), v('/docs/sales_return', 'المرتجعات', 'Returns', ['sales.returns', 'sales.reports']),
  ] },
  { key: 'inventory', ar: 'المنتجات والمخزون', en: 'Products & stock', hintAr: 'الأصناف والقطع والكميات', hintEn: 'Items, parts and quantities', icon: Package, views: [
    v('/inventory/products', 'المنتجات وقطع الغيار', 'Products & parts', ['products.manage', 'products.view', 'stock.view']), v('/inventory/stock', 'الكميات بالمخازن', 'Warehouse quantities', 'stock.view'),
    v('/inventory/docs/transfer', 'نقل المخزون', 'Transfers', 'stock.transfer', 'movements'), v('/inventory/docs/adjustment', 'تعديل الكميات', 'Adjustments', 'stock.adjust', 'movements'),
    v('/inventory/docs/count', 'جرد المخزون', 'Stock counts', 'stock.count', 'movements'), v('/inventory/docs/opening', 'رصيد افتتاحي', 'Opening stock', 'stock.adjust', 'movements'),
    v('/inventory/reports/reorder', 'النواقص', 'Low stock', 'stock.view', 'alerts'), v('/inventory/reports/expiry', 'الصلاحية', 'Expiry', 'stock.view', 'alerts'), v('/inventory/reports/slow', 'الأصناف الراكدة', 'Slow movers', 'stock.view', 'alerts'),
  ] },
  { key: 'purchasing', ar: 'المشتريات', en: 'Purchasing', hintAr: 'الموردون وشراء البضاعة', hintEn: 'Suppliers and buying stock', icon: ShoppingCart, views: [
    v('/docs/purchase_invoice', 'فواتير الشراء', 'Invoices', ['purchases.invoices', 'purchases.reports']), v('/parties/suppliers', 'الموردون', 'Suppliers', 'suppliers.view'),
    v('/docs/purchase_order', 'أوامر الشراء', 'Orders', 'purchases.orders'), v('/docs/purchase_receipt', 'استلام البضاعة', 'Goods receipts', 'purchases.receipts'), v('/docs/purchase_return', 'المرتجعات', 'Returns', ['purchases.returns', 'purchases.reports']),
  ] },
  { key: 'service', ar: 'الخدمة والصيانة', en: 'Service', hintAr: 'المتابعة والطلبات والزيارات', hintEn: 'Reminders, requests and visits', icon: CalendarCheck, views: [
    v('/service/due', 'مواعيد الصيانة', 'Maintenance due', 'service.view'), v('/service/followups', 'التواصل مع العملاء', 'Customer follow-up', 'service.view_all'),
    v('/service/requests', 'طلبات الخدمة', 'Requests', 'service.view'), v('/service/visits', 'الزيارات', 'Visits', 'service.view'), v('/service/units', 'أجهزة العملاء', 'Customer filters', 'service.view'),
  ] },
  { key: 'money', ar: 'الأموال', en: 'Money', hintAr: 'التحصيل والمدفوعات والحسابات', hintEn: 'Collections, payments and accounts', icon: Wallet, views: [
    v('/finance/treasury', 'الخزائن والبنوك', 'Cash & banks', ['treasury.view', 'vouchers.manage']), v('/finance/vouchers/receipt', 'تحصيل من العملاء', 'Collections', ['vouchers.manage', 'treasury.view']),
    v('/finance/vouchers/payment', 'سداد للموردين', 'Supplier payments', ['vouchers.manage', 'treasury.view']), v('/finance/vouchers/expense', 'المصروفات', 'Expenses', ['expenses.manage', 'treasury.view']),
    v('/finance/vouchers/transfer', 'نقل أموال', 'Transfers', ['vouchers.manage', 'treasury.view']), v('/finance/cheques', 'الشيكات', 'Cheques', ['cheques.manage', 'treasury.view']),
    v('/finance/journals', 'القيود اليومية', 'Journal entries', ['journals.manage', 'finance.reports'], 'accounting'), v('/finance/accounts', 'دليل الحسابات', 'Chart of accounts', ['accounts.manage', 'finance.reports'], 'accounting'),
  ] },
  { key: 'reports', ar: 'التقارير', en: 'Reports', hintAr: 'نتائج العمل ومراجعة الأرقام', hintEn: 'Business results and analysis', icon: BarChart3, views: [
    v('/reports/overview', 'ملخص الأعمال', 'Business overview', ['sales.reports', 'finance.reports']), v('/reports/sales', 'المبيعات', 'Sales', 'sales.reports'),
    v('/reports/purchases', 'المشتريات', 'Purchasing', 'purchases.reports'), v('/reports/salespeople', 'أداء المندوبين', 'Salespeople', 'sales.reports'), v('/crm/reports', 'متابعة العملاء', 'Customer follow-up', 'crm.view'),
    v('/service/reports', 'أداء الخدمة', 'Service performance', 'service.reports'),
    v('/inventory/reports/reorder', 'نواقص المخزون', 'Low stock', 'stock.view', 'stock'), v('/inventory/reports/expiry', 'الصلاحية', 'Expiry', 'stock.view', 'stock'), v('/inventory/reports/slow', 'الأصناف الراكدة', 'Slow movers', 'stock.view', 'stock'), v('/inventory/reports/reconcile', 'مراجعة قيمة المخزون', 'Stock reconciliation', ['inventory.view_cost', 'finance.reports'], 'stock'),
    ...[['trial-balance', 'ميزان المراجعة', 'Trial balance'], ['income-statement', 'قائمة الدخل', 'Income statement'], ['balance-sheet', 'الميزانية', 'Balance sheet'], ['cash-flow', 'حركة النقدية', 'Cash movement'], ['vat', 'القيمة المضافة', 'VAT'], ['aging-receivable', 'ديون العملاء', 'Customer aging'], ['aging-payable', 'مستحقات الموردين', 'Supplier aging']].map(([path, ar, en]) => v(`/finance/reports/${path}`, ar, en, 'finance.reports', 'finance')),
  ] },
  { key: 'settings', ar: 'الإعدادات', en: 'Settings', hintAr: 'إعداد العمل والفريق والجهاز', hintEn: 'Company, team and device setup', icon: Settings, views: [
    v('/settings/company', 'الشركة', 'Company', 'settings.manage'), v('/settings/users', 'الفريق والصلاحيات', 'Team & access', 'users.manage'),
    v('/service/profiles', 'برامج الصيانة', 'Maintenance programs', 'service.settings'), v('/forms/studio', 'تخصيص النماذج', 'Form customization', 'forms.manage'),
    v('/settings/import', 'استيراد البيانات', 'Import data', ['products.manage', 'customers.manage', 'suppliers.manage', 'service.manage']), v('/settings/backup', 'النسخ الاحتياطي', 'Backups', 'backup.manage'),
    v('/settings/desktop', 'الجهاز واللغة', 'Device & language'), v('/settings/profile', 'ملفي الشخصي', 'My profile'),
  ] },
]

export function allowedView(view: AreaView, allowed: (p: string | string[]) => boolean): boolean { return !view.permission || allowed(view.permission) }
export function normalizePath(path: string): string {
  if (path.split('?')[0] === '/advanced') return path.replace('/advanced', '/dashboard')
  // Sales opportunities were removed; saved tabs open the customer list instead.
  if (path.split('?')[0] === '/crm/pipeline') return '/parties/customers'
  if (path.startsWith('/advanced/overview')) return path.replace('/advanced/overview', '/reports/overview')
  return path
}
export function areaForPath(raw: string): AreaKey {
  const path = normalizePath(raw).split('?')[0]
  if (path.startsWith('/parties/view/') && new URLSearchParams(raw.split('?')[1]).get('role') === 'supplier') return 'purchasing'
  if (path === '/service/profiles' || path.startsWith('/forms/') || path.startsWith('/getting-started') || path.startsWith('/settings/')) return 'settings'
  if (path.startsWith('/reports/') || path.startsWith('/finance/reports/') || path === '/service/reports' || path === '/crm/reports') return 'reports'
  if (path.startsWith('/inventory/')) return 'inventory'
  if (path.startsWith('/docs/purchase_') || path === '/parties/suppliers') return 'purchasing'
  if (path.startsWith('/docs/sales_')) return 'sales'
  if (path.startsWith('/finance/')) return 'money'
  if (path.startsWith('/service/')) return 'service'
  if (path.startsWith('/parties/') || path.startsWith('/crm/')) return 'customers'
  return 'today'
}
export function isRecordPath(path: string): boolean {
  const [base, query] = path.split('?')
  return /\/(new|\d+)$/.test(base) || /\/(card|ledger)\//.test(base) || ['new', 'open', 'visit'].some(key => new URLSearchParams(query).has(key))
}
export function listForPath(path: string): string {
  const base = path.split('?')[0]
  if (/^\/inventory\/card\//.test(base)) return '/inventory/products'
  if (/^\/parties\/view\//.test(base)) return new URLSearchParams(path.split('?')[1]).get('role') === 'supplier' ? '/parties/suppliers' : '/parties/customers'
  if (/^\/finance\/ledger\//.test(base)) return '/finance/accounts'
  return /\/(new|\d+)$/.test(base) ? base.replace(/\/(new|\d+)$/, '') : base
}
