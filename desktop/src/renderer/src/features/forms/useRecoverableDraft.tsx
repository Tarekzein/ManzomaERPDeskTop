import { useContext, useEffect, useRef, useState } from 'react'
import { platform } from '@/lib/platform'
import { useSession } from '@/store/session'
import { useT } from '@/store/prefs'
import { Button } from '@/components/ui'
import { TabContext } from '@/workspace/TabContext'
import { registerDraft } from '@/workspace/draftRegistry'

interface SavedDraft<T> { value: T; savedAt: string }

/** Recovery is explicit. Drafts are never automatically submitted or posted. */
export function useRecoverableDraft<T>(resource: string, value: T, restore: (value: T) => void, enabled = true) {
  const t = useT()
  const tab = useContext(TabContext)
  const profile = useSession((state) => state.profile)
  const userId = useSession((state) => state.user?.id)
  const key = `${profile?.serverUrl ?? 'local'}|${profile?.company ?? profile?.id}|${userId}|${resource}`
  const [recovered, setRecovered] = useState<SavedDraft<T> | null>(null)
  const [ready, setReady] = useState(false)
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const current = useRef(value)
  current.current = value
  useEffect(() => {
    let active = true; setReady(false)
    void platform.drafts.get(key).then((draft) => { if (active) { setRecovered(draft as SavedDraft<T> | null); setReady(true) } }).catch(() => { if (active) setReady(true) })
    return () => { active = false }
  }, [key])
  useEffect(() => {
    if (!tab || !enabled) return
    return registerDraft(tab.tabId, {
      save: async () => { await platform.drafts.set(key, { value: current.current, savedAt: new Date().toISOString() }) },
      discard: async () => { await platform.drafts.remove(key) },
    })
  }, [tab?.tabId, key, enabled])
  const serialized = JSON.stringify(value)
  useEffect(() => {
    if (!enabled || !ready || recovered || !userId) return
    const timer = setTimeout(() => { void platform.drafts.set(key, { value: current.current, savedAt: new Date().toISOString() }).then((result) => setPersisted(result.persisted)).catch(() => setPersisted(false)) }, 700)
    return () => clearTimeout(timer)
  }, [key, serialized, enabled, ready, recovered, userId])
  return {
    save: () => platform.drafts.set(key, { value: current.current, savedAt: new Date().toISOString() }),
    clear: () => platform.drafts.remove(key),
    banner: recovered ? <div className="flex flex-wrap items-center gap-3 rounded border p-3"><span>{t('توجد مسودة محفوظة. راجع السجل الحالي قبل الحفظ.', 'A saved draft is available. Review the current record before saving.')}</span>
      <Button size="sm" onClick={() => { restore(recovered.value); setRecovered(null) }}>{t('استعادة المسودة', 'Restore draft')}</Button>
      <Button size="sm" onClick={() => { void platform.drafts.remove(key); setRecovered(null) }}>{t('تجاهل', 'Discard')}</Button></div>
      : persisted === false ? <p role="status" className="text-[12px]" style={{ color: 'var(--amber, inherit)' }}>{platform.capabilities.runtime === 'browser'
        ? t('تعذر حفظ المسودة في هذا المتصفح (قد يكون التخزين ممتلئاً أو في وضع التصفح الخاص). احفظ عملك قبل إغلاق الصفحة.', 'The draft could not be stored in this browser (storage may be full or private browsing is on). Save your work before closing the page.')
        : t('المسودة في الذاكرة فقط؛ التخزين المشفر غير متاح على هذا الجهاز.', 'Draft is in memory only; encrypted storage is unavailable on this device.')}</p> : null,
  }
}
