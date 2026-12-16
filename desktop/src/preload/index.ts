import { contextBridge, ipcRenderer } from 'electron'
import type { ConversionState, ErpBridge, MenuCommand, PrivacyState } from '../shared/types'

/**
 * The only door between the web UI and the operating system. Each method is
 * a named IPC call; no generic invoke is exposed.
 */
const api: ErpBridge = {
  isDesktop: true,
  capabilities: {
    runtime: 'desktop', deviceLicensing: true, localCompanies: true, lanHosting: true, printerSelection: true, silentPrinting: true,
    directPdf: true, nativeBackup: true, fileSystemAccess: true, editableServer: true, drafts: 'encrypted-file', companyConversion: true,
  },
  conversion: {
    preflight: () => ipcRenderer.invoke('conversion:preflight'),
    start: (password) => ipcRenderer.invoke('conversion:start', password),
    status: () => ipcRenderer.invoke('conversion:status'),
    commit: () => ipcRenderer.invoke('conversion:commit'),
    cancel: () => ipcRenderer.invoke('conversion:cancel'),
    onProgress: (callback) => {
      const listener = (_: unknown, state: ConversionState) => callback(state)
      ipcRenderer.on('conversion:progress', listener)
      return () => ipcRenderer.removeListener('conversion:progress', listener)
    },
  },
  licensing: {
    status: () => ipcRenderer.invoke('licensing:status'),
    request: () => ipcRenderer.invoke('licensing:request'),
    activate: (server, key) => ipcRenderer.invoke('licensing:activate', server, key),
    import: (contents) => ipcRenderer.invoke('licensing:import', contents),
    refresh: () => ipcRenderer.invoke('licensing:refresh'),
    headers: (method, path) => ipcRenderer.invoke('licensing:headers', method, path),
  },
  app: {
    info: () => ipcRenderer.invoke('app:info'),
    diagnostics: () => ipcRenderer.invoke('app:diagnostics'),
    quit: () => ipcRenderer.invoke('app:quit'),
  },
  profiles: {
    list: () => ipcRenderer.invoke('profiles:list'),
    saveServer: (profile) => ipcRenderer.invoke('profiles:save-server', profile),
    remove: (id) => ipcRenderer.invoke('profiles:remove', id),
    createLocal: (input) => ipcRenderer.invoke('profiles:create-local', input),
    createServer: (input) => ipcRenderer.invoke('profiles:create-server', input),
    importLocal: (name) => ipcRenderer.invoke('profiles:import-local', name),
    open: (id) => ipcRenderer.invoke('profiles:open', id),
    close: () => ipcRenderer.invoke('profiles:close'),
    testServer: (url) => ipcRenderer.invoke('profiles:test-server', url),
    joinLan: invitation => ipcRenderer.invoke('profiles:join-lan', invitation),
    starterStatus: () => ipcRenderer.invoke('profiles:starter-status'),
    starterSetUp: () => ipcRenderer.invoke('profiles:starter-set-up'),
    starterSkip: () => ipcRenderer.invoke('profiles:starter-skip'),
  },
  lan: {
    status: () => ipcRenderer.invoke('lan:status'),
    configure: (enabled, port) => ipcRenderer.invoke('lan:configure',enabled,port),
    invitation: url => ipcRenderer.invoke('lan:invitation',url),
  },
  backend: {
    status: () => ipcRenderer.invoke('backend:status'),
    logs: () => ipcRenderer.invoke('backend:logs'),
  },
  auth: {
    getToken: (profileId) => ipcRenderer.invoke('auth:get-token', profileId),
    setToken: (profileId, token) => ipcRenderer.invoke('auth:set-token', profileId, token),
    clearToken: (profileId) => ipcRenderer.invoke('auth:clear-token', profileId),
  },
  drafts: {
    get: (key) => ipcRenderer.invoke('drafts:get', key),
    set: (key, value) => ipcRenderer.invoke('drafts:set', key, value),
    remove: (key) => ipcRenderer.invoke('drafts:remove', key),
  },
  print: {
    printers: () => ipcRenderer.invoke('print:printers'),
    html: (request) => ipcRenderer.invoke('print:html', request),
    pdf: (request) => ipcRenderer.invoke('print:pdf', request),
  },
  backup: {
    exportTo: () => ipcRenderer.invoke('backup:export'),
    restore: () => ipcRenderer.invoke('backup:restore'),
    openFolder: () => ipcRenderer.invoke('backup:open-folder'),
  },
  prefs: {
    get: () => ipcRenderer.invoke('prefs:get'),
    set: (patch) => ipcRenderer.invoke('prefs:set', patch),
  },
  files: {
    save: (request) => ipcRenderer.invoke('files:save', request),
    openText: (filters) => ipcRenderer.invoke('files:open-text', filters),
  },
  shell: {
    openExternal: (url) => ipcRenderer.invoke('shell:open-external', url),
    openLogs: () => ipcRenderer.invoke('shell:open-logs'),
  },
  notify: (title, body) => ipcRenderer.invoke('notify', title, body),
  onMenu: (callback) => {
    const listener = (_: unknown, command: MenuCommand) => callback(command)
    ipcRenderer.on('menu:command', listener)
    return () => ipcRenderer.removeListener('menu:command', listener)
  },
  onBackendExit: (callback) => {
    const listener = (_: unknown, info: { code: number | null }) => callback(info)
    ipcRenderer.on('backend:exit', listener)
    return () => ipcRenderer.removeListener('backend:exit', listener)
  },
  privacy: {
    state: () => ipcRenderer.invoke('privacy:state'),
    returnToGame: () => ipcRenderer.invoke('privacy:return-to-game'),
    ready: (revision) => ipcRenderer.invoke('privacy:ready', revision),
    unlocked: (revision) => ipcRenderer.invoke('privacy:unlocked', revision),
    onPrepare: (callback) => {
      const listener = (_: unknown, state: PrivacyState) => callback(state)
      ipcRenderer.on('privacy:prepare', listener)
      return () => ipcRenderer.removeListener('privacy:prepare', listener)
    },
    onHide: (callback) => {
      const listener = (_: unknown, state: { revision: number }) => callback(state)
      ipcRenderer.on('privacy:hide', listener)
      return () => ipcRenderer.removeListener('privacy:hide', listener)
    },
    onQuitRequest: (handler) => {
      const listener = (_: unknown, request: { id: number; kind: 'dirty' | 'save' | 'discard' }) => {
        void Promise.resolve()
          .then(() => handler(request.kind))
          .catch(() => false)
          .then((result) => ipcRenderer.invoke('erp:quit-reply', request.id, result === true))
      }
      ipcRenderer.on('erp:quit-request', listener)
      return () => ipcRenderer.removeListener('erp:quit-request', listener)
    },
  },
}

contextBridge.exposeInMainWorld('erp', api)
