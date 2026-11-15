# Desktop and Web Access, Offline-to-Online Conversion, and Easier Setup

Status: Approved planning decisions; implemented behind disabled release flags, with the open items listed in the status section below (10 November 2026).

This document is the implementation handoff for Claude. Implement the capabilities below in the existing application; do not create a separate ERP product or replace existing company data.

## Implementation status — 10 November 2026

Legend: **Done** = implemented and covered by the evidence listed; **Partial** = implemented with a named gap; **Not done** = not implemented or not verified.

### Phase 1 — Runtime capabilities, route reuse, browser authentication — Done

| Item | Status | Where |
| --- | --- | --- |
| Shared company routes for `/api` and `/app/{slug}/api` | Done | `backend/routes/company.php`, `routes/api.php`, `routes/browser.php`, `bootstrap/app.php` |
| SPA fallback that never captures API, asset or `/control` requests | Done | `app/Web/Http/WebAppController.php` (strict CSP, no-store) |
| Company resolved from the validated URL and registry; conflicting `X-Company` rejected | Done | `app/Web/Http/ResolveBrowserCompany.php` |
| Dedicated `company` guard; central, company-bound sessions; HttpOnly, SameSite=Strict, path-scoped, Secure in production; CSRF + same-origin checks | Done | `app/Web/BrowserSessions.php`, `AuthenticateBrowserSession.php`, `config/auth.php` |
| Bootstrap, login, session status, logout endpoints; JSON errors and rate limits for the prefix | Done | `app/Web/Http/BrowserAuthController.php`, `AppServiceProvider` |
| Logout, user disabling and password change invalidate sessions | Done | `AuthController`, `UserController`, credential fingerprint |
| Two explicit license paths (desktop device proof unchanged; browser = session + online-eligible license) | Done | `app/Web/Http/EnforceBrowserLicense.php` |
| Explicit runtime capabilities; browser bridge no longer claims desktop identity or unconditional production licensing | Done | `src/shared/types.ts`, `src/preload/index.ts`, `src/renderer/src/lib/platform.ts` |
| No browser tokens in localStorage/sessionStorage | Done | Browser uses cookies; the development fallback keeps tokens in memory only |

### Phase 2 — Production web build and capability audit — Done (one gap)

| Item | Status | Notes |
| --- | --- | --- |
| Repeatable web build (`npm run build:web` → `backend/public/app-assets`), Electron build unchanged | Done | `desktop/vite.web.config.ts` |
| Production browsers use the current origin only | Done | `openBrowser()` in `store/session.ts` |
| `/app` company-code entry (no tenant directory) and branded `/app/{slug}` login | Done | `features/boot/BrowserEntry.tsx` |
| Printing via browser dialog / "Save as PDF"; printer selection, silent printing, LAN, local backup restore hidden or explained | Done | `PrintPreviewHost`, `printService`, `SettingsPage`, `SystemSections` |
| IndexedDB drafts per company and user, with visible storage-failure warning | Done | `platform.ts`, `useRecoverableDraft.tsx` |
| Unsaved-work protection before logout and page unload; caches cleared when switching accounts | Done | Existing `requestLeave` + `beforeunload`; `queryClient.clear()` on login/logout/switch |
| Server backup download in the browser | Done | Existing backup section downloads via the browser |
| Full route-by-route audit of every workspace screen in a browser | Partial | Settings, printing, backups, drafts, login and setup guide were checked; not every workspace screen was opened in a real browser |

### Phase 3 — Conversion backend — Done

