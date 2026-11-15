import { useEffect, useState } from 'react'
import { ArrowLeft, Building2, Globe2, Languages, RotateCcw } from 'lucide-react'
import { browserCompanySlug } from '@/lib/platform'
import { useSession } from '@/store/session'
import { usePrefs, useT } from '@/store/prefs'
import { Button, Field, Input, Spinner } from '@/components/ui'

/** Accepts a company code ("company_ab12…") or a full company website link. */
export function parseCompanyEntry(raw: string): string | null {
  const value = raw.trim()
  if (!value) return null
  try {
    if (/^https?:\/\//i.test(value)) return browserCompanySlug(new URL(value).pathname)
  } catch { return null }
  if (value.startsWith('/app/')) return browserCompanySlug(value)
  const code = value.toLowerCase()
  return /^[a-z0-9_]{2,40}$/.test(code) ? code : null
}

function LanguageToggle() {
  const locale = usePrefs((s) => s.locale)
  return <Button size="sm" variant="ghost" icon={Languages} lang={locale === 'ar' ? 'en' : 'ar'} onClick={() => void usePrefs.getState().update({ locale: locale === 'ar' ? 'en' : 'ar' })}>{locale === 'ar' ? 'English' : 'العربية'}</Button>
}

/** /app — open a company by its code or link. There is no public list of companies. */
export function CompanyCodeEntry() {
  const t = useT()
  const [value, setValue] = useState('')
  const [error, setError] = useState<string | null>(null)
  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    const slug = parseCompanyEntry(value)
    if (!slug) return setError(t('أدخل رمز الشركة أو رابط موقعها كما أرسله مدير الشركة.', 'Enter the company code or website link your administrator sent you.'))
    location.assign(`/app/${slug}`)
  }
  return (
    <main className="auth-page grid h-full place-items-center overflow-auto p-4 sm:p-6">
      <form className="sheet auth-card w-full max-w-[460px] p-6 sm:p-8" onSubmit={submit} noValidate>
        <div className="mb-5 flex items-start justify-between gap-3">
          <span className="auth-icon"><Globe2 size={24} /></span>
          <LanguageToggle />
        </div>
        <h1 className="m-0 text-[21px] font-bold">{t('افتح شركتك', 'Open your company')}</h1>
        <p className="muted mb-5 mt-1 text-[13px]">{t('استخدم رابط الشركة أو رمزها. يمكنك حفظ رابط الشركة في المفضلة للدخول مباشرة.', 'Use your company link or code. Bookmark the company link to sign in directly next time.')}</p>
        <Field label={t('رمز الشركة أو رابطها', 'Company code or link')} error={error}>
          <Input autoFocus dir="ltr" value={value} onChange={(e) => { setValue(e.target.value); setError(null) }} placeholder="https://erp.example.com/app/company_…" autoComplete="off" spellCheck={false} />
        </Field>
        <Button type="submit" variant="primary" icon={Building2} className="mt-4 h-11 w-full">{t('متابعة', 'Continue')}</Button>
      </form>
    </main>
  )
}

/** /app/{slug} — branded company login, or an explanation when the link cannot be opened. */
export function BrowserCompanyGate({ slug }: { slug: string }) {
  const t = useT()
  const { phase, error, errorCode, openBrowser } = useSession()
  useEffect(() => { void openBrowser(slug) }, [slug])
  if (phase === 'unavailable') {
    const messages: Record<string, [string, string]> = {
      company_unknown: ['لم يتم العثور على هذه الشركة. تأكد من الرابط أو الرمز.', 'This company was not found. Check the link or code.'],
      company_not_licensed: ['ترخيص هذه الشركة لا يسمح بالدخول من المتصفح الآن. تواصل مع مدير الترخيص.', 'This company’s license does not allow browser access right now. Contact your license administrator.'],
      company_migrating: ['يتم نقل هذه الشركة إلى الإنترنت الآن. حاول مرة أخرى بعد اكتمال النقل.', 'This company is being moved online. Try again when the move is complete.'],
      web_disabled: ['الدخول من المتصفح غير مفعّل على هذا الخادم.', 'Browser access is not enabled on this server.'],
      https_required: ['افتح موقع الشركة عبر اتصال آمن (HTTPS).', 'Open the company website over a secure (HTTPS) connection.'],
    }
    const message = errorCode && messages[errorCode] ? t(...messages[errorCode]) : error
    return (
      <main className="auth-page grid h-full place-items-center overflow-auto p-4 sm:p-6">
        <section className="sheet auth-card w-full max-w-[460px] p-6 sm:p-8" role="alert">
          <div className="mb-4 flex justify-end"><LanguageToggle /></div>
          <h1 className="m-0 text-[20px] font-bold">{t('تعذر فتح الشركة', 'The company could not be opened')}</h1>
          <p className="mb-5 mt-2">{message}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" icon={RotateCcw} onClick={() => void openBrowser(slug)}>{t('إعادة المحاولة', 'Try again')}</Button>
            <Button icon={ArrowLeft} onClick={() => location.assign('/app')}>{t('شركة أخرى', 'Another company')}</Button>
          </div>
        </section>
      </main>
    )
  }
  return <Spinner label={t('جارٍ فتح الشركة…', 'Opening the company…')} />
}
