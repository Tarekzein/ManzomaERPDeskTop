import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { CheckCircle2, CircleAlert, CloudUpload, Copy, LoaderCircle, LogIn, XCircle } from 'lucide-react'
import type { ConversionPreflight, ConversionState } from '@shared/types'
import { platform } from '@/lib/platform'
import { useSession } from '@/store/session'
import { useWorkspace } from '@/store/workspace'
import { useT } from '@/store/prefs'
import { useClearOnHide } from '@/store/privacy'
import { Button, Check, ErrorBox, Field, Input, Sheet, Spinner } from '@/components/ui'
import { confirmDialog } from '@/components/Dialogs'

const STEPS: { key: NonNullable<ConversionState['phase']>; ar: string; en: string }[] = [
  { key: 'freeze', ar: 'إيقاف التعديلات على هذا الجهاز', en: 'Pause changes on this computer' },
  { key: 'backup', ar: 'نسخة احتياطية موثّقة', en: 'Verified backup snapshot' },
  { key: 'upload', ar: 'رفع البيانات إلى الخادم', en: 'Upload to the server' },
  { key: 'import', ar: 'استيراد البيانات على الخادم', en: 'Import on the server' },
  { key: 'validate', ar: 'مطابقة الأرقام والسجلات', en: 'Reconcile records and totals' },
  { key: 'commit', ar: 'اعتماد النقل', en: 'Commit the move' },
]

function mb(bytes?: number): string { return bytes === undefined ? '—' : `${(bytes / 1024 / 1024).toFixed(1)} MB` }

/**
 * Settings → Company → Move company online (main computer only).
 * Every step is explained before it starts; nothing is published until the
 * administrator commits after a passing reconciliation report.
 */