| Item | Status | Where |
| --- | --- | --- |
| Control migration: `company_user_sessions`, `company_migrations`, `control_heartbeats` (additive) | Done | `database/control/2026_11_10_000007_…` |
| Signed-device endpoints: preflight/create, freeze, archive, resumable chunks, import, status/report, commit, cancel | Done | `app/Control/Http/CompanyMigrationController.php` |
| Binding to original company/device/license; operation UUID idempotency | Done | `CompanyMigrationService::assertBound`, `preflight()` |
| Durable worker with central queue and leases; recovery of interrupted workers and commits; 24-hour purge | Done | `erp:company-migrations-work`, `erp:company-migrations-purge`, `deploy/docker-compose.yml` |
| Dedicated SQLite→server transfer (restore/import services still reject cross-engine) | Done | `app/Modules/Core/Services/CompanyTransferService.php` |
| FK ordering, identity counters, decimals, booleans, dates, JSON, Unicode, string lengths; unmapped tables/fields block with a report | Done | Same |
| Attachments rebased into the destination namespace with checksum verification | Done | Same |
| Reconciliation: row counts + content fingerprints per table, relationships, attachments, trial balance, journals, account/party/treasury balances, stock quantity/value, document sequences | Done | `CompanyTransferService::validate()` |
| Commit reuses the allocation, increments revision, refreshes certificate, preserves offline reservation, publishes registry before commit and gates access on commit | Done | `CompanyMigrationService::commit()` |
| Licensing dashboard: status, reconciliation summary, retry, pre-commit cancel; audit in license events and the company audit log | Done | `app/Control/Resources/ConversionResource.php` |
| Real MySQL/MariaDB transfer test | Done | `test_mysql_conversion_uses_an_isolated_server_database` passes on MySQL 9.7 (also signs in through the browser on the converted MySQL company) |
| Real MySQL/MariaDB concurrent-commit test | Done | `test_mysql_concurrent_commits_publish_once`: two processes commit simultaneously; the allocation changes exactly once |
| Fixes found by the MySQL run | Done | JSON compared canonically (MySQL reorders JSON keys); race-safe folder creation for parallel requests/chunks; licensing audit details kept in written order on MySQL (control migration `000008`); `erp:company` now marks provisioned online companies as registered |

### Phase 4 — Desktop conversion wizard and staff reconnection — Partial

| Item | Status | Notes |
| --- | --- | --- |
| Settings → Move company online (admin, main computer; LAN profiles directed to the main computer) | Done | `features/settings/MoveOnline.tsx` |
| Recent password verification, preflight blockers including offline-only license instruction and unsaved work | Done | `ipc.ts` `conversion:start`, `MoveOnline.tsx` |
| Freeze marker outside the DB; read-only backend (`ERP_COMPANY_FROZEN`), automation and LAN sharing stopped, survives restarts | Done | `conversionMarker.ts`, `backend.ts`, `RejectWritesWhileFrozen.php` |
| Snapshot + retained recovery archive; resumable checksummed upload; import polling; commit; reconnect with fresh login; website link and staff instructions | Done | `src/main/companyConversion.ts` |
| Converted marker blocks reopening, backup restore and import of a second writable copy | Done | `ipc.ts` `profiles:open`, `backup:restore`; license assignment blocks new local companies |
| Staff desktop/LAN discovery on next open or license refresh | Done | `licensing.discoverConversion()` |
| End-to-end run of the wizard in the real Electron app against a real license server | **Not done** | Main-process orchestration is typechecked and built, but not exercised end to end (needs an activated device, OS keychain and a multi-company MySQL server) |

### Phase 5 — Setup and onboarding — Partial

| Item | Status | Notes |
| --- | --- | --- |
| Task-based first-use choices (online new, online existing, local new, join main computer, restore) with reasons for unavailable choices and hosting explanation | Done | `CompanyPicker.tsx` |
| Step indicator, inline validation, password confirmation, Back/Cancel, final review; passwords never persisted | Done | `SetupWizard.tsx` |
| "Use an existing online company" accepts a pasted company website link | Done | `ServerDialog.tsx`, `src/shared/companyLink.ts` |
| Browser first use: branded company login only | Done | `BrowserEntry.tsx`, `App.tsx` |
| Business setup guide: role gating, explanations, links to real forms, backend-derived readiness, persistence across desktop/browser/import/conversion | Done | Existing guide; conversion preservation asserted in `CompanyConversionTest` |
| Copyable company website link + staff instructions after online creation/conversion | Done | `CompanyWebsite.tsx`, `MoveOnline.tsx` |
| Restore flow "show contents and compatibility before confirm" | Not done | Existing import dialog unchanged (it validates during import, not before) |
| Separate "verify server and assignment" screen for existing online companies | Partial | Done inside the server dialog's connection test, not as its own step |

