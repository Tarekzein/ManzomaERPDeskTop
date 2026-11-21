import { SetupGuideBanner } from '@/features/onboarding/SetupGuideBanner'
import { Fragment, Suspense, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import clsx from 'clsx'
import { toast } from 'sonner'
import { ArrowLeft, Bell, Building2, Languages, Lock, LogOut, Moon, PanelLeftClose, PanelLeftOpen, Plus, Search, Sun, UserRound } from 'lucide-react'
import { useWorkspace, type Tab } from '@/store/workspace'
import { can, setting, useCan, useSession } from '@/store/session'
import { nameOf, tr, usePrefs, useT } from '@/store/prefs'
import { commands, isDesktop, platform } from '@/lib/platform'
import { api } from '@/lib/api'
import { queryClient, useApi } from '@/lib/query'
import { date, today } from '@/lib/format'
import { Button, ErrorBox, MenuButton, Spinner } from '@/components/ui'
import { DateRange } from '@/components/DateRange'
import { ReportPeriodContext, hasReportPeriod, initializeReportRange, useReportRange } from './useReportRange'
import { Modal } from '@/components/Dialogs'
import { matchRoute, QUICK_ACTIONS } from './routes'
import { AREAS, allowedView, areaForPath, isRecordPath, type AreaView } from './areas'
import { TabContext } from './TabContext'
import { ErrorBoundary } from './ErrorBoundary'
import { LockScreen } from './LockScreen'
import { CommandPalette } from './CommandPalette'
import { ReturnToGame } from './ReturnToGame'
import { usePrivacy } from '@/store/privacy'

export function Shell() {
  const { tabs, active, showArea, showView, close, pending, resolveGuard } = useWorkspace()
  const phase = useSession(s => s.phase)
  const allowed = useCan()
  const t = useT()
  const companyKey = useWorkspace(state => state.key)
  const [reportRange, setReportRange] = useReportRange()
  useEffect(() => initializeReportRange(companyKey), [companyKey])
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('erp.sidebar') === 'collapsed')
  const current = tabs.find(tab => tab.id === active)
  const areaKey = current?.area ?? areaForPath(current?.path ?? '/dashboard')
  const area = AREAS.find(a => a.key === areaKey)!
  const views = area.views.filter(view => allowedView(view, allowed))
  const parent = tabs.find(tab => tab.id === current?.parentId)
  const split = Boolean(parent && !isRecordPath(parent.path) && /^\/(parties\/view|crm\/leads\/\d|finance\/cheques\/\d|inventory\/card)/.test(current?.path ?? ''))
  const rootPath = current?.path.split('?')[0] ?? '/dashboard'
  const selected = [...views].sort((a, b) => b.path.length - a.path.length).find(view => rootPath === view.path || rootPath.startsWith(view.path + '/'))?.path ?? ''
  const leave = (fn: () => void) => useWorkspace.getState().requestLeave(fn)
  useEffect(() => commands.on(command => {
    if (useSession.getState().phase !== 'ready') return
    // Never act on the workspace while it is concealed behind the privacy gate.
    if (usePrivacy.getState().concealed && usePrivacy.getState().enabled) return
    if (command === 'command-palette') setPaletteOpen(true)
    if (command === 'lock') useSession.getState().lock()
    if (command === 'switch-company') leave(() => { void useSession.getState().close() })
    if (command === 'preferences' || command === 'about') useWorkspace.getState().open(command === 'about' ? '/settings/about' : '/settings/desktop', { origin: 'global' })
    if (command === 'backup-now' && can('backup.manage')) api.post('/backups').then(() => toast.success(tr('تم إنشاء نسخة احتياطية', 'Backup created'))).catch(e => toast.error(e.message))
  }), [])
  useEffect(() => {
    const protect = (event: BeforeUnloadEvent) => {
      if (useWorkspace.getState().tabs.some(tab => tab.dirty)) { event.preventDefault(); event.returnValue = '' }
    }
    window.addEventListener('beforeunload', protect)
    return () => window.removeEventListener('beforeunload', protect)
  }, [])
  useEffect(() => { if (active) void queryClient.invalidateQueries({ refetchType: 'active' }, { cancelRefetch: false }) }, [active])
  useIdleLock()
  useReminders()
  const toggle = () => { localStorage.setItem('erp.sidebar', collapsed ? 'open' : 'collapsed'); setCollapsed(!collapsed) }
  const renderScreen = (tab: Tab, activeScreen: boolean, visible = activeScreen) => {
    const match = matchRoute(tab.path)
    const required = match?.params.section === 'profiles' && tab.path.startsWith('/service/') ? 'service.settings' : match?.params.section === 'reports' && tab.path.startsWith('/service/') ? 'service.reports' : match?.route.permission
    const view = AREAS.flatMap(a => a.views).filter(v => tab.path.split('?')[0] === v.path || tab.path.startsWith(v.path + '/')).sort((a,b) => b.path.length-a.path.length)[0]
    const permitted = (!required || allowed(required)) && (!view || allowedView(view, allowed))
    return <TabContext.Provider value={{ tabId: tab.id, path: tab.path, params: match?.params ?? {}, query: match?.query ?? new URLSearchParams(), active: activeScreen && phase === 'ready', visible: visible && phase === 'ready' }}>
      {!match ? <ErrorBox error={t('الصفحة غير موجودة', 'Page not found')} /> : !permitted ? <ErrorBox error={t('ليس لديك صلاحية لفتح هذه الصفحة.', 'You do not have access to this page.')} /> :
        <ErrorBoundary><Suspense fallback={<Spinner />}><match.route.component key={`${tab.path}:${tab.revision ?? 0}`} /></Suspense></ErrorBoundary>}
    </TabContext.Provider>
  }
  const overlay = current?.related && parent
  return <ReportPeriodContext.Provider value={areaKey === 'reports' && hasReportPeriod(rootPath)}><div className={clsx('connected-shell', collapsed && 'sidebar-compact')}>
    <nav className="sidebar connected-sidebar" inert={phase === 'locked' || undefined} aria-label={t('مساحات العمل', 'Workspaces')}>
      <div className="sidebar-brand"><strong>{nameOf(useSession.getState().info?.company) || 'ManzomaERP'}</strong><Button variant="ghost" icon={collapsed ? PanelLeftOpen : PanelLeftClose} onClick={toggle} aria-label={t('تغيير حجم القائمة', 'Toggle navigation')} /></div>
      <div className="area-links">{AREAS.filter(a => a.views.some(v => allowedView(v, allowed))).map(a => <button key={a.key} className={clsx('area-link', areaKey === a.key && 'active')}
        aria-current={areaKey === a.key ? 'page' : undefined} aria-label={t(a.ar, a.en)} title={t(a.ar, a.en)} onClick={() => {
          const fallback = a.views.find(v => allowedView(v, allowed))!
          showArea(a.key, fallback.path)
        }}><a.icon size={20} /><span><strong>{t(a.ar, a.en)}</strong><small>{t(a.hintAr, a.hintEn)}</small></span>
        {tabs.some(tab => (tab.area ?? areaForPath(tab.path)) === a.key && (tab.dirty || tab.savedDraft)) && <span className="draft-dot" aria-label={t('يوجد عمل غير مكتمل', 'Unfinished work')} />}
      </button>)}</div>
    </nav>
    <div className="connected-main" inert={phase === 'locked' || undefined}>
      <Topbar onSearch={() => setPaletteOpen(true)} />
      <header className="area-toolbar">
        <div className="area-heading"><area.icon size={20} /><h1>{t(area.ar, area.en)}</h1>{current?.parentId && <Button variant="ghost" icon={ArrowLeft} className="workspace-back" onClick={() => close(current.id)}>{t('رجوع', 'Back')}</Button>}</div>
        {views.length > 1 && <AreaTabs views={views} selected={selected} onSelect={path => showView(areaKey, path)} />}
      </header>
      {current?.parentId && <nav className="workspace-breadcrumb" aria-label={t('مسار العمل', 'Breadcrumb')}><span>{t(area.ar, area.en)}</span><span> / </span><button onClick={() => parent && useWorkspace.getState().activate(parent.id)}>{parent?.title || (parent && matchRoute(parent.path)?.route.title(matchRoute(parent.path)!.params)) || t('القائمة', 'List')}</button><span> / </span><strong>{current.title || (current && matchRoute(current.path)?.route.title(matchRoute(current.path)!.params))}</strong></nav>}
      {areaKey === 'reports' && hasReportPeriod(rootPath) && <div className="report-period-bar"><DateRange value={reportRange} onChange={setReportRange} workspaceToolbar /></div>}
      <SetupGuideBanner />
      <main className={clsx('area-content', split && 'with-detail-pane')}>
        {tabs.map(tab => {
          const foreground = tab.id === active && !overlay
          const listPane = split && tab.id === parent?.id
          const behindOverlay = overlay && tab.id === parent?.id
          const visible = foreground || listPane || behindOverlay
          return <div key={tab.id} className={clsx('workspace-screen', foreground && 'foreground', listPane && 'list-pane', behindOverlay && 'foreground')}
            aria-hidden={!visible || undefined} inert={!visible || Boolean(overlay) ? true : undefined}
            style={!visible ? { visibility: 'hidden', contentVisibility: 'hidden', pointerEvents: 'none' } : undefined}>
            {!tab.related && renderScreen(tab, foreground, Boolean(visible))}
          </div>
        })}
      </main>
      <StatusBar />
    </div>
    {overlay && current && <Modal size="xl" title={t('إضافة بدون مغادرة عملك', 'Add without leaving your work')} onClose={() => close(current.id)}>{renderScreen(current, true)}</Modal>}
    {phase === 'locked' && <LockScreen />}
    {pending && <Modal title={t('احتفظ بتعديلاتك', 'Keep your changes')} busy={pending.busy} onClose={() => { void resolveGuard('cancel') }} footer={<>
      <Button onClick={() => { void resolveGuard('cancel') }}>{t('متابعة التعديل', 'Keep editing')}</Button>
      <Button variant="danger" onClick={() => { void resolveGuard('discard') }}>{t('تجاهل التعديلات', 'Discard')}</Button>
      <Button variant="primary" loading={pending.busy} onClick={() => { void resolveGuard('save') }}>{t('حفظ مسودة', 'Save draft')}</Button>
    </>}><p>{t('يوجد عمل لم تحفظه. يمكنك الاحتفاظ بمسودة على هذا الجهاز والعودة إليها لاحقاً، أو متابعة التعديل.', 'You have unfinished work. Save a draft on this device to continue later, or keep editing.')}</p>{pending.error && <ErrorBox error={pending.error} />}</Modal>}
    {paletteOpen && <CommandPalette onClose={() => setPaletteOpen(false)} />}
  </div></ReportPeriodContext.Provider>
}

