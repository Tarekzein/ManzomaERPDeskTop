/**
 * Contract between the Electron main process and the renderer (window.erp).
 * Keep this file free of Node and DOM imports: both sides compile it.
 */

export type ConnectionMode = 'local' | 'server' | 'lan'

export interface CompanyProfile {
  id: string
  name: string
  mode: ConnectionMode
  /** Server mode: base URL of the shared backend, e.g. http://192.168.1.10:8080 */
  serverUrl?: string
  /** Server mode with several companies on one server (X-Company header). */
  company?: string
  hostDeviceId?: string
  tlsFingerprint?: string
  createdAt: string
  lastOpenedAt?: string
}

export interface CreateLocalCompanyInput {
  name: string
  nameEn?: string
  currency: string
  vatRate: number
  taxNumber?: string
  adminName: string
  adminUsername: string
  adminPassword: string
  locale: 'ar' | 'en'
  demo: boolean
}

export interface OpenProfileResult {
  profile: CompanyProfile
  baseUrl: string
  company?: string
}

export type BackendState = 'stopped' | 'starting' | 'running' | 'error'

export interface BackendStatus {
  automation?: { running: boolean; lastSuccess?: string; lastError?: string; lastAttempt?: string }
  profileId: string | null
  state: BackendState
  baseUrl?: string
  error?: string
  pid?: number
}

export interface PrintRequest {
  html: string
  /** Printer name; empty uses the system default. */
  printer?: string
  silent?: boolean
  copies?: number
  paper: 'A4' | 'A5' | 'receipt80' | 'receipt58'
  landscape?: boolean
}

export interface PdfRequest {
  html: string
  paper: PrintRequest['paper']
  landscape?: boolean
  defaultName: string
}

export interface PrinterInfo {
  name: string
  displayName: string
  isDefault: boolean
}

export interface DesktopPreferences {
  locale: 'ar' | 'en'
  theme: 'dark' | 'light' | 'system'
  printers: { receipt?: string; a4?: string }
  silentReceipt: boolean
  receiptCopies: number
  autoBackup: { enabled: boolean; keep: number; onExit: boolean }
  zoom: number
}

export interface BackupEntry {
  file: string
  path: string
  size: number
  created_at: string
}

export interface SaveFileRequest {
  defaultName: string
  content: string
  encoding?: 'utf8' | 'base64'
  filters?: { name: string; extensions: string[] }[]
}

export type MenuCommand =
  | 'switch-company'
  | 'backup-now'
  | 'preferences'
  | 'about'
  | 'lock'
  | 'command-palette'
  | 'new-document'
  | 'print'

/** Commands the game's own native menu forwards to the game renderer. */
export type GameMenuCommand = 'new-round' | 'rules' | 'reset-scores' | 'toggle-sound' | 'about-game'

/** State of the game/ERP privacy transition, owned by the main process. */
export interface PrivacyState {
  /** Monotonic transition id. A completion only counts if it still matches. */
  revision: number
  /** True when authenticated workspace content must stay concealed behind the gate. */
  veil: boolean
}

/** A company shipped inside a customer build, waiting for its first start. */
/** automatic: a single-computer copy licensed without activation, set up without asking. */
export interface StarterStatus { pending: boolean; name?: string; canActivate?: boolean; started?: boolean; automatic?: boolean }

export interface LicenseStatus {
  required: boolean; valid: boolean; error?: string; customerName?: string; expiresAt?: string; portable?: boolean;
  mode?: 'online' | 'offline' | 'hybrid'; offlineSlots?: number; companies?: number; devices?: number; issuer?: string;
  localCompanies?: number; unusedLocalSlots?: number; unconfirmedLocalCompanies?: number;
  lastCompanyConfirmation?: string; companySyncFailed?: boolean;
  assignment?: { id: string; name: string; mode: 'online' | 'offline'; host_device_id?: string | null } | null;
}

/**
 * What the current runtime can do. The UI hides or explains anything that is
 * unavailable instead of offering a button that would fake success.
 */
export interface RuntimeCapabilities {
  runtime: 'desktop' | 'browser'
  /** Activate this device, hold a signed certificate and sign API requests. */
  deviceLicensing: boolean
  /** Create, import or open company files stored on this computer. */
  localCompanies: boolean
  /** Share a local company with office computers, or join one. */
  lanHosting: boolean
  /** Choose installed printers and print silently without a dialog. */
  printerSelection: boolean
  silentPrinting: boolean
  /** Write a PDF file directly; browsers use the print dialog's "Save as PDF". */
  directPdf: boolean
  /** Native backup export/restore of a local company file. */
  nativeBackup: boolean
  /** Choose any local folder or path. Browsers only download and upload files. */
  fileSystemAccess: boolean
  /** The backend address can be edited; production browsers always use their own origin. */
  editableServer: boolean
  /** Where recoverable drafts are kept. */
  drafts: 'encrypted-file' | 'indexeddb' | 'memory'
  /** Convert a local company to an online company (main desktop only). */
  companyConversion: boolean
}

export interface ConversionState {
  operationId: string
  companyId: string
  state: 'preflight' | 'frozen' | 'uploading' | 'importing' | 'validating' | 'ready_to_commit' | 'committing' | 'committed' | 'failed' | 'cancelled'
  phase?: 'freeze' | 'backup' | 'upload' | 'import' | 'validate' | 'commit' | 'reconnect'
  progress?: { uploadedBytes?: number; totalBytes?: number; tables?: number; tablesDone?: number; message?: string }
  validation?: { ok: boolean; checks: { key: string; ok: boolean; source?: string | number; destination?: string | number; detail?: string }[] } | null
  destination?: { slug: string; url: string; serverUrl: string }
  failure?: { phase?: string; code?: string; message?: string } | null
  archivePath?: string
  updatedAt: string
}

