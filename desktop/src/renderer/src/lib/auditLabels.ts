import { tr } from '@/store/prefs'
import { DOC_TYPES, docLabel, sourceLabel } from './docTypes'
import { STEP_LABELS, type GuideStepKey } from '@/features/onboarding/guide'

/** Every backend audit term shown in the audit log, in Arabic and English. */
const ACTIONS: Record<string, [string, string]> = {
  created: ['إنشاء', 'Created'], updated: ['تعديل', 'Updated'], deleted: ['حذف', 'Deleted'], posted: ['ترحيل', 'Posted'], voided: ['إلغاء', 'Voided'],
  login: ['دخول', 'Signed in'], logout: ['خروج', 'Signed out'], login_failed: ['محاولة دخول فاشلة', 'Failed sign-in'], settings: ['إعدادات', 'Settings'],
  override: ['تجاوز صلاحية', 'Override'], received: ['استلام', 'Received'], count_started: ['بدء جرد', 'Count started'], closed: ['إقفال', 'Closed'],
  reversed: ['عكس قيد', 'Reversed'], converted: ['تحويل', 'Converted'], custom_fields: ['حقول إضافية', 'Custom fields'], form_published: ['نشر نموذج', 'Form published'],
  lock_date: ['تاريخ الإقفال', 'Lock date'], followup_assigned: ['تعيين متابعة', 'Follow-up assigned'], visit_completed: ['إتمام زيارة', 'Visit completed'],
  visit_corrected: ['تصحيح زيارة', 'Visit corrected'], company_converted: ['نقل الشركة أونلاين', 'Company moved online'],
  setup_guide_start: ['بدء دليل الإعداد', 'Setup guide started'], setup_guide_pause: ['إيقاف دليل الإعداد مؤقتاً', 'Setup guide paused'],
  setup_guide_review: ['مراجعة خطوة إعداد', 'Setup step reviewed'], setup_guide_complete: ['إكمال دليل الإعداد', 'Setup guide completed'],
}

/** Audited models (PHP class names) and the tables used as custom-field entity types. */
const RECORDS: Record<string, [string, string]> = {
  User: ['مستخدم', 'User'], Branch: ['فرع', 'Branch'], Warehouse: ['مخزن', 'Warehouse'], Category: ['مجموعة أصناف', 'Category'], Product: ['صنف', 'Product'],
  PriceList: ['قائمة أسعار', 'Price list'], StockDocument: ['مستند مخزون', 'Stock document'], CashAccount: ['خزينة / بنك', 'Cash box / bank'], CostCenter: ['مركز تكلفة', 'Cost centre'],
  JournalEntry: ['قيد يومية', 'Journal entry'], Cheque: ['شيك', 'Cheque'], Account: ['حساب', 'Account'], TaxRate: ['ضريبة', 'Tax rate'], FiscalYear: ['سنة مالية', 'Fiscal year'],
  Voucher: ['سند', 'Voucher'], Party: ['عميل / مورد', 'Customer / supplier'], TradeDocument: ['مستند بيع / شراء', 'Sales / purchase document'], Lead: ['عميل محتمل', 'Lead'],
  Opportunity: ['صفقة (سابقة)', 'Deal (legacy)'], CustomField: ['حقل إضافي', 'Custom field'], Attachment: ['مرفق', 'Attachment'], FormDefinition: ['نموذج', 'Form'],
  MaintenanceFollowup: ['متابعة صيانة', 'Maintenance follow-up'], ServiceRequest: ['طلب خدمة', 'Service request'], FollowupContact: ['تواصل متابعة', 'Follow-up contact'],
  UnitStageSchedule: ['موعد مرحلة', 'Stage schedule'], ServiceVisit: ['زيارة', 'Visit'], MaintenanceEvent: ['حدث صيانة', 'Maintenance event'], CustomerUnit: ['جهاز عميل', 'Customer filter'],
  ServiceVisitStageAction: ['إجراء مرحلة', 'Stage action'], MessageTemplate: ['قالب رسالة', 'Message template'], ServiceVisitPart: ['قطعة زيارة', 'Visit part'],
  MaintenanceProfile: ['برنامج صيانة', 'Maintenance program'], MaintenanceProfileStage: ['مرحلة صيانة', 'Maintenance stage'], PartyAddress: ['عنوان عميل', 'Customer address'],
}
const TABLES: Record<string, string> = {
  users: 'User', branches: 'Branch', warehouses: 'Warehouse', categories: 'Category', products: 'Product', price_lists: 'PriceList', stock_documents: 'StockDocument',
  cash_accounts: 'CashAccount', cost_centers: 'CostCenter', journal_entries: 'JournalEntry', cheques: 'Cheque', accounts: 'Account', tax_rates: 'TaxRate', fiscal_years: 'FiscalYear',
  vouchers: 'Voucher', parties: 'Party', trade_documents: 'TradeDocument', crm_leads: 'Lead', crm_opportunities: 'Opportunity', service_requests: 'ServiceRequest',
  service_visits: 'ServiceVisit', customer_units: 'CustomerUnit', maintenance_profiles: 'MaintenanceProfile', party_addresses: 'PartyAddress', message_templates: 'MessageTemplate',
}
const FORMS: Record<string, [string, string]> = {
  'company-settings': ['بيانات الشركة', 'Company details'], 'fiscal-years': ['السنوات المالية', 'Fiscal years'], customers: ['العملاء', 'Customers'], suppliers: ['الموردون', 'Suppliers'],
  products: ['الأصناف', 'Products'], leads: ['العملاء المحتملون', 'Leads'], opportunities: ['الصفقات', 'Deals'], activities: ['الأنشطة', 'Activities'], tasks: ['المهام', 'Tasks'],
  accounts: ['الحسابات', 'Accounts'], journals: ['القيود', 'Journal entries'], 'cash-accounts': ['الخزائن والبنوك', 'Cash & banks'], users: ['المستخدمون', 'Users'], roles: ['الأدوار', 'Roles'],
  'party-addresses': ['عناوين العملاء', 'Customer addresses'], 'message-templates': ['قوالب الرسائل', 'Message templates'], 'customer-units': ['أجهزة العملاء', 'Customer filters'],
  'maintenance-profiles': ['برامج الصيانة', 'Maintenance programs'], 'service-requests': ['طلبات الخدمة', 'Service requests'], 'service-visits': ['الزيارات', 'Visits'],
}
const SETTING_GROUPS: Record<string, [string, string]> = {
  company: ['بيانات الشركة', 'Company details'], sales: ['المبيعات', 'Sales'], inventory: ['المخزون', 'Inventory'], maintenance: ['الصيانة', 'Maintenance'],
  accounting: ['المحاسبة', 'Accounting'], tax: ['الضرائب', 'Tax'], security: ['الأمان', 'Security'], numbering: ['ترقيم المستندات', 'Numbering'], print: ['الطباعة', 'Printing'], system: ['النظام', 'System'],
}