const GROUP_LABELS: Record<string, [string, string]> = { accounting: ['المحاسبة', 'Accounting'] }

/**
 * Every page of the current workspace as visible tabs (instead of a hidden
 * dropdown): the active page is underlined, groups are separated, the row
 * scrolls on narrow screens and arrow keys move between tabs.
 */
function AreaTabs({ views, selected, onSelect }: { views: AreaView[]; selected: string; onSelect: (path: string) => void }) {
  const t = useT()
  const ref = useRef<HTMLElement>(null)
  useEffect(() => { ref.current?.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }) }, [selected])
  const move = (event: KeyboardEvent<HTMLElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    const tabs = [...(ref.current?.querySelectorAll<HTMLButtonElement>('.area-tab') ?? [])]
    const index = tabs.indexOf(document.activeElement as HTMLButtonElement)
    if (index < 0) return
    event.preventDefault()
    const forward = (event.key === 'ArrowRight') !== (document.dir === 'rtl')
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (forward ? 1 : -1) + tabs.length) % tabs.length
    tabs[next]?.focus()
  }
  return <nav ref={ref} className="area-tabs" aria-label={t('صفحات مساحة العمل', 'Workspace pages')} onKeyDown={move}>
    {views.map((view, index) => {
      const startsGroup = index > 0 && view.group !== views[index - 1].group
      const label = startsGroup && view.group ? GROUP_LABELS[view.group] : undefined
      return <Fragment key={view.path}>
        {startsGroup && <span className="area-tabs-divider" aria-hidden />}
        {label && <span className="area-tabs-group">{t(...label)}</span>}
        <button type="button" className="area-tab" data-path={view.path} aria-current={view.path === selected ? 'page' : undefined} onClick={() => onSelect(view.path)}>{t(view.ar, view.en)}</button>
      </Fragment>
    })}
  </nav>
}

