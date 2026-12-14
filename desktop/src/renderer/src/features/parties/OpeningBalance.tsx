import { useState } from 'react'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { invalidate } from '@/lib/query'
import { today } from '@/lib/format'
import { nameOf, useT } from '@/store/prefs'
import { Modal } from '@/components/Dialogs'
import { Button, ErrorBox, Field, Input, NumberInput, Segmented } from '@/components/ui'

/** Posts what was owed before the company started using the system. */
export function OpeningBalance({ party, customer, onClose, onSaved }: { party: any; customer: boolean; onClose: () => void; onSaved: () => void }) {
  const t = useT()
  const [direction, setDirection] = useState<'owes' | 'owed'>(customer ? 'owes' : 'owed')
  const [amount, setAmount] = useState(0)
  const [day, setDay] = useState(today())
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true); setError(null)
    try {
      await api.post(`/parties/${party.id}/opening-balance`, { amount: direction === 'owes' ? amount : -amount, date: day, account: customer ? 'ar' : 'ap' })
      invalidate('/parties', '/reports', '/journals', '/accounts')
      toast.success(t('تم تسجيل الرصيد الافتتاحي', 'Opening balance recorded'))
      onSaved(); onClose()
    } catch (failure) { setError(failure) } finally { setBusy(false) }
  }
  return <Modal busy={busy} title={`${t('رصيد افتتاحي', 'Opening balance')} · ${nameOf(party)}`} onClose={onClose} footer={<>
    <Button disabled={busy} onClick={onClose}>{t('إلغاء', 'Cancel')}</Button>
    <Button variant="primary" loading={busy} disabled={!(amount > 0) || !day} onClick={() => void save()}>{t('تسجيل الرصيد', 'Record balance')}</Button>
  </>}>
    <div className="grid gap-4">
      {error ? <ErrorBox error={error} /> : null}
      <Field group label={t('الرصيد', 'Balance')}><Segmented block value={direction} onChange={value => setDirection(value as 'owes' | 'owed')} options={[{ value: 'owes', label: t('مستحق لنا', 'Owed to us') }, { value: 'owed', label: t('مستحق له', 'Owed to them') }]} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('المبلغ', 'Amount')}><NumberInput autoFocus min={0} value={amount} onChange={setAmount} /></Field>
        <Field label={t('التاريخ', 'Date')}><Input type="date" max={today()} value={day} onChange={event => setDay(event.target.value)} /></Field>
      </div>
      <p className="muted m-0 text-[12px]">{t('يُسجل قيد على الحساب فوراً. سجّله مرة واحدة فقط؛ إذا كُتب عند إضافة الحساب فلا تكرره هنا.', 'This posts to the account right away. Record it once: if it was entered when the account was added, do not repeat it here.')}</p>
    </div>
  </Modal>
}