const pick = (pair: [string, string] | undefined, fallback: string) => (pair ? tr(pair[0], pair[1]) : fallback)

export function auditActionLabel(action: string): string { return pick(ACTIONS[action], action) }

export function auditRecordLabel(type: string | null | undefined, id?: number | string | null): string {
  if (!type) return ''
  const model = type.split('\\').pop() ?? type
  return `${pick(RECORDS[model] ?? RECORDS[TABLES[model] ?? ''], model)}${id ? ` #${id}` : ''}`
}

function formLabel(key: string): string {
  if (FORMS[key]) return pick(FORMS[key], key)
  if (key in DOC_TYPES) return docLabel(key)
  return sourceLabel(key.replace(/-/g, '_'))
}

/** Audit details are stored as neutral keys for some actions; show them in the reader's language. */
export function auditDescription(action: string, description: string | null | undefined): string {
  const text = description ?? ''
  if (!text) return ''
  switch (action) {
    case 'login': case 'logout':
      return text === 'browser' ? tr('من المتصفح', 'From a browser') : text.startsWith('desktop') ? tr('من تطبيق سطح المكتب', 'From the desktop app') : text
    case 'settings':
      return [...new Set(text.split(',').map((key) => key.trim().split('.')[0]).filter(Boolean))].map((group) => pick(SETTING_GROUPS[group], group)).join('، ')
    case 'lock_date':
      return text === 'cleared' ? tr('أُلغي تاريخ الإقفال', 'Lock date removed') : text
    case 'custom_fields': {
      const [entity, id] = text.split('#')
      return auditRecordLabel(TABLES[entity] ?? entity, id)
    }
    case 'form_published': {
      const match = /^(.+) v(\d+)$/.exec(text)
      return match ? `${formLabel(match[1])} — ${tr('الإصدار', 'version')} ${match[2]}` : formLabel(text)
    }
    case 'converted': {
      const match = /^(.*) → ([a-z_]+)$/.exec(text)
      return match ? `${match[1]} → ${docLabel(match[2])}` : text
    }
    default:
      if (action.startsWith('setup_guide_')) return pick(STEP_LABELS[text as GuideStepKey], text)
      return text
  }
}
