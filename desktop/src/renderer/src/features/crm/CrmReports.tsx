import { useReportRange } from '@/workspace/useReportRange'
import { useApi } from '@/lib/query'
import { int, percent } from '@/lib/format'
import { nameOf, useT } from '@/store/prefs'
import { DataTable } from '@/components/DataTable'
import { DateRange } from '@/components/DateRange'
import { ErrorBox, PageHeader, Sheet, Spinner } from '@/components/ui'

export default function CrmReports() {
  const t = useT()
  const [range, setRange] = useReportRange()
  const { data, isLoading, error } = useApi<any>('/reports/crm', range)
  if (isLoading) return <Spinner />
  if (error) return <ErrorBox error={error} />
  return (
    <div className="pb-8">
      <PageHeader title={t('تقارير المتابعة', 'CRM reports')} actions={<DateRange value={range} onChange={setRange} />} />
      <div className="figure-band mx-5 sheet">
        <div><div className="muted text-[12px]">{t('عملاء محتملون جدد', 'New leads')}</div><div className="figure">{int(data.leads)}</div></div>
        <div><div className="muted text-[12px]">{t('نسبة التحويل لعملاء', 'Lead conversion')}</div><div className="figure">{percent(data.lead_conversion)}</div></div>
      </div>
      <div className="grid gap-4 px-5 pt-4" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <Sheet title={t('أداء المندوبين', 'Rep performance')} className="col-span-2">
          <DataTable rows={data.reps} compact columns={[
            { key: 'name', header: t('المندوب', 'Rep') },
            { key: 'leads', header: t('عملاء محتملون', 'Leads'), align: 'end', render: (r: any) => <span className="num">{r.leads}</span> },
            { key: 'activities', header: t('أنشطة', 'Activities'), align: 'end', render: (r: any) => <span className="num">{r.activities}</span> },
            { key: 'overdue_tasks', header: t('متابعات متأخرة', 'Overdue follow-ups'), align: 'end', render: (r: any) => <span className={`num ${r.overdue_tasks ? 'neg' : ''}`}>{r.overdue_tasks}</span> },
          ]} />
        </Sheet>
        <Sheet title={t('مصادر العملاء', 'Lead sources')} className="col-span-2">
          <DataTable rows={data.sources} rowKey={(r: any) => r.id ?? 0} compact columns={[
            { key: 'name', header: t('المصدر', 'Source'), render: (r: any) => nameOf(r) || t('غير محدد', 'Not set') },
            { key: 'leads', header: t('عملاء محتملون', 'Leads'), align: 'end', render: (r: any) => <span className="num">{r.leads}</span> },
            { key: 'converted', header: t('تحولوا لعملاء', 'Converted'), align: 'end', render: (r: any) => <span className="num">{r.converted}</span> },
            { key: 'rate', header: t('النسبة', 'Rate'), align: 'end', render: (r: any) => <span className="num">{percent(r.leads ? (r.converted / r.leads) * 100 : null)}</span> },
          ]} />
        </Sheet>
      </div>
    </div>
  )
}
