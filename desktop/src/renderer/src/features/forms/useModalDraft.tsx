import { useContext, useRef, useState } from 'react'
import { TabContext } from '@/workspace/TabContext'
import { useWorkspace } from '@/store/workspace'
import { useT } from '@/store/prefs'
import { Modal } from '@/components/Dialogs'
import { Button, ErrorBox } from '@/components/ui'
import { useRecoverableDraft } from './useRecoverableDraft'

/** Supporting forms participate in the parent task's draft protection. */
export function useModalDraft<T>(resource: string, value: T, restore: (value: T) => void, onClose: () => void) {
  const t = useT()
  const context = useContext(TabContext)
  const baseline = useRef(Boolean(useWorkspace.getState().tabs.find(frame => frame.id === context?.tabId)?.dirty))
  const [dirty, setDirty] = useState(false)
  const [guardOpen, setGuardOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const mark = () => { setDirty(true); if (context) useWorkspace.getState().setDirty(context.tabId, true) }
  const recovery = useRecoverableDraft(`${resource}:${context?.tabId ?? 'standalone'}`, value, draft => { restore(draft); mark() })
  const clean = () => { setDirty(false); if (context) useWorkspace.getState().setDirty(context.tabId, baseline.current) }
  const complete = async () => { await recovery.clear(); clean() }
  const close = () => { if (dirty) setGuardOpen(true); else onClose() }
  const leave = async (save: boolean) => {
    setBusy(true); setError(null)
    try {
      if (save) await recovery.save(); else await recovery.clear()
      clean(); setGuardOpen(false); onClose()
    } catch (failure) { setError(failure) } finally { setBusy(false) }
  }
  const guard = guardOpen && <Modal title={t('احتفظ بتعديلاتك', 'Keep your changes')} busy={busy} onClose={() => setGuardOpen(false)} footer={<>
    <Button onClick={() => setGuardOpen(false)}>{t('متابعة التعديل', 'Keep editing')}</Button>
    <Button variant="danger" onClick={() => { void leave(false) }}>{t('تجاهل التعديلات', 'Discard')}</Button>
    <Button variant="primary" loading={busy} onClick={() => { void leave(true) }}>{t('حفظ مسودة', 'Save draft')}</Button>
  </>}><p>{t('يمكنك حفظ مسودة والعودة إليها عند فتح هذا النموذج مرة أخرى.', 'Save a draft to recover when you open this form again.')}</p>{Boolean(error) && <ErrorBox error={error} />}</Modal>
  return { mark, complete, close, guard, banner: recovery.banner }
}
