import { useEffect, useRef, useState } from 'react'
import { Building2 } from 'lucide-react'
import { platform } from '@/lib/platform'
import { Button, ErrorBox, Spinner } from '@/components/ui'
import { useT } from '@/store/prefs'
import { useSession } from '@/store/session'
import { ReturnToGame } from '@/workspace/ReturnToGame'

/**
 * First start of a build that carries its own company: activate, import, open.
 * One click starts it, because the first computer becomes the company's main
 * computer. An interrupted setup continues by itself. A single-computer copy
 * (automatic) needs no activation and starts without asking.
 */
export function StarterSetup({ name, resume, automatic = false, onDone }: { name: string; resume: boolean; automatic?: boolean; onDone: () => void }) {
  const t = useT()
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const resumed = useRef(false)
  const setUp = async () => {
    setBusy(true); setError(null)
    try {
      const profile = await platform.profiles.starterSetUp()
      onDone()
      void useSession.getState().open(profile)
    } catch (failure) { setError(failure); setBusy(false) }
  }
  const skip = async () => {
    try { await platform.profiles.starterSkip(); onDone() } catch (failure) { setError(failure) }
  }
  useEffect(() => {
    if (!(resume || automatic) || resumed.current) return
    resumed.current = true
    void setUp()
  }, [])
  return <main className="auth-page h-full overflow-auto p-5 sm:p-12" data-starter-setup>
    <section className="sheet auth-card mx-auto grid w-full max-w-[560px] gap-4 p-5 sm:p-7" aria-busy={busy || undefined}>
      <div className="flex items-start justify-between gap-4">
        <div><span className="auth-icon"><Building2 size={26} /></span><h1 className="mb-1 mt-3 text-[23px] font-bold">{t(`شركة ${name} جاهزة`, `${name} is ready`)}</h1><p className="m-0 muted">{automatic ? t('يتم تجهيز بيانات الشركة على هذا الكمبيوتر لأول مرة، ولا يحتاج ذلك إلى الإنترنت.', 'The company data is being set up on this computer for the first time. No internet is needed.') : t('يصبح هذا الجهاز الكمبيوتر الرئيسي الذي يحفظ بيانات الشركة. يحتاج البدء إلى الإنترنت مرة واحدة.', 'This becomes the main computer that keeps the company data. Starting needs the internet once.')}</p></div>
        <ReturnToGame />
      </div>
      {error ? <ErrorBox error={error} /> : null}
      {busy ? <Spinner label={automatic ? t('جارٍ تجهيز بيانات الشركة. لا تغلق البرنامج…', 'Setting up the company data. Keep the program open…') : t('جارٍ تفعيل البرنامج ونقل البيانات. لا تغلق البرنامج…', 'Activating and moving the data. Keep the program open…')} /> : <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={() => void setUp()}>{error ? t('إعادة المحاولة', 'Try again') : t('ابدأ على هذا الكمبيوتر', 'Start on this computer')}</Button>
        {!automatic && <Button onClick={() => void skip()}>{t('هذا جهاز موظف أو شركة أخرى', 'This is a staff computer or another company')}</Button>}
      </div>}
    </section>
  </main>
}
