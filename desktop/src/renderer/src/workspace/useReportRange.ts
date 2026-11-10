import { createContext } from 'react'
import { create } from 'zustand'
import { startOfYear, today } from '@/lib/format'
import { useWorkspace } from '@/store/workspace'

export const ReportPeriodContext = createContext(false)
type Range = { from: string; to: string }
const reportPeriod = create<{ key: string | null; range: Range; set: (range: Range) => void }>((set) => ({
  key: null, range: { from: startOfYear(), to: today() },
  set(range) {
    const key = useWorkspace.getState().key
    set({ key, range })
    try { if (key) localStorage.setItem(`erp.reportPeriod.${key}`, JSON.stringify(range)) } catch { /* Storage unavailable. */ }
  },
}))
export function initializeReportRange(key: string | null) {
  if (reportPeriod.getState().key === key) return
  let range = { from: startOfYear(), to: today() }
  try { const saved = JSON.parse(localStorage.getItem(`erp.reportPeriod.${key}`) || 'null'); if (saved?.from && saved?.to) range = saved } catch { /* Use current year. */ }
  reportPeriod.setState({ key, range })
}
export function useReportRange() {
  return [reportPeriod(state => state.range), reportPeriod(state => state.set)] as const
}
export function hasReportPeriod(path: string): boolean {
  return /^\/(reports\/(sales|purchases|salespeople)|crm\/reports|service\/reports|finance\/reports\/(trial-balance|income-statement|cash-flow|vat))$/.test(path.split('?')[0])
}
