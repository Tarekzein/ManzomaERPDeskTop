import { useEffect, useLayoutEffect, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { KeyRound } from 'lucide-react'
import { Button, Field, Input } from '@/components/ui'
import { useT } from '@/store/prefs'
import { useSession } from '@/store/session'
import { useClearOnHide, useGateActive, usePrivacy } from '@/store/privacy'
import { ReturnToGame } from './ReturnToGame'

const GATE_ID = 'privacy-gate-root'

function gateRoot(): HTMLElement {
  let root = document.getElementById(GATE_ID)
  if (!root) {
    root = document.createElement('div')
    root.id = GATE_ID
    document.body.appendChild(root)
  }
  return root
}

/**
 * While active, make everything outside the gate inert and hidden from
 * assistive technology — the app root and every portal (dialogs, search
 * popovers, print previews, toasts), including ones that appear later.
 */
function useIsolate(active: boolean): void {
  useLayoutEffect(() => {
    if (!active) return
    const root = gateRoot()
    const touched = new Set<Element>()
    const isolate = (element: Element) => {
      if (element === root || touched.has(element) || !(element instanceof HTMLElement)) return
      if (element.tagName === 'SCRIPT' || element.tagName === 'STYLE') return
      touched.add(element)
      element.setAttribute('inert', '')
      element.setAttribute('aria-hidden', 'true')
      element.dataset.privacyIsolated = 'true'
    }
    Array.from(document.body.children).forEach(isolate)
    const observer = new MutationObserver((records) => records.forEach((record) => record.addedNodes.forEach((node) => node instanceof Element && isolate(node))))
    observer.observe(document.body, { childList: true })
    // Drop focus from anything underneath so keystrokes cannot reach it.
    if (document.activeElement instanceof HTMLElement && !root.contains(document.activeElement)) document.activeElement.blur()
    return () => {
      observer.disconnect()
      touched.forEach((element) => {
        if (!(element instanceof HTMLElement)) return
        element.removeAttribute('inert')
        element.removeAttribute('aria-hidden')
        delete element.dataset.privacyIsolated
      })
    }
  }, [active])
}

/**
 * Opaque password gate shown before an authenticated workspace is revealed.
 * Deliberately generic: no company, user, document or amount is shown. The
 * workspace stays mounted and inert underneath; a wrong password, an expired
 * session or an unreachable server keeps it concealed.
 */
export function PrivacyGate() {
  const phase = useSession((state) => state.phase)
  const active = useGateActive(phase === 'ready' || phase === 'locked')
  useIsolate(active)
  if (!active) return null
  return createPortal(<GateForm />, gateRoot())
}

function GateForm() {
  const t = useT()
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  useClearOnHide(() => { setPassword(''); setError(null) })
  // Each new reveal starts clean.
  const revision = usePrivacy((state) => state.revision)
  useEffect(() => { setPassword(''); setError(null) }, [revision])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy || !password) return
    setBusy(true)
    setError(null)
    const attempt = password
    setPassword('') // never keep the password once submitted
    try {
      await usePrivacy.getState().verify(() => useSession.getState().unlock(attempt))
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="privacy-gate" role="dialog" aria-modal="true" aria-labelledby="privacy-gate-title" data-privacy-gate>
      <form className="privacy-gate-card" onSubmit={submit} autoComplete="off">
        <span className="auth-icon" aria-hidden><KeyRound size={24} /></span>
        <h1 id="privacy-gate-title" className="mb-1 mt-3 text-[20px] font-bold">{t('أدخل كلمة المرور', 'Enter your password')}</h1>
        <p className="muted m-0 mb-4 text-[13px]">{t('للمتابعة، أكّد كلمة مرور حسابك.', 'Confirm your account password to continue.')}</p>
        <Field label={t('كلمة المرور', 'Password')} error={error}>
          <Input type="password" autoFocus value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" />
        </Field>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <ReturnToGame />
          <Button type="submit" variant="primary" loading={busy} disabled={!password}>{t('متابعة', 'Continue')}</Button>
        </div>
      </form>
    </div>
  )
}
