import { useContext, useEffect, useState } from 'react'
import { TabContext } from './TabContext'
import { useWorkspace } from '@/store/workspace'

/** Only filter/view preferences belong here; business form values use encrypted drafts. */
export function useViewState<T>(key: string, initial: T | (() => T)) {
  const tab = useContext(TabContext)
  const state = useState<T>(() => {
    const saved = useWorkspace.getState().tabs.find(frame => frame.id === tab?.tabId)?.viewState?.[key]
    return saved !== undefined ? saved as T : typeof initial === 'function' ? (initial as () => T)() : initial
  })
  const serialized = JSON.stringify(state[0])
  useEffect(() => {
    if (tab) {
      const saved = useWorkspace.getState().tabs.find(frame => frame.id === tab.tabId)?.viewState?.[key]
      if (JSON.stringify(saved) !== serialized) useWorkspace.getState().setViewState(tab.tabId, { [key]: state[0] })
    }
  }, [tab?.tabId, key, serialized])
  return state
}