### Local test data — Done

`php artisan erp:demo-online [--fresh]` (local only) seeds two online companies, a company moved online through the real conversion pipeline, a failed move for the dashboard, and hybrid / offline-only activation keys. See the operating guide.

### Documentation — Done

README and `docs/operations-guide.md` (bilingual section: web deployment, security model, capability differences, conversion steps, recovery, verified limitations); `backend/.env.example` documents the flags.

### Evidence

**Automated tests**
- Backend PHPUnit (SQLite default): 193 tests, 189 passed, 4 skipped (MySQL-only). On MySQL with all MySQL tests enabled: 193 of 193 passed. New suites: `BrowserAccessTest` (13 tests: tenant isolation, identical user IDs across companies, CSRF/origin, logout/password/disable/idle expiry, roles, suspended/revoked/expired/offline-only licenses, no device consumption, desktop proof still required, control-admin isolation, migrating companies hidden, SPA fallback) and `CompanyConversionTest` (11 tests, two of them MySQL-only: one-company license conversion preserving users, password hashes, roles, IDs, custom fields, files, document sequences, setup progress; dry run; idempotent create/commit; offline-only, staff device, disabled flag, worker and schema blockers; resumable upload and damaged chunks; corrupt archive, retry and cancel; lease recovery; interrupted/lost commit reconciliation; purge; tamper detection; dashboard retry/cancel; frozen company refuses writes).
- Desktop: typecheck clean; Vitest 78 passed (new: browser API mode headers/credentials/CSRF, session-expiry handling, company link parsing); `verify:translations` passed (68 new shared Arabic messages); `verify:ui` 35/35 checks passed; Electron build and web build succeed.

**Real browser checks** (compiled web build served by an isolated backend instance, driven in Chromium)
- Company-code page, branded login (Arabic and English, 390 px and 1280 px, no horizontal overflow), wrong password rejected, sign-in, session resumed after reload, write without CSRF → 419, unknown company explained, logout → subsequent request 401, no auth token in page storage or `document.cookie`.
- A customer created through the desktop `/api` path appeared in the browser and vice versa (same database).
- Settings: company website card (RTL), browser printing explanation, move-online section hidden in the browser.
- Against seeded MySQL companies on the development server: `demo_filters` owner sees the demo data (9 customers/suppliers, 15 sales invoices); `demo_second` rejects the `demo_filters` password and keeps its own session alongside the first company in the same browser; the company converted by the real pipeline opens with its data, trial balance and the conversion audit entry; a technician gets 403 for backups, audit log and financial reports.
- Desktop first-use picker and setup wizard rendered from a temporary fixture: five choices, offline-only reasons, password-mismatch error, review step without the password.

**Database reconciliation** — Verified on SQLite and on MySQL 9.7: the full backend suite (193 tests) passes with `DB_CONNECTION=mysql` and every MySQL-only test enabled, including real transfer + reconciliation and concurrent commits. A tamper test proves mismatches are detected. A demo company was also converted through the real pipeline into MySQL (`php artisan erp:demo-online`) and opened in a browser.

**Native-platform checks** — **Not done**: packaged-desktop regression (`verify:installed`/`verify:onboarding`), a real conversion from an activated main computer, and LAN staff reconnection on real machines.

### Remaining before enabling the flags

1. Run `erp:control-migrate` on each authority, deploy web assets and the `conversion-worker` service.
2. Perform a staged conversion of a copy of a test company with an activated main computer and one LAN staff computer, in Arabic and English, and check the packaged builds.
3. Open every workspace screen in a browser for a final capability audit.
4. Add pre-import contents/compatibility preview to the restore flow.

## 1. Goal and agreed behavior

Online companies must use the same application and company database through either the desktop app or a website. Existing company usernames, passwords, roles, and permissions must work in both.