/** Menu accelerators are CmdOrCtrl, so hints follow the platform. */
const isMacPlatform = /Mac/.test(navigator.platform)
const modKey = isMacPlatform ? '⌘' : 'Ctrl '
const switchCompanyHint = isMacPlatform ? '⇧⌘C' : 'Ctrl+Shift+C'

function Topbar({ onSearch }: { onSearch: () => void }) {
  const t = useT()
  const user = useSession((s) => s.user)
  const prefs = usePrefs((s) => s.prefs)
  const update = usePrefs((s) => s.update)
  const operations = useApi<any>(can('service.view') ? '/operations/today' : null, undefined, { refetchInterval: 120_000 })
  const agenda = (operations.data?.service?.overdue ?? 0) + (operations.data?.service?.due_week ?? 0)
  const open = useWorkspace((s) => s.open)
  const allowed = useCan()
  const quickActions = QUICK_ACTIONS.filter(action => !action.permission || allowed(action.permission))
  return (
    <header className="workspace-topbar flex h-[60px] items-center justify-between gap-3 px-5">
      <button className="input workspace-search flex max-w-[500px] flex-1 items-center gap-2 text-start muted" style={{ cursor: 'text' }} onClick={onSearch}>
        <Search size={15} />
        <span className="flex-1 truncate">{t('ابحث عن عميل أو صنف أو شاشة…', 'Search customers, items or screens…')}</span>
        <kbd className="num rounded px-1.5 text-[11px]" style={{ border: '1px solid var(--rule)', background: 'var(--sheet-2)' }}>{modKey}K</kbd>
      </button>
      <div className="flex items-center gap-1">
        <ReturnToGame />
        {quickActions.length > 0 && <MenuButton aria-label={t('جديد', 'New')} className="new-action" icon={Plus} variant="primary" items={quickActions.map(action => ({ label: t(action.ar, action.en), icon: action.icon, onSelect: () => open(action.path, { origin: 'global' }) }))}><span>{t('جديد', 'New')}</span></MenuButton>}
        {can('service.view') && (
          <Button variant="ghost" icon={Bell} onClick={() => open('/service/due')} aria-label={agenda > 0 ? t(`مواعيد الصيانة: ${agenda}`, `Maintenance reminders: ${agenda}`) : t('مواعيد الصيانة', 'Maintenance reminders')} title={t('مواعيد الصيانة', 'Maintenance reminders')} className="relative">
            {agenda > 0 && <span className="num absolute -top-0.5 -end-0.5 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[10px] font-bold text-white" style={{ background: 'var(--red)' }}>{agenda}</span>}
          </Button>
        )}
        <Button className="language-action" variant="ghost" icon={Languages} onClick={() => update({ locale: prefs?.locale === 'ar' ? 'en' : 'ar' })} aria-label={prefs?.locale === 'ar' ? 'English' : 'العربية'} lang={prefs?.locale === 'ar' ? 'en' : 'ar'} title={t('اللغة', 'Language')}>
          <span className="text-[12px]">{prefs?.locale === 'ar' ? 'EN' : 'ع'}</span>
        </Button>
        {/* Named for what a click does, not for the current state. */}
        <Button className="theme-action" variant="ghost" icon={prefs?.theme === 'dark' ? Sun : Moon} onClick={() => update({ theme: prefs?.theme === 'dark' ? 'light' : 'dark' })} aria-label={prefs?.theme === 'dark' ? t('الوضع الفاتح', 'Light mode') : t('الوضع الداكن', 'Dark mode')} title={prefs?.theme === 'dark' ? t('الوضع الفاتح', 'Light mode') : t('الوضع الداكن', 'Dark mode')} />
        <MenuButton
          variant="ghost"
          aria-label={t('حسابي', 'My account')}
          header={<div className="px-2.5 pt-1.5 pb-2 text-[12px] muted">{user?.username} · {user?.roles.join(t('، ', ', '))}</div>}
          items={[
            { label: t('ملفي الشخصي', 'My profile'), icon: UserRound, onSelect: () => open('/settings/profile') },
            { label: prefs?.theme === 'dark' ? t('الوضع الفاتح', 'Light mode') : t('الوضع الداكن', 'Dark mode'), icon: prefs?.theme === 'dark' ? Sun : Moon, onSelect: () => { void update({ theme: prefs?.theme === 'dark' ? 'light' : 'dark' }) } },
            { label: t('قفل الشاشة', 'Lock screen'), icon: Lock, hint: `${modKey}L`, onSelect: () => useSession.getState().lock() },
            { label: t('تبديل الشركة', 'Switch company'), icon: Building2, hint: isDesktop ? switchCompanyHint : undefined, onSelect: () => useWorkspace.getState().requestLeave(() => { void useSession.getState().close() }) },
            null,
            { label: t('تسجيل الخروج', 'Sign out'), icon: LogOut, danger: true, onSelect: () => useWorkspace.getState().requestLeave(() => { void useSession.getState().logout() }) },
          ]}
        >
          <span className="grid h-7 w-7 place-items-center rounded-full text-[12px] font-bold" style={{ background: 'var(--ledger-soft)', color: 'var(--ledger)' }}>{user?.name.slice(0, 1)}</span>
          <span className="max-w-[140px] truncate">{user?.name}</span>
        </MenuButton>
      </div>
    </header>
  )
}

