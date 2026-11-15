import { useEffect } from 'react'
import { toast } from 'sonner'
import { useSession } from '@/store/session'
import { usePrefs, tr } from '@/store/prefs'
import { useWorkspace } from '@/store/workspace'
import { browserCompanySlug, isProductionWeb, platform } from '@/lib/platform'
import { Spinner } from '@/components/ui'
import { LicenseGate } from '@/features/boot/LicenseGate'
import { CompanyPicker } from '@/features/boot/CompanyPicker'
import { Login } from '@/features/boot/Login'
import { BrowserCompanyGate, CompanyCodeEntry } from '@/features/boot/BrowserEntry'
import { Shell } from '@/workspace/Shell'

export function App() {
  const prefs = usePrefs((s) => s.prefs)

  useEffect(() => {
    void usePrefs.getState().load()
    return platform.onBackendExit(() => toast.error(tr('توقف خادم البيانات المحلي. أعد فتح الشركة.', 'The local data server stopped. Open the company again.')))
  }, [])

  if (!prefs) return <Spinner />
  // Production browsers never mount desktop activation, local companies, LAN pairing or server settings.
  if (isProductionWeb) return <BrowserApplication />
  return <LicenseGate><LicensedApplication /></LicenseGate>
}

function BrowserApplication() {
  const slug = browserCompanySlug()
  const { phase, info } = useSession()
  useWorkspaceSession()
  useEffect(() => { if (info?.company?.name) document.title = `${info.company.name} — ManzomaERP` }, [info?.company?.name])
  if (!slug) return <CompanyCodeEntry />
  if (phase === 'login') return <Login />
  if (phase === 'ready' || phase === 'locked') return <Shell />
  return <BrowserCompanyGate slug={slug} />
}

function useWorkspaceSession() {
  const prefs = usePrefs(s => s.prefs)
  const { phase, profile, user } = useSession()
  // Unlocking must retain the mounted editors and their dirty protection.
  useEffect(() => {
    if (phase === 'ready' && profile && user) {
      const key = `${profile.id}:${user.id}`
      if (useWorkspace.getState().key !== key) useWorkspace.getState().init(key)
    }
  }, [phase === 'ready', profile?.id, user?.id])

  // Follow the user's language when they sign in for the first time on this PC.
  useEffect(() => {
    if (user?.locale && prefs && !localStorage.getItem('erp.localeChosen')) {
      localStorage.setItem('erp.localeChosen', '1')
      if (user.locale !== prefs.locale) void usePrefs.getState().update({ locale: user.locale })
    }
  }, [user?.id])
}

function LicensedApplication() {
  const { phase } = useSession()
  useWorkspaceSession()
  if (phase === 'pick' || phase === 'opening') return <CompanyPicker />
  if (phase === 'login') return <Login />
  return <Shell />
}