An offline company administrator may move the company online through a guided, one-time conversion when its license permits online use. Preserve company data and retain the original local files as a recovery archive. After conversion, desktop and browser users work against the server database.

Agreed licensing rules:

- Browser users sign in with company credentials without activating a browser device or consuming desktop device slots.
- Desktop installations retain their device activation requirements.
- Conversion reuses the existing company allocation, including when the license permits only one company.
- An offline-only license must first be changed to hybrid by a licensing administrator. Conversion requires no separate approval afterward.
- No bidirectional synchronization or automatic offline fallback is included.

## 2. Production browser access

### Shared application and deployment

Reuse the existing React renderer, ERP APIs, forms, reports, and permission checks. Do not build a separate ERP interface.

The current browser bridge is a development fallback: it reports licensing as valid, stores bearer tokens in browser storage, and lacks production onboarding. Replace those assumptions for production.

Use the following URL structure on the existing backend origin:

| URL | Purpose |
| --- | --- |
| `/app` | Enter a company code or open a company link |
| `/app/{companySlug}` | Company login and ERP application |
| `/app/{companySlug}/api/*` | Browser requests bound to that company |
| `/app-assets/*` | Compiled browser assets |
| `/control` | Existing licensing administration |

Keep existing desktop `/api/*` endpoints compatible. Extract shared company route definitions so browser and desktop routes invoke the same controllers and services. SPA fallback routes must never capture API, asset, or `/control` requests.

Add a repeatable web build/deployment command. Preserve Electron's existing asset paths and build behavior. Production browser connections must use the current HTTPS origin rather than an editable arbitrary backend URL.

### Authentication, tenancy, and licensing

Introduce a browser session flow:

- Resolve the company from the validated URL and central registry before loading company users.
- Use a dedicated company-user session guard and centrally stored sessions, separate from licensing administrator sessions.
- Scope session cookies by company path and name. Use HttpOnly cookies, Secure in production, SameSite protection, and CSRF validation.
- Bind each session to its company identity. Reject conflicting company headers and cross-company session reuse.
- Support different companies in separate browser tabs without mixing sessions, cached data, or drafts.
- Enforce active company users and current permissions on every request. Logout, account disabling, and password changes must invalidate relevant sessions.
- Do not store browser authentication tokens in localStorage or sessionStorage.

Refactor license enforcement to support two explicitly authenticated paths:

1. Desktop: existing signed device proof and company assignment.
2. Browser: company-bound session plus an active, unexpired license permitting online use.

Browser login/bootstrap endpoints may operate before authentication, but must validate the company and its online eligibility. A missing device signature, client header, or browser user-agent must never grant access.

Add browser bootstrap, login, session-status, and logout endpoints beneath the company API prefix. Update JSON exception handling and rate limiting for that prefix. Provide minimal login branding without exposing a public tenant directory or business records.

### Browser capability support

Add explicit runtime capabilities to the shared platform contract. Correct the browser bridge's current desktop identity and remove unconditional production licensing success.

Audit all existing workspace routes:

- Support normal ERP reads and writes, uploads, CSV import/export, attachments, reports, and server-side backup downloads.
- Use browser printing and the browser's "Save as PDF" facility.
- Show clear alternatives for installed-printer selection, silent printing, local filesystem access, LAN hosting, and native backup restoration.
- Hide unavailable actions or explain their supported alternative; do not leave buttons that produce fake success.
- Support recoverable browser drafts through IndexedDB, scoped by company and user. Surface storage failures and protect unsaved work before explicit logout.
- Clear company caches when switching accounts. Never queue financial transactions silently during a connection failure.

## 3. Guided offline-to-online conversion

### Entry point and authorization

Add **Settings → Company → Move company online** on the main desktop computer.

Require:

- An active company administrator with recent password verification.
- An activated main device owning the local company.
- An active, unexpired online-capable license.
- A healthy destination on the company's existing licensing/server authority.
- A compatible source schema, sufficient server storage, and working migration workers.

LAN clients must be directed to the main computer. An offline-only license must show a specific instruction to request hybrid access from the licensing administrator.

### Durable migration interface

