import { ProductFileNavigation } from './productFileContext'
import { useState } from 'react'
import ProductEditor from './ProductEditor'
import ItemCard from './ItemCard'
import { useViewState } from '@/workspace/useViewState'
import { TabContext, useTab } from '@/workspace/TabContext'
import { useApi } from '@/lib/query'
import { qty } from '@/lib/format'
import { can } from '@/store/session'
import { nameOf, useT } from '@/store/prefs'
import { ErrorBox, Segmented, Spinner } from '@/components/ui'

/** One item file; changing sections keeps the unfinished details editor alive. */
export default function ProductFile() {
  const t = useT()
  const tab = useTab()
  const initial = tab.path.startsWith('/inventory/card/') ? 'history' : 'details'
  const [view, setView] = useViewState('productFileView', initial)
  const [visited, setVisited] = useState<string[]>([initial])
  const select = (value: string) => { setView(value); setVisited(old => old.includes(value) ? old : [...old, value]) }
  return <ProductFileNavigation.Provider value={select}><div className="product-file">
    <div className="product-file-sections"><Segmented value={view} onChange={select} options={[
      { value: 'details', label: t('بيانات المنتج وقطع الغيار', 'Details & spare parts') },
      ...(can('stock.view') ? [{ value: 'stock', label: t('الكميات بالمخازن', 'Warehouse stock') }, { value: 'history', label: t('حركة الصنف', 'Stock history') }] : []),
    ]} /></div>
    {(visited.includes('details') || view === 'details') && <div hidden={view !== 'details'}><TabContext.Provider value={{ tabId: tab.tabId, path: tab.path, params: tab.params, query: tab.query, active: tab.active && view === 'details', visible: tab.visible !== false && view === 'details' }}><ProductEditor /></TabContext.Provider></div>}
    {(visited.includes('stock') || view === 'stock') && <div hidden={view !== 'stock'}><TabContext.Provider value={{ tabId: tab.tabId, path: tab.path, params: tab.params, query: tab.query, active: tab.active && view === 'stock', visible: tab.visible !== false && view === 'stock' }}><WarehouseStock id={tab.params.id} /></TabContext.Provider></div>}
    {(visited.includes('history') || view === 'history') && <div hidden={view !== 'history'} className="product-file-history"><TabContext.Provider value={{ tabId: tab.tabId, path: tab.path, params: tab.params, query: tab.query, active: tab.active && view === 'history', visible: tab.visible !== false && view === 'history' }}><ItemCard /></TabContext.Provider></div>}
  </div></ProductFileNavigation.Provider>
}
function WarehouseStock({ id }: { id: string }) {
  const t = useT()
  const query = useApi<any>(`/products/${id}`)
  if (query.isLoading) return <Spinner />
  if (query.error) return <ErrorBox error={query.error} onRetry={() => { void query.refetch() }} />
  const product = query.data?.data
  return <div className="p-5"><h2 className="mb-4 text-[18px] font-semibold">{nameOf(product)}</h2><div className="sheet overflow-auto"><table className="ledger w-full">
    <thead><tr><th>{t('المخزن', 'Warehouse')}</th><th>{t('التشغيلة', 'Batch')}</th><th className="amount">{t('الكمية', 'Quantity')}</th></tr></thead>
    <tbody>{product?.balances?.map((balance: any) => <tr key={balance.id}><td>{nameOf(balance.warehouse)}</td><td>{balance.batch?.batch_no ?? '—'}</td><td className="amount num">{qty(balance.quantity)}</td></tr>)}</tbody>
  </table>{!product?.balances?.length && <p className="muted p-5">{t('لا توجد كميات بالمخازن لهذا الصنف.', 'This item has no warehouse stock yet.')}</p>}</div></div>
}
