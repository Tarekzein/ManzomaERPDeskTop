import { createRoot } from 'react-dom/client'
import { useState } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import '@/styles/app.css'
import { Shell } from '@/workspace/Shell'
import { PrintPreviewHost } from '@/features/print/PrintPreviewHost'
import { DialogHost } from '@/components/Dialogs'
import { api, configureApi } from '@/lib/api'
import { queryClient } from '@/lib/query'
import { useSession } from '@/store/session'
import { usePrefs } from '@/store/prefs'
import { navigate, useWorkspace } from '@/store/workspace'
import { AREAS } from '@/workspace/areas'
import { platform } from '@/lib/platform'

function Review() {
  const [ready, setReady] = useState(false)
  Object.assign(window, { workspaceReview: {
    async start(baseUrl: string, username = 'admin') {
      configureApi({ baseUrl, token: null, locale: 'en' })
      const login = await api.post('/auth/login', { username, password: 'spare-parts-test-123', device_name: 'workspace-verification' })
      configureApi({ token: login.token })
      queryClient.clear()
      const lookups = await api.get('/lookups')
      useSession.setState({ phase: 'ready', baseUrl, user: login.user, lookups,
        profile: { id: 'isolated-workspace', name: 'Verification', mode: 'server', serverUrl: baseUrl, createdAt: '' },
        info: { company: { name: 'شركة التحقق', name_en: 'Verification company' }, version: 'test' } })
      await usePrefs.getState().load()
      await usePrefs.getState().update({ locale: 'en', theme: 'light' })
      useWorkspace.getState().init(`isolated-workspace:${login.user.id}`)
      setReady(true)
    },
    api, navigate,
    views: AREAS.flatMap(area => area.views.map(view => ({ area: area.key, path: view.path }))),
    queriesBusy: () => queryClient.isFetching() > 0,
    lock: () => useSession.getState().lock(),
    unlock: (password: string) => useSession.getState().unlock(password),
    area(key: string) { const area = AREAS.find(a => a.key === key)!; const allowed = area.views.find(view => !view.permission || useSession.getState().user?.is_admin || (Array.isArray(view.permission) ? view.permission : [view.permission]).some(permission => useSession.getState().user?.permissions.includes(permission)))!; useWorkspace.getState().showArea(area.key, allowed.path) },
    view: (area: any, path: string) => useWorkspace.getState().showView(area, path),
    state: () => useWorkspace.getState(),
    prefs: (patch: any) => usePrefs.getState().update(patch),
    draft: platform.drafts,
  } })
  return <QueryClientProvider client={queryClient}>{ready && <Shell />}<DialogHost /><PrintPreviewHost /><Toaster /></QueryClientProvider>
}
createRoot(document.getElementById('root')!).render(<Review />)