Add a central `company_migrations` record containing the operation UUID, source company/device/license, destination slug, state, upload checksum and progress, validation results, timestamps, lease, and safe failure information.

Provide signed-device endpoints under `/api/licensing/company-migrations` for:

- Preflight and operation creation.
- Resumable chunk upload.
- Validation/import initiation.
- Status and reconciliation report.
- Commit.
- Cancellation before commit.

Bind every operation to the original company, device, and license. Use the operation UUID for idempotency. Repeated requests must return the existing operation instead of creating another company.

Run imports through a durable server worker using a central queue. Persist progress and use leases to recover interrupted workers.

### Conversion sequence

1. **Preflight:** Show the destination, estimated data size, eligibility, blockers, and maintenance explanation. Resolve unsaved editors and unfinished transactions before continuing.
2. **Freeze:** Persist a migration marker outside the company database, stop local automation and LAN writes, and prevent ordinary company writes across restarts. Finish or drain in-flight work before snapshotting.
3. **Backup:** Produce a consistent SQLite snapshot and verified attachment bundle. Retain the original company files, local encryption configuration, and recovery backup.
4. **Upload:** Transfer resumable, checksummed chunks. Default to 4 MiB chunks and the existing 10 GiB archive/expanded-data ceiling; advertise limits during preflight and document matching proxy limits. Keep upload storage private.
5. **Import:** Create a fresh, unpublished MySQL/MariaDB database using trusted application migrations. Import company data through a controlled SQLite-to-server transfer service.
6. **Validate:** Compare source and destination data before offering completion.
7. **Commit:** Publish the validated destination and update the existing company allocation and its device assignments.
8. **Reconnect:** Replace the main desktop's local connection with a server connection, require a fresh company login, and show the website link and staff connection instructions.

Do not implement conversion by changing the company's mode field alone. The existing import/restore services reject cross-engine restoration; add a dedicated transfer service rather than weakening those protections.

### Data preservation

Preserve business IDs and relationships, password hashes, roles, permissions, settings, setup progress, custom fields, published form snapshots, attachments, audit history, document numbers, inventory, accounting, treasury, CRM, and service records.

Do not copy authentication tokens, sessions, cache records, queue internals, or local device secrets. Rebuild derived background work with existing duplicate-prevention rules.

Handle foreign-key ordering, identity counters, decimals, booleans, dates, JSON, and Unicode explicitly. Rebase attachment storage paths into the destination company namespace and verify file checksums. Block unsupported schemas or unmapped business fields with an actionable report.

Never run the normal installer's business seeding over imported data.

### Commit and recovery guarantees

Use these durable states:

`preflight → frozen → uploading → importing → validating → ready_to_commit → committing → committed`

Also support `failed` and `cancelled`, with the failed phase recorded.

- Before commit, the target remains unavailable to normal desktop and browser users.
- Commit preserves the company allocation's identity and updates its online location. It must not allocate a second company.
- Increment the license revision and refresh affected device certificates.
- Preserve existing offline reservation accounting until the last signed expiry.
- Publish the registry entry before the final central commit, but gate access on the committed state. A recovery task must reconcile interrupted publication.
- If the commit response is lost, query the operation status. Keep the source frozen while the outcome is uncertain.
- Before commit, confirmed cancellation may reopen the local company. After commit, do not automatically reactivate the local database or overwrite server changes.
- Keep a persistent converted-company marker so normal opening or backup restoration cannot silently resume a second writable local copy.
- Staff desktop/LAN profiles must discover the conversion on their next connection or license refresh and replace their connection with the online destination.
- Explicitly acknowledge the existing offline-certificate limitation: disconnected certificates cannot be remotely invalidated before expiry. The supported conversion depends on quiescing the main host; do not claim instant revocation of detached copies.

Expose migration status, validation summaries, safe retries, and pre-commit cancellation in the licensing dashboard. Record actions in both appropriate audit histories. Purge temporary uploaded bundles 24 hours after terminal completion; retain the local recovery archive.

## 4. Clearer setup and onboarding