/** Connection, branch and period lock: what the sidebar and top bar don't already say. */
function StatusBar() {
  const t = useT()
  const { profile, user, info, baseUrl } = useSession()
  const [online, setOnline] = useState(true)
  const lockDate = setting<string | null>('accounting.lock_date', null)
  useEffect(() => {
    const check = () => api.get('/system/ping').then(() => setOnline(true)).catch(() => setOnline(false))
    const timer = setInterval(check, 20_000)
    return () => clearInterval(timer)
  }, [])
  return (
    <footer className="statusbar">
      <span title={online ? undefined : t('تعذر الاتصال بالخادم', 'Cannot reach the server')}>
        <span className={clsx('dot', online ? 'dot-ok' : 'dot-bad')} />
        {!online ? t('غير متصل', 'Offline') : profile?.mode === 'local' ? t('كمبيوتر رئيسي', 'Main computer') : profile?.mode === 'lan' ? t('شبكة محلية', 'Local network') : t('خادم أونلاين', 'Online server')}
        {profile?.mode !== 'local' && <span className="num muted">{baseUrl?.replace(/^https?:\/\//, '')}</span>}
      </span>
      {user?.branch && <span>{nameOf(user.branch)}</span>}
      {lockDate && <span title={t('لا يمكن التسجيل قبل هذا التاريخ', 'No posting on or before this date')}>{t('الفترة مقفلة حتى', 'Locked to')} <span className="num">{date(lockDate)}</span></span>}
      <span className="num">{date(today())}</span>
      <span className="ms-auto border-0">{isDesktop ? '' : t('وضع المتصفح', 'Browser mode')} v{info?.version}</span>
    </footer>
  )
}

/** Lock the screen after the company's idle limit. */
function useIdleLock() {
  const minutes = Number(setting('security.idle_lock_minutes', 15)) || 0
  const last = useRef(Date.now())
  useEffect(() => {
    if (!minutes) return
    const bump = () => (last.current = Date.now())
    const events = ['mousemove', 'keydown', 'mousedown', 'wheel']
    events.forEach((e) => window.addEventListener(e, bump, { passive: true }))
    const timer = setInterval(() => {
      if (Date.now() - last.current > minutes * 60_000) useSession.getState().lock()
    }, 30_000)
    return () => {
      events.forEach((e) => window.removeEventListener(e, bump))
      clearInterval(timer)
    }
  }, [minutes])
}

/** Desktop notification when a follow-up's reminder time arrives. */
function useReminders() {
  useEffect(() => {
    if (!can('crm.view')) return
    const seen = new Set<number>(JSON.parse(sessionStorage.getItem('erp.reminded') || '[]'))
    const poll = async () => {
      try {
        const agenda = await api.get('/crm/agenda')
        for (const task of agenda.reminders as any[]) {
          if (seen.has(task.id)) continue
          seen.add(task.id)
          // Concealed (game visible or behind the gate): suppress, and do not
          // queue private reminder text to replay on return. The agenda keeps it.
          if (usePrivacy.getState().enabled && usePrivacy.getState().concealed) continue
          const who = task.party?.name ?? task.lead?.company_name ?? task.lead?.name ?? ''
          void platform.notify(tr('تذكير متابعة', 'Follow-up reminder'), `${task.title}${who ? ' — ' + who : ''}`)
          toast(tr('تذكير متابعة', 'Follow-up reminder'), { description: task.title, action: { label: tr('فتح الأجندة', 'Open agenda'), onClick: () => useWorkspace.getState().open('/crm/agenda') } })
        }
        sessionStorage.setItem('erp.reminded', JSON.stringify([...seen]))
      } catch {
        // offline: try again next round
      }
    }
    void poll()
    const timer = setInterval(poll, 120_000)
    return () => clearInterval(timer)
  }, [])
}

