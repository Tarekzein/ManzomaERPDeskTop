import { create } from 'zustand'

const KEY = 'erp.advanced'
const read = () => { try { return localStorage.getItem(KEY) === '1' } catch { return false } }

/**
 * The daily screens are the default. Accounting, cheques, orders and setup
 * tables stay available behind one switch in Settings, remembered per device.
 * This only tidies the interface: permissions are decided elsewhere.
 */
export const useSimple = create<{ advanced: boolean; setAdvanced(value: boolean): void }>((set) => ({
  advanced: read(),
  setAdvanced(advanced) {
    try { localStorage.setItem(KEY, advanced ? '1' : '0') } catch { /* Kept for this session only. */ }
    set({ advanced })
  },
}))

export const useAdvanced = () => useSimple((state) => state.advanced)