Keep separate, clearly named stages for application access and business readiness.

### Desktop first use

Use task-based choices:

- **Create an online company:** activate device → company details → administrator account → review → create → sign in.
- **Use an existing online company:** activate device → paste company website/link → verify server and assignment → sign in.
- **Create a company on this computer:** activate device → local company details → administrator → review → create → sign in.
- **Join the office's main computer:** activate device → pair using the existing LAN invitation → sign in.
- **Restore an existing company:** activate device → select backup → show contents and compatibility → confirm → import → sign in with existing credentials.

Show only eligible actions, with a clear reason and next step for unavailable choices. Explain that an online company needs an internet connection and that local/LAN operation is a different hosting arrangement.

Provide progress indicators, inline validation, password confirmation, clear Back/Cancel behavior, and a final review before creation. Preserve entered values across ordinary retries, but never persist plaintext passwords.

### Browser first use

Open the company link directly to branded company login. Do not show desktop activation, local company creation, LAN pairing, or backend address configuration.

After login, show the existing business setup guide only when appropriate to the user's role and company progress.

### Business setup guide

Enhance the existing persisted guide rather than replacing it:

- Retain company details, branches/warehouses/team, finance, products/opening stock, optional service setup, and customers.
- Explain why each step matters and link directly to the relevant real forms.
- Determine readiness from saved backend data.
- Preserve completed work and deferred optional steps across desktop, browser, imports, and conversion.
- Keep Arabic/English, RTL/LTR, mobile layouts, keyboard access, and loading/error/retry states consistent.
- Preserve intentional zero values and avoid creating sample business records during normal setup.

Finish online creation and conversion with a copyable company website link and concise instructions for connecting another desktop. Do not automatically send messages or emails.

## 5. Implementation order, acceptance, and rollout

Implement in this order:

1. Shared runtime capabilities, route reuse, and tenant-bound browser authentication.
2. Production web build and complete workspace capability audit.
3. Durable conversion backend, transfer validation, and licensing transition.
4. Desktop conversion wizard and staff reconnection.
5. Unified setup improvements, documentation, and release verification.

Add additive control-schema migrations for browser sessions and migration operations. Keep ordinary desktop APIs, local backup restoration, and existing license certificates compatible.

Release behind `ERP_WEB_ENABLED` and `ERP_COMPANY_CONVERSION_ENABLED`, both initially disabled. Deploy the backend, assets, migrations, and worker first; enable browser access for a test company before enabling conversion. Do not modify production customer data during testing.

Required acceptance evidence:

- The same online user sees a change made in desktop immediately in the browser, and vice versa.
- Existing roles restrict both interfaces identically.
- Browser access works without consuming a desktop slot; desktop proof remains mandatory.
- Cross-company requests, identical user IDs in different companies, CSRF, expired sessions, disabled users, and expired/suspended/revoked licenses are handled correctly.
- Company and licensing administrator sessions remain isolated.
- Conversion succeeds with a one-company license and preserves users, permissions, IDs, custom fields, files, document sequences, and setup progress.
- Reconciliation checks table counts, relationships, attachment checksums, trial balance, journal totals, stock quantities/valuation, receivables, payables, and treasury balances.
- Corrupt archives, unsupported schemas, insufficient storage, interrupted uploads/workers, duplicate requests, lost commit responses, and cancellation do not lose data or create duplicate companies.
- Migration freezes survive application restarts; LAN writes stop; converted profiles do not fall back to local writable data.
- Real MySQL/MariaDB integration tests verify transfer and concurrent commit behavior using isolated databases. SQLite-only tests are insufficient.
- Fresh online creation, local creation, existing-company connection, LAN joining, and backup import pass in Arabic and English, including narrow screens and error recovery.
- Run backend tests, desktop tests/typecheck, translation checks, Electron build, web build, browser workflows, and packaged-desktop regression checks.

Update the README and operating guide with bilingual setup instructions, web deployment requirements, migration recovery steps, capability differences, and verified limitations. Claude's completion report must distinguish automated tests, real browser checks, database reconciliation, and native-platform checks.