export function MoveOnline() {
  const t = useT()
  const profile = useSession((s) => s.profile)
  const [state, setState] = useState<ConversionState | null | undefined>(undefined)
  const [preflight, setPreflight] = useState<ConversionPreflight | null>(null)
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [password, setPassword] = useState('')
  useClearOnHide(() => setPassword(''))
  const [understood, setUnderstood] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    void platform.conversion.status().then((value) => { if (active) setState(value) }).catch((failure) => { if (active) { setState(null); setError(failure) } })
    const stop = platform.conversion.onProgress((value) => { if (active) setState(value) })
    const timer = window.setInterval(() => { void platform.conversion.status().then((value) => { if (active && value) setState((old) => ({ ...value, failure: value.failure ?? old?.failure })) }).catch(() => undefined) }, 5000)
    return () => { active = false; stop(); window.clearInterval(timer) }
  }, [])

  if (profile?.mode === 'lan') {
    return <Sheet title={t('نقل الشركة أونلاين', 'Move company online')} bodyClassName="p-4"><p className="m-0">{t('يتم نقل الشركة أونلاين من الكمبيوتر الرئيسي الذي يستضيفها. بعد النقل سيتصل هذا الجهاز بالشركة الأونلاين تلقائياً عند فتحها التالي.', 'The company is moved online from the main computer that hosts it. After the move, this computer switches to the online company the next time it opens it.')}</p></Sheet>
  }
  if (state === undefined) return <Spinner />

  const run = async (action: () => Promise<void>) => {
    setBusy(true); setError(null)
    try { await action() } catch (failure) { setError(failure) } finally { setBusy(false) }
  }
  const unsaved = useWorkspace.getState().tabs.some((tab) => (tab.dirty || tab.savedDraft) && !tab.path.startsWith('/settings'))

  const check = () => run(async () => {
    setChecking(true)
    try { setPreflight(await platform.conversion.preflight()) } finally { setChecking(false) }
  })
  const start = () => run(async () => {
    const ok = await confirmDialog({ title: t('بدء نقل الشركة؟', 'Start moving the company?'), message: t('ستتوقف التعديلات على هذا الجهاز وأجهزة الشبكة المحلية حتى ينتهي النقل أو يُلغى.', 'Changes on this computer and on office network computers pause until the move finishes or is cancelled.'), confirmLabel: t('بدء النقل', 'Start the move') })
    if (!ok) return
    setState(await platform.conversion.start(password))
    setPassword('')
  })
  const commit = () => run(async () => {
    const ok = await confirmDialog({ title: t('اعتماد النقل أونلاين؟', 'Commit the move online?'), message: t('بعد الاعتماد يعمل الجميع على الخادم. لا تُفتح النسخة المحلية مرة أخرى للتعديل، وتبقى ملفاتها كنسخة استرداد.', 'After commit everyone works on the server. The local copy is never reopened for changes; its files stay as a recovery archive.'), confirmLabel: t('اعتماد', 'Commit') })
    if (!ok) return
    setState(await platform.conversion.commit())
  })
  const cancel = () => run(async () => {
    const ok = await confirmDialog({ title: t('إلغاء النقل؟', 'Cancel the move?'), message: t('تُحذف النسخة غير المنشورة من الخادم، ثم تعود الشركة للعمل على هذا الجهاز.', 'The unpublished server copy is removed, then the company works on this computer again.'), danger: true, confirmLabel: t('إلغاء النقل', 'Cancel the move') })
    if (!ok) return
    setState(await platform.conversion.cancel())
    toast.success(t('أُلغي النقل وعادت الشركة للعمل على هذا الجهاز.', 'The move was cancelled; the company works on this computer again.'))
  })
  const openOnline = async () => {
    const destination = state?.destination
    await useSession.getState().close()
    const online = (await platform.profiles.list()).find((p) => p.mode === 'server' && p.company === destination?.slug)
    if (online) await useSession.getState().open(online)
  }

  // ── Finished ──
  if (state?.state === 'committed') {
    const url = state.destination?.url ?? ''
    return (
      <Sheet title={<span className="inline-flex items-center gap-2"><CheckCircle2 size={16} style={{ color: 'var(--green)' }} />{t('انتقلت الشركة أونلاين', 'The company is online')}</span>} bodyClassName="grid gap-4 p-4">
        <p className="m-0">{t('كل المستخدمين يعملون الآن على الخادم بنفس أسماء المستخدمين وكلمات المرور والصلاحيات.', 'Everyone now works on the server with the same user names, passwords and permissions.')}</p>
        <Field label={t('موقع الشركة', 'Company website')}>
          <div className="flex gap-2"><Input readOnly dir="ltr" value={url} onFocus={(e) => e.currentTarget.select()} /><Button icon={Copy} onClick={() => void navigator.clipboard.writeText(url).then(() => toast.success(t('تم نسخ الرابط', 'Link copied')))}>{t('نسخ', 'Copy')}</Button></div>
        </Field>
        <div className="grid gap-1 text-[13px]">
          <strong>{t('لتوصيل الموظفين', 'To connect staff')}</strong>
          <span>{t('• من المتصفح: افتح رابط الشركة وسجّل الدخول.', '• In a browser: open the company link and sign in.')}</span>
          <span>{t('• من تطبيق سطح المكتب: أجهزة الشبكة المحلية تنتقل تلقائياً عند فتح الشركة. الأجهزة الجديدة: فعّل الجهاز، ثم «استخدام شركة أونلاين موجودة» والصق الرابط.', '• In the desktop app: office network computers switch automatically when they open the company. New computers: activate, choose “Use an existing online company” and paste the link.')}</span>
          <span className="muted">{t('لم تُرسل أي رسائل تلقائياً. شارك الرابط بنفسك.', 'No messages were sent automatically. Share the link yourself.')}</span>
          {state.archivePath && <span className="muted">{t('ملفات الشركة المحلية محفوظة كنسخة استرداد:', 'The local company files are kept as a recovery archive:')} <span className="num" dir="ltr">{state.archivePath}</span></span>}
        </div>
        <div><Button variant="primary" icon={LogIn} onClick={() => void openOnline()}>{t('تسجيل الدخول للشركة الأونلاين', 'Sign in to the online company')}</Button></div>
      </Sheet>
    )
  }

  // ── In progress, ready, failed ──
  if (state && state.state !== 'cancelled') {
    const index = Math.max(0, STEPS.findIndex((step) => step.key === (state.state === 'ready_to_commit' ? 'commit' : state.phase)))
    const failed = state.state === 'failed' || Boolean(state.failure)
    const checks = state.validation?.checks ?? []
    const working = !failed && !['ready_to_commit', 'committing'].includes(state.state)
    return (
      <div className="grid max-w-[860px] gap-4">
        <Sheet title={t('نقل الشركة أونلاين', 'Moving the company online')} bodyClassName="grid gap-3 p-4">
          <ol className="m-0 grid list-none gap-2 p-0" aria-live="polite">
            {STEPS.map((step, i) => {
              const done = i < index || state.state === 'ready_to_commit' && i < STEPS.length - 1
              const current = i === index
              return (
                <li key={step.key} className="flex items-center gap-2" aria-current={current ? 'step' : undefined}>
                  {done ? <CheckCircle2 size={16} style={{ color: 'var(--green)' }} /> : current && failed ? <XCircle size={16} style={{ color: 'var(--red)' }} /> : current && working ? <LoaderCircle size={16} className="animate-spin" /> : <span className="inline-block h-4 w-4 rounded-full border" />}
                  <span className={done || current ? '' : 'muted'}>{t(step.ar, step.en)}</span>
                  {current && step.key === 'upload' && state.progress?.totalBytes ? <span className="muted num">{mb(state.progress.uploadedBytes)} / {mb(state.progress.totalBytes)}</span> : null}
                  {current && step.key === 'import' && state.progress?.tables ? <span className="muted num">{state.progress.tablesDone ?? 0} / {state.progress.tables}</span> : null}
                </li>
              )
            })}
          </ol>
          <p className="muted m-0 text-[13px]">{t('الشركة متوقفة عن التعديل على هذا الجهاز وأجهزة الشبكة المحلية حتى ينتهي النقل. يمكنك إغلاق البرنامج؛ يستمر التوقف بعد إعادة التشغيل.', 'The company is paused for changes on this computer and office network computers until the move ends. You may close the app; the pause continues after a restart.')}</p>
          {failed && <div role="alert" className="rounded-md p-3" style={{ background: 'var(--red-soft)', color: 'var(--red)' }}>{state.failure?.message ?? t('توقف النقل.', 'The move stopped.')}</div>}
          {state.state === 'ready_to_commit' && (
            <div className="grid gap-2">
              <strong>{state.validation?.ok ? <>{t('نجحت كل فحوصات المطابقة', 'All reconciliation checks passed')} (<span className="num">{checks.length}</span>)</> : t('توجد فروق في المطابقة', 'The reconciliation found differences')}</strong>
              <p className="muted m-0 text-[13px]">{t('تمت مقارنة عدد السجلات ومحتواها، والعلاقات، والمرفقات، وميزان المراجعة، والقيود، وكميات وتكلفة المخزون، والعملاء والموردين، والخزائن، وتسلسل المستندات.', 'Record counts and contents, relationships, attachments, the trial balance, journals, stock quantities and value, receivables, payables, treasury balances and document numbers were compared.')}</p>
            </div>
          )}
          {failed && checks.some((check) => !check.ok) && <ul className="m-0 grid gap-1 ps-5 text-[13px]">{checks.filter((check) => !check.ok).slice(0, 8).map((check) => <li key={check.key}><span className="num">{check.key}</span>{check.detail ? ` — ${check.detail}` : ''}</li>)}</ul>}
          {error ? <ErrorBox error={error} /> : null}
          <div className="flex flex-wrap gap-2">
            {state.state === 'ready_to_commit' && state.validation?.ok && <Button variant="primary" icon={CloudUpload} loading={busy} onClick={() => void commit()}>{t('اعتماد النقل', 'Commit the move')}</Button>}
            {state.state === 'committing' && <Button variant="primary" loading={busy} onClick={() => void commit()}>{t('التحقق من نتيجة الاعتماد', 'Check the commit result')}</Button>}
            {failed && state.failure?.code === 'interrupted' && <Field label={t('كلمة مرورك للاستئناف', 'Your password to resume')}><div className="flex gap-2"><Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /><Button disabled={!password} loading={busy} onClick={() => void run(async () => { setState(await platform.conversion.start(password)); setPassword('') })}>{t('استئناف', 'Resume')}</Button></div></Field>}
            {state.state !== 'committing' && <Button icon={XCircle} disabled={busy} onClick={() => void cancel()}>{t('إلغاء النقل', 'Cancel the move')}</Button>}
          </div>
          {state.state === 'failed' && <p className="muted m-0 text-[12px]">{t('لم يُنشر شيء. يمكن لمسؤول الترخيص إعادة المحاولة من لوحة الترخيص، أو ألغِ النقل لتعود الشركة للعمل هنا.', 'Nothing was published. The license administrator can retry from the licensing dashboard, or cancel the move to keep working here.')}</p>}
        </Sheet>
      </div>
    )
  }

  // ── Not started (or cancelled) ──
  const blockers = [...(preflight?.blockers ?? []), ...(unsaved ? [{ code: 'unsaved_work', message: t('احفظ أو أغلق الأعمال غير المكتملة في التبويبات الأخرى أولاً.', 'Save or close unfinished work in other tabs first.') }] : [])]
  const ready = preflight?.ok && !unsaved
  return (
    <div className="grid max-w-[860px] gap-4">
      <Sheet title={t('نقل الشركة أونلاين', 'Move company online')} bodyClassName="grid gap-3 p-4">
        <p className="m-0">{t('انقل هذه الشركة مرة واحدة إلى خادم الترخيص الخاص بك ليعمل الجميع عليها من تطبيق سطح المكتب أو من المتصفح. تُحفظ كل البيانات والمستخدمين وكلمات المرور والصلاحيات والمرفقات وأرقام المستندات وتقدم دليل البدء.', 'Move this company once to your license server so everyone can work on it from the desktop app or a browser. All data, users, passwords, permissions, attachments, document numbers and setup progress are kept.')}</p>
        <ul className="m-0 grid gap-1 ps-5 text-[13px]">
          <li>{t('يحتاج العمل بعد النقل إلى اتصال بالإنترنت. لا توجد مزامنة أو رجوع تلقائي للعمل المحلي.', 'After the move, work needs an internet connection. There is no synchronization or automatic fallback to local work.')}</li>
          <li>{t('تتوقف التعديلات أثناء النقل. اطلب من الموظفين التوقف عن العمل حتى ينتهي.', 'Changes pause during the move. Ask staff to stop working until it finishes.')}</li>
          <li>{t('تبقى ملفات الشركة المحلية ونسخة استرداد على هذا الجهاز.', 'The local company files and a recovery snapshot stay on this computer.')}</li>
          <li>{t('النسخ المنفصلة الأخرى التي تعمل بدون اتصال لا يمكن إيقافها عن بعد قبل انتهاء ترخيصها الموقّع؛ لذلك يتم النقل من الكمبيوتر الرئيسي بعد إيقافه عن التعديل.', 'Detached offline copies cannot be stopped remotely before their signed license expires; that is why the move is made from the paused main computer.')}</li>
        </ul>
        <div><Button icon={CircleAlert} loading={checking} onClick={() => void check()}>{preflight ? t('إعادة الفحص', 'Check again') : t('فحص الجاهزية', 'Check readiness')}</Button></div>
        {error ? <ErrorBox error={error} /> : null}
        {preflight && (
          <div className="grid gap-2 rounded-md border p-3" style={{ borderColor: 'var(--rule)' }}>
            {preflight.destination && <div className="text-[13px]">{t('موقع الشركة بعد النقل:', 'Company website after the move:')} <span className="num" dir="ltr">{preflight.destination.url}</span></div>}
            <div className="text-[13px]">{t('حجم البيانات التقريبي:', 'Estimated data size:')} <span className="num">{mb(preflight.estimatedBytes)}</span>{preflight.limits ? <span className="muted"> · {t('الحد الأقصى', 'limit')} <span className="num">{mb(preflight.limits.maxBytes)}</span></span> : null}</div>
            {blockers.length ? <ul className="m-0 grid gap-1 ps-5 text-[13px]" role="alert" style={{ color: 'var(--red)' }}>{blockers.map((blocker) => <li key={blocker.code}>{blocker.message}</li>)}</ul>
              : <div className="inline-flex items-center gap-2 text-[13px]" style={{ color: 'var(--green)' }}><CheckCircle2 size={15} />{t('الشركة جاهزة للنقل.', 'The company is ready to move.')}</div>}
          </div>
        )}
      </Sheet>
      {ready && (
        <Sheet title={t('تأكيد', 'Confirm')} bodyClassName="grid gap-3 p-4">
          <Check checked={understood} onChange={setUnderstood} label={t('أفهم أن التعديلات ستتوقف حتى ينتهي النقل أو يُلغى.', 'I understand that changes pause until the move finishes or is cancelled.')} />
          <Field label={t('أعد إدخال كلمة مرورك', 'Enter your password again')}>
            <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
          </Field>
          <div><Button variant="primary" icon={CloudUpload} disabled={!understood || !password} loading={busy} onClick={() => void start()}>{t('بدء النقل', 'Start the move')}</Button></div>
        </Sheet>
      )}
    </div>
  )
}