export interface ConversionPreflight {
  ok: boolean
  destination?: { slug: string; url: string; serverUrl: string }
  estimatedBytes?: number
  limits?: { chunkBytes: number; maxBytes: number }
  blockers: { code: string; message: string }[]
  unsavedWork?: boolean
}

export interface ErpBridge {
  capabilities: RuntimeCapabilities
  conversion: {
    preflight(): Promise<ConversionPreflight>
    start(password: string): Promise<ConversionState>
    status(): Promise<ConversionState | null>
    commit(): Promise<ConversionState>
    cancel(): Promise<ConversionState | null>
    onProgress(callback: (state: ConversionState) => void): () => void
  }
  licensing: {
    status(): Promise<LicenseStatus>
    request(): Promise<string>
    activate(server: string, key: string): Promise<LicenseStatus>
    import(contents: string): Promise<LicenseStatus>
    refresh(): Promise<LicenseStatus>
    headers(method: string, path: string): Promise<Record<string, string>>
  }
  isDesktop: boolean
  app: {
    info(): Promise<{ version: string; platform: string; isDev: boolean; userData: string; electron: string }>
    diagnostics(): Promise<Record<string, unknown>>
    quit(): Promise<void>
  }
  profiles: {
    list(): Promise<CompanyProfile[]>
    saveServer(profile: Omit<CompanyProfile, 'createdAt' | 'mode' | 'id'> & { id?: string }): Promise<CompanyProfile>
    remove(id: string): Promise<void>
    createLocal(input: CreateLocalCompanyInput): Promise<CompanyProfile>
    createServer(input: CreateLocalCompanyInput): Promise<CompanyProfile>
    importLocal(name: string): Promise<CompanyProfile | null>
    open(id: string): Promise<OpenProfileResult>
    close(): Promise<void>
    testServer(url: string): Promise<{ ok: boolean; message?: string; companies?: { slug: string; name: string }[] }>
    joinLan(invitation: string): Promise<CompanyProfile>
    starterStatus(): Promise<StarterStatus>
    starterSetUp(): Promise<CompanyProfile>
    starterSkip(): Promise<void>
  }
  lan: {
    status(): Promise<{ enabled: boolean; urls: string[]; port: number }>
    configure(enabled: boolean, port: number): Promise<{ enabled: boolean; urls: string[]; port: number }>
    invitation(url: string): Promise<string>
  }
  backend: {
    status(): Promise<BackendStatus>
    logs(): Promise<string>
  }
  auth: {
    getToken(profileId: string): Promise<string | null>
    setToken(profileId: string, token: string): Promise<void>
    clearToken(profileId: string): Promise<void>
  }
  drafts: {
    get(key: string): Promise<unknown | null>
    set(key: string, value: unknown): Promise<{ persisted: boolean }>
    remove(key: string): Promise<void>
  }
  print: {
    printers(): Promise<PrinterInfo[]>
    html(request: PrintRequest): Promise<{ ok: boolean; error?: string }>
    pdf(request: PdfRequest): Promise<{ ok: boolean; path?: string; error?: string }>
  }
  backup: {
    exportTo(): Promise<{ ok: boolean; path?: string; error?: string }>
    restore(): Promise<{ ok: boolean; error?: string }>
    openFolder(): Promise<void>
  }
  prefs: {
    get(): Promise<DesktopPreferences>
    set(patch: Partial<DesktopPreferences>): Promise<DesktopPreferences>
  }
  files: {
    save(request: SaveFileRequest): Promise<{ ok: boolean; path?: string }>
    openText(filters?: { name: string; extensions: string[] }[]): Promise<{ ok: boolean; name?: string; content?: string }>
  }
  shell: {
    openExternal(url: string): Promise<void>
    openLogs(): Promise<void>
  }
  notify(title: string, body: string): Promise<void>
  onMenu(callback: (command: MenuCommand) => void): () => void
  onBackendExit(callback: (info: { code: number | null }) => void): () => void
  /**
   * Game/ERP privacy switching, owned by the main process. The renderer reads the
   * current state on mount (so it cannot miss a preparation sent first), hides the
   * workspace behind the gate on request, and acknowledges each transition revision.
   */
  privacy: {
    state(): Promise<PrivacyState>
    /** Request the main process hide the ERP and show the game. */
    returnToGame(): Promise<void>
    /** The protected screen for this revision is committed and safe to show. */
    ready(revision: number): Promise<void>
    /** The workspace has been unlocked for this revision (password verified). */
    unlocked(revision: number): Promise<void>
    onPrepare(callback: (state: PrivacyState) => void): () => void
    onHide(callback: (state: { revision: number }) => void): () => void
    /**
     * Application quit questions about unfinished work: 'dirty' asks whether any
     * exists; 'save'/'discard' resolve it. The handler returns true on success.
     */
    onQuitRequest(handler: (kind: 'dirty' | 'save' | 'discard') => Promise<boolean>): () => void
  }
}

/**
 * The game window's narrow bridge (window.arcade). It carries no ERP access:
 * no tokens, licensing, company data, database paths or general IPC — only the
 * initial locale and the game's own menu commands.
 */
export interface ArcadeBridge {
  isArcade: true
  /** The saved desktop locale, read once so first use follows it. */
  locale: 'ar' | 'en'
  platform: string
  onMenu(callback: (command: GameMenuCommand) => void): () => void
  /** A generic, content-free notice (e.g. "please try again"). Never carries ERP details. */
  onNotice(callback: (notice: 'retry') => void): () => void
}
