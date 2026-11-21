# XO Arcade: Game Launch and Private ERP Access

**Status:** Implemented 15 November 2026. Verified on Intel macOS (source, built app and packaged
app); Windows, Apple Silicon and Linux runtime checks are still pending — see
[§9 Implementation record](#9-implementation-record-15-november-2026).

**Date:** 15 November 2026

**Implementer:** Claude, working in this repository.

Implement this feature end to end in the existing desktop application, including the playable game, privacy switching, branding, packaging, and verification. Do not stop at another plan or a visual mockup. The decisions below are already settled with the user.

## 1. Agreed product behavior

| Decision | Required behavior |
| --- | --- |
| Public application name | **XO Arcade** |
| Game | Complete offline tic-tac-toe, with computer and local two-player modes |
| Every fresh launch | Open the game, regardless of the previous visible mode |
| Secret switch on macOS | **Cmd + Shift + O** |
| Secret switch on Windows/Linux | **Ctrl + Shift + O** |
| Shortcut scope | Works while an application window is focused; no system-wide shortcut |
| Return from the game | Require the existing ERP account password before showing an authenticated workspace |
| Operating-system branding | Keep the game name and icon in both modes |
| Automatic concealment | Hide and lock the ERP on minimize, computer lock, or sleep |
| Ordinary focus loss | Switching to another app alone does not conceal the ERP |
| Browser ERP | Keep its existing entry, authentication, branding, and behavior |

The game must contain no visible ERP entry button, secret-shortcut hint, company information, activation requirement, or ERP reference in its help or menus. Provide a visible **Return to game / العودة إلى اللعبة** control throughout the desktop ERP, including activation, company selection, login, password verification, and normal workspaces.

This is concealment of normal desktop presentation. Do not describe it as protection against operating-system inspection, a local administrator, or inspection of installed files. Internal application identifiers and the existing data folder remain discoverable.

## 2. Repository starting points

Inspect the current source before editing. These are integration points, not instructions to replace existing subsystems.

| Area | Existing source and relevant behavior |
| --- | --- |
| Startup and lifecycle | `desktop/src/main/index.ts`: single ERP window, single-instance handling, Dock icon, explicit user-data path, shutdown backups |
| Native menus | `desktop/src/main/menu.ts`: **CmdOrCtrl+Shift+O currently means Switch company** |
| IPC and preload | `desktop/src/main/ipc.ts`, `desktop/src/preload/index.ts`, `desktop/src/shared/types.ts`: named bridge methods and privileged operations |
| Identity and storage | `desktop/src/shared/brand.ts`, `desktop/src/main/paths.ts`, `desktop/src/main/store.ts` |
| Renderer entry and boot | `desktop/src/renderer/src/main.tsx`, `desktop/src/renderer/src/App.tsx`, `features/boot/` |
| Session and password check | `desktop/src/renderer/src/store/session.ts`: `lock()`, `unlock()`, remembered tokens, and existing `/auth/verify-password` request |
| Mounted work and drafts | `desktop/src/renderer/src/workspace/Shell.tsx`, `workspace/LockScreen.tsx`, `store/workspace.ts`, `workspace/draftRegistry.ts` |
| Potential information exposure | `components/Dialogs.tsx`, `components/SearchSelect.tsx` portals, `features/print/PrintPreviewHost.tsx`, `desktop/src/main/printing.ts`, IPC notifications |
| Desktop and web builds | `desktop/electron.vite.config.ts`, `desktop/vite.web.config.ts` |
| Packaging | `desktop/package.json`, `desktop/electron-builder.yml`, `desktop/resources/icon.png`, `desktop/scripts/` |
| Release automation | `.github/workflows/release.yml` and existing distribution/installed verification scripts |

Keep these identities stable:

- Application ID / Windows AppUserModelID: `com.manzomatech.erp.desktop`.
- Default data directory: the existing `manzoma-erp-desktop` folder under the OS app-data directory.
- Explicit absolute `--user-data-dir` support for isolated testing.
- Existing licensing identity, issuer trust, company assignment, encryption keys, tokens, databases, backups, and recoverable drafts.

Do not reset a real profile, rotate issuer keys, recreate company data, or change backend tenancy to implement this feature. Preserve the existing one-company-per-device rules and local/server/LAN capabilities.

## 3. Desktop architecture and switching

### Separate presentation surfaces

Use two Electron windows controlled by a single main-process coordinator:

- A game window created at launch, with its own renderer entry, minimal preload, and persistent game-only session partition.
- An ERP window created lazily on the first secret reveal, using the existing ERP renderer and backend integration.
- At most one of these windows is visible at a time. Hidden ERP windows must not remain as selectable taskbar windows.
- Both windows always use the XO Arcade native title and icon. Prevent renderer title updates from putting a company name into a desktop window title.
- Keep both renderers mounted after creation. Switching must preserve the current match and ERP edits without navigating away, signing out, closing the company, or remounting editors.

Game launch may read basic display preferences, but must not initialize an ERP login, perform licensing calls, open a company, or start PHP. After a company has been opened, hiding the ERP must keep its backend, transactions, backups, and enabled LAN hosting operational.

Configure explicit game/ERP renderer and preload build inputs. Preserve the existing production browser build and its current entry point.

### Shortcut and menus

- Handle the secret combination through main-process keyboard input for both application windows, before page handlers or menus consume it.
- Match the physical `KeyO` with Shift and the platform modifier so the combination works with Arabic keyboard layouts. Reject extra Alt modifiers and ignore key repeats/composition events.
- Move **Switch company** to **CmdOrCtrl + Shift + C**, updating applicable ERP hints.
- The secret shortcut switches in both directions, including during ERP activation, login, a modal, or password entry.
- Maintain separate native menus for the visible mode. The game menu must not expose business commands, ERP folders, or ERP About information.
- Locale changes or asynchronous ERP preference updates must not reinstall the ERP menu while the game is visible.

### Transition protocol and password verification

The main process owns visibility and a monotonically increasing transition revision. Add explicit typed privacy state, preparation, readiness, and hide operations to the ERP bridge. Include a bootstrap state read so a renderer cannot miss preparation sent before its event listener mounts. Clean up all subscriptions.

Required transition sequence:

1. **ERP to game:** hide the native ERP window immediately, invalidate older transitions, require password verification for the next authenticated reveal, and notify its renderer to lock. Show the already-loaded game for a manual switch.
2. **Game to ERP:** keep the game visible while the ERP boots or prepares its protected screen. The renderer must acknowledge the current revision only after its safe visible content has been committed.
3. **Existing authenticated or remembered session:** show a generic, opaque password screen. Keep workspace content, dialogs, search popovers, print previews, and toasts concealed and inaccessible to keyboard navigation and assistive technology until verification succeeds.
4. **No authenticated session:** retain normal activation, company selection, and account login. A normal fresh login satisfies password entry; do not add a second privacy PIN.
5. **Successful password check:** use the existing backend verification endpoint, then reveal the preserved workspace only if the verification still belongs to the current privacy revision.
6. **Failure, expired session, or unavailable server:** keep content concealed and provide a localized error/retry or normal sign-in path. Never fall back to an unlocked workspace.

Apply the revision guard to asynchronous remembered-session restoration, login, and unlock completion. Hiding during any of these operations must not allow a late success to expose content. Clear password fields on hide and after submission; never persist them.

Use a dedicated opaque privacy gate rather than relying only on the current modal backdrop. An existing dialog or portal must not appear above it. Keep the underlying editors mounted and inert while locked.

### Automatic concealment and recovery

- On ERP minimize, switch the internal mode to game without showing a replacement foreground window. Restoring the application must show the game.
- On computer lock or suspend, conceal immediately without stealing focus. Unlock/resume must not reveal the ERP automatically.
- Use Electron's supported power-monitor events. `lock-screen` is provided on macOS/Windows; document Linux lock-event limitations rather than claiming unverified support. Minimize and available suspend handling still apply on Linux.
- A second application launch focuses/restores the current permitted presentation; it must not reveal a concealed ERP.
- Reloading or losing the ERP renderer returns to game mode and requires a fresh protected preparation. A failed or unresponsive preparation leaves the game usable with a generic retry message, not ERP diagnostics.
- macOS app activation with no visible window returns to the game. Remove assumptions that all `BrowserWindow` instances are user-facing; printing also creates hidden windows.

### IPC, notifications, and native surfaces

- The game must not receive `window.erp`, company tokens, license details, database paths, or general-purpose IPC access. Its narrow bridge may read the initial locale and receive game menu commands only.
- Restrict existing privileged ERP IPC handlers to the registered ERP window's main frame, in addition to their existing input, licensing, and permission checks. Keep game storage in its separate session partition.
- Retain sandboxing, context isolation, disabled Node integration, certificate pinning, permission controls, and navigation restrictions. Restrict each window to its intended entry; do not allow game navigation into the ERP entry.
- Suppress native ERP notifications in game mode and while privacy-locked. Do not replay a backlog of private notification bodies on return.
- Block new ERP file/print dialogs and external-file/browser openings while concealed. Check the current mode again after asynchronous work before automatically opening a PDF or other output.
- Account for already-open native dialogs during hide/lock. Ensure app-owned dialog/preview surfaces are concealed with their parent where supported; record any OS-managed dialog limitation observed during native testing.
- Let already-started business operations finish safely. Switching modes must not submit, cancel, duplicate, or roll back a transaction by itself.

### Closing and quitting

Treat the windows as one application. Closing either visible window requests the same application-wide quit flow, rather than leaving an inaccessible hidden process.

If there is unfinished ERP work, use a game-branded, generic **Save drafts / Discard / Cancel** prompt without company names, amounts, or document details. Reuse the existing workspace guard and draft registry, including nested supporting forms. Do not bring the ERP forward to ask this question. Saving failures or unsupported draft saving cancel shutdown and keep the work available; the user can reveal the ERP to resolve it. Cancel restores the previous permitted presentation.

After a successful quit decision, retain existing on-exit backups and backend cleanup. Reset any quit-in-progress latch if the user cancels. Avoid duplicate shutdown or backup execution from the two window lifecycle events.

## 4. Complete tic-tac-toe game

Build a polished playable game, not a decorative board or a route that immediately demands ERP activation.

### Rules and modes

- Standard 3 by 3 board; X goes first; alternate legal turns; detect all eight winning lines and draws.
- **Vs computer:** choose human X or O; if human O, the computer opens as X.
- **Local two players:** two people share the keyboard/mouse, playing X and O.
- **Easy:** choose a random legal move.
- **Normal:** take an immediate win; otherwise block an immediate human win; otherwise choose a random legal move.
- **Hard:** use optimal minimax play. It must be impossible to beat through legal play, for either human symbol.
- Show whose turn it is, a brief computer-thinking state, the result, and the winning line. Disable input while the computer is thinking, after the round ends, and on occupied cells.
- Provide new round/rematch, mode/difficulty/symbol selection, rules/help, and confirmed score reset. Confirm replacement of an unfinished round when a user changes its settings or starts over.
- Cancel stale AI timers when restarting, changing settings, or hiding the game. Resume its pending turn safely when the game becomes visible; never apply two computer moves.

### Persistence and presentation

- Defaults: computer mode, Normal difficulty, human X, sound muted.
- Persist current match, settings, and genuine scores in versioned game-only storage. Validate restored data and reset only invalid game state; never touch ERP storage as a recovery action.
- Track computer wins/losses/draws per difficulty and human symbol, and local X wins/O wins/draws. Count a finished round once, including after restart or reload.
- First-use language follows the saved desktop locale; thereafter provide a saved game-only Arabic/English language selector. Changing it must not mutate company settings.
- Use an attractive dark arcade design with cyan X and warm coral O accents. Include accessible contrast, visible focus, meaningful cell labels, live turn/result announcements, and reduced-motion support.
- Make the board playable with keyboard and pointer: arrow-key cell navigation, Enter/Space to play, and normal Tab navigation for controls. Display the board consistently in both text directions.
- Support a compact desktop game window down to 720 by 600 pixels and an internal 390-pixel layout for responsive verification. Retain the ERP's existing minimum usable window dimensions separately.
- Provide a sound toggle using local assets or synthesized effects; initialize audio after user interaction. No network dependency, online multiplayer, analytics, ads, or external account is required.

## 5. Branding, installation, and compatibility

- Introduce a distinct arcade presentation identity rather than replacing every occurrence of the ERP's internal `BRAND`. Business documents and the browser ERP retain their existing identity.
- Use **XO Arcade** for native application/menu titles, Dock/taskbar, launchers, shortcuts, executable/product display names, installer metadata, game About, and desktop HTML titles.
- Create a matching X/O board icon from an editable vector source. Generate the canonical 1024-pixel PNG plus the platform sizes/formats needed for macOS, Windows, and Linux. Verify small taskbar sizes as well as large previews.
- Keep the canonical runtime PNG location at `desktop/resources/icon.png`, including the development macOS Dock path. Ensure all generated icon assets are actually included or consumed by packaging.
- Update game categories in macOS/Linux packaging. Keep the existing publisher and copyright information truthful.
- Use installer filenames `XO-Arcade-Setup-${version}.exe` and `XO-Arcade-${version}-${arch}` with each platform's existing extension. Keep the existing platform/architecture targets and signing pipeline.
- Keep the private npm package name stable unless tooling requires otherwise. The public `productName` and executable/display metadata must use the game name.
- Update the DMG creation, package preparation, onboarding defaults, installed verification paths, checksums, and documentation that currently hard-code ManzomaERP bundle/executable names.
- Verify Windows upgrade recognition with the preserved app ID, and remove only obsolete shortcuts owned by the old installation if necessary. Never remove unrelated files.
- Explain how to replace the old macOS application bundle so both names are not left installed. Removing an obsolete application bundle must not remove the shared user-data folder.
- Do not publish or claim production signing/notarization solely because unsigned or ad-hoc test packages build successfully.

## 6. Suggested implementation order

1. Add the main-process mode coordinator, separate entries/preloads, sender validation, and protected reveal protocol. Prove that first launch shows only the game surface.
2. Integrate password verification, session-race protection, all-screen Return to game, automatic concealment, safe menus, and notification/native-surface gating.
3. Implement and verify game rules, computer play, persistence, bilingual UI, keyboard interaction, and polished presentation.
4. Apply runtime/package branding and icons, preserve upgrade identities, and update affected helper scripts and documentation.
5. Run regression checks and isolated native acceptance. Fix failures before reporting completion; document any check that cannot run on the available platform.

Do not enable a development-only shortcut bypass or weaken activation for acceptance. Update automation to observe the game first, send the real shortcut, then select the ERP target by its known URL/window identity. Existing scripts that select the first DevTools page will otherwise attach to the game incorrectly.

## 7. Acceptance checks

| Scenario | Expected result |
| --- | --- |
| Fresh unlicensed profile, internet disconnected | Playable game appears; no activation/login flash, company API request, or PHP startup |
| Restart after quitting in ERP mode | Game opens with game branding; ERP stays concealed |
| Secret shortcut in either window, including Arabic layout | Exactly one transition per press; no Switch company side effect |
| Repeated/rapid switching while loading or verifying a password | Older completions cannot reveal company content |
| Existing remembered token | Password required before any authenticated workspace is displayed |
| Wrong password, expired session, or offline server | Localized recovery; content remains concealed |
| Dirty invoice plus nested form | Values, tabs, dirty protection, and recoverable drafts survive hide/unlock |
| Open search dropdown, modal, toast, or print preview | No private surface appears in the game or above the password gate |
| Reminder or delayed PDF completion while hidden | No private notification or automatically opened output |
| Minimize, restore, computer lock, suspend/resume | Restore/resume stays in game mode; no focus stealing during concealment |
| Ordinary Alt/Cmd+Tab away and back | ERP remains in its current visible mode, as agreed |
| Second launch, renderer reload/failure, macOS activation | No concealed workspace is revealed through lifecycle recovery |
| Quit with dirty work; save failure; Cancel | Generic prompt; work retained on failure/cancel; successful save uses encrypted draft path |
| Active local/LAN company hidden behind game | Existing host/backend remains available; no data migration or duplicate posting |
| All game wins, draws, occupied cells, and post-result clicks | Correct rules, one result/score update, no illegal moves |
| Hard computer for either human symbol | Exhaustive reachable human choices cannot produce a human win |
| Restart or switch during computer thinking | One valid resumed computer turn; no stale move or duplicate score |
| Arabic/English, keyboard-only, compact and wide layouts | Readable layout, correct direction, accessible focus and announcements |
| Installed package and upgrade | XO Arcade name/icon throughout native surfaces; original company/license data still opens |
| Production browser build | Existing ERP entry/login/branding works; no arcade window or desktop privacy dependency |

Use meaningful automated tests for the pure game engine, persistence validation, transition revision handling, sender rejection, session races, and affected lifecycle behavior. Add real Electron checks for visibility, menus, password gating, and data preservation; mocks alone do not prove concealment.

Run relevant existing checks from `desktop/`:

```bash
npm run typecheck
npm run verify:translations
npm test
npm run build
npm run build:web
npm run verify:ui
```

Then build and verify isolated packages on supported hosts:

```bash
# On macOS: Windows x64 plus Intel/Apple Silicon Mac test packages.
npm run dist:all -- --test

# On a supported Linux build host.
npm run dist:linux -- --test

# On Intel macOS, after the updated bundle has been built.
npm run verify:installed -- "dist/mac/XO Arcade.app"
```

Use `dist/mac-arm64/XO Arcade.app` on Apple Silicon and the updated installed executable path on Windows. Adapt existing installed/onboarding tests to the real game-first flow, keeping all test users, issuers, profiles, and company databases isolated.

If Node/npm are missing from the shell PATH on this workstation, the installed Node directory is `/Users/user/.nvm/versions/node/v24.18.0/bin`.

Record native Windows, Apple Silicon, Linux, OS-lock behavior, installer upgrade, and physical LAN/printer checks as verified only when actually exercised on those platforms/devices. A cross-built package or Intel Mac simulation is not equivalent evidence.

## 8. Completion report

When implementation is complete, update this document with actual status and evidence, and give the user:

- A concise explanation of the game-first experience, secret shortcut, Return to game control, and password behavior.
- The changed implementation areas, generated icon assets, and available package paths.
- The checks performed, with accurate pass/fail/skipped results and native platforms exercised.
- Any remaining platform or native-dialog limitation, plus the exact unverified acceptance work.

Do not mark this feature complete merely because the board renders, the app compiles, or an installer was produced. The required outcome is the working game, protected ERP switching with preserved work, correct native branding, and verified application lifecycle behavior.

## 9. Implementation record (15 November 2026)

### What was built

| Area | Implementation |
| --- | --- |
| Switching controller | `desktop/src/main/transition.ts` (pure, unit-tested revision/visibility protocol) and `desktop/src/main/presentation.ts` (windows, shortcut, menus, lifecycle, quit). The game window is created at launch; the ERP window on first reveal. |
| Secret shortcut | `before-input-event` on both windows; physical `KeyO` + Shift + Cmd (macOS) / Ctrl (others); rejects Alt, the other platform modifier, key repeats and IME composition. Switch company moved to Cmd/Ctrl+Shift+C. |
| Reveal protocol | The game stays visible until the ERP acknowledges the current revision (`privacy:ready`); a bootstrap `privacy:state` read covers a newly created window. The ERP is shown transparent and made opaque only after two fresh frames, so a stale workspace frame cannot flash (opacity is unsupported on Linux, where it is shown directly). A later hide invalidates late acknowledgements and unlocks. |
| Password gate | `desktop/src/renderer/src/workspace/PrivacyGate.tsx` + `store/privacy.ts`. Opaque, generic, above every surface; the rest of the document is `inert`/`aria-hidden` (including portals that appear later). Remembered sessions always stop at the gate; a fresh, uninterrupted login counts as the password; logins/unlocks that straddle a hide stay concealed. An expired session (also from the idle lock) offers the normal sign-in path. |
| Return to game | `workspace/ReturnToGame.tsx` on activation, company choice, login, gate, lock screen and the workspace top bar. |
| Concealment | Minimize, `lock-screen` (macOS/Windows) and `suspend` hide without stealing focus; restore/resume show the game. Reload or renderer loss returns to the game; a crashed renderer is recreated on the next reveal. An ERP window shown outside a sanctioned reveal (e.g. a stray Dock/taskbar restore) is immediately re-concealed. |
| Isolation | Game: separate `persist:arcade` partition, no permissions, a receive-only `window.arcade` bridge (`src/preload/game.ts`) with no invoke channel; locale passed as a launch argument. Every privileged ERP IPC handler rejects anything but the ERP window's main frame. |
| Native surfaces | Notifications, file/print/backup dialogs, folder/external opening are refused unless the ERP is visible and unlocked; PDF opening and backup export re-check after their async work. Silent receipt printing (a background business operation) still completes. Toasts are not rendered while concealed and visible ones are dismissed on hide; reminders arriving meanwhile are not replayed. Menu commands are ignored behind the gate. Password fields clear on hide and after submission. |
| Quit | Closing either window runs one quit flow. Unfinished work → game-branded *Save drafts / Discard / Cancel* (no details) parented to the visible window; uses the existing draft registry (nested forms included); a failed or unsupported save cancels quitting. Existing exit backup and backend cleanup run once afterwards. |
| Game | `desktop/src/renderer/game/`: engine (exhaustively verified unbeatable Hard), versioned game-only persistence, token-guarded computer turns (no stale or double moves across restart, settings change, hide or reload), Arabic/English, keyboard grid navigation (board never mirrors), live announcements, reduced motion, sound off by default (synthesized, no assets). |
| Branding | Public name **XO Arcade** (`ARCADE` in `src/shared/brand.ts`; `BRAND` still names the business software and browser ERP). App ID `com.manzomatech.erp.desktop`, data folder `manzoma-erp-desktop`, licensing, keys and backend identity unchanged. |
| Icons | Editable sources `resources/icon.svg` and `resources/icon-small.svg` (≤64px). `npm run generate:icons` renders exact sizes with Chromium and writes `icon.png` (1024, macOS grid), `icon.icns` (validated with `iconutil`), `icon.ico` (16–256) and `icons/` (Linux 16–1024); all are referenced by `electron-builder.yml`. |
| Packaging/docs | Installers `XO-Arcade-Setup-${version}.exe` and `XO-Arcade-${version}-${arch}.*`; NSIS shortcut/uninstall names, game categories, Linux desktop entry. Updated `create-test-dmg`, `package-desktop`, `verify-onboarding`, `verify-installed` (game-first, real shortcut, gate-aware) and the README, including replacing the old macOS bundle. |

### Verification performed (Intel Mac, macOS 26, Electron 45)

| Check | Result |
| --- | --- |
| `npm run typecheck` | Passed |
| `npm run verify:translations` | Passed (375 shared Arabic messages) |
| `npm test` | **153 passed / 19 files** — includes game rules, exhaustive Hard unbeatability for both symbols, persistence validation, interrupted computer turns, transition revisions, renderer privacy races, shortcut matching (incl. Arabic layout), window entry restriction, quit-time draft settling |
| `npm run build` / `npm run build:web` | Passed. Browser output keeps `<title>ManzomaERP</title>`, contains only `index.html` and no game code |
| Built output isolation | Game page loads only its chunk + shared React; game preload is CommonJS with only `game:menu`/`game:notice` and zero invoke calls; no ERP/company references in game output |
| `npm run verify:ui` (existing) | Passed, 35 checks (dialogs, focus, Escape order unchanged by the `inert` change) |
| `npm run verify:game-ui` | Passed, 31 checks: Arabic/English at 980×760, 720×600 and 390×844 without overflow, keyboard play, confirmation, win highlight, single count, reduced motion, contrast. Screenshots reviewed |
| `npm run verify:arcade` (built app) | Passed, 24 checks: game-only launch (no ERP window, PHP or company data), minimal game bridge, game-only menu/UI, real shortcut both ways, Switch company on Cmd/Ctrl+Shift+C, pinned native titles, match preserved, rapid switching, held-key repeats, Return to game, minimize, unsanctioned show re-concealed, lock/sleep, reload, renderer crash, second launch, macOS activation, clean quit (exit 0) |
| `npm run dist:all -- --test` | Built `XO-Arcade-1.0.0-x64.dmg`, `XO-Arcade-1.0.0-arm64.dmg` and `XO-Arcade-Setup-1.0.0.exe` with `SHA256SUMS`; resource checks passed for darwin-x64, darwin-arm64 and win32-x64. Both DMGs pass `hdiutil verify`; the x64 DMG mounts as "XO Arcade 1.0.0 x64" with a strictly verifying (ad-hoc) `XO Arcade.app`. Bundle: name/executable **XO Arcade**, ID `com.manzomatech.erp.desktop`, `icon.icns`, board-games category; Windows executable `XO Arcade.exe` |
| `npm run verify:arcade -- "dist/mac/XO Arcade.app"` | Passed, the same 24 checks on the packaged Intel app |
| `npm run verify:installed -- "dist/mac/XO Arcade.app"` | **Passed** (packaged Intel app, isolated issuer and profiles). Every launch starts at the game and reveals the ERP with the real shortcut. Activation; online registration/login; Arabic/English connection errors; main-computer company with bundled PHP; offline restart and stale-cache recovery; encrypted draft recovery; lock/unlock; **remembered session stops at the opaque gate, wrong password stays concealed**; **unfinished invoice + nested New customer form keep all values across hide → gate → unlock, with no invoice or customer saved (checked in the company SQLite)**; encrypted LAN pairing and shared read/write offline; 2 companies / 3 devices. Gate screenshot reviewed: generic, nothing of the workspace visible |

Found and fixed during packaged acceptance: a reload issued before the ERP's first load finished
was not treated as a reload (it stayed in front instead of returning to the game); reload detection
now counts main-frame navigations. `verify-installed.mjs` also needed updates unrelated to this
feature, because it predated the committed first-run company picker (choice cards), the
three-step setup wizard ("Next: review") and the "Company name" label.

### Known limitations and pending native work

- **OS miniaturization could not be exercised here:** in this automated session macOS ignored
  `minimize()` entirely (no event). The minimize handler and the stray-window guard were verified
  through window events; a manual minimize/restore on a real desktop session is still to do.
- **Linux screen lock:** Electron emits no `lock-screen` event on Linux; minimize and suspend
  conceal there. Not exercised on Linux.
- **Already-open OS dialogs:** an OS file/print dialog already open when the ERP is hidden is
  OS-managed; macOS sheets hide with their window, Windows behavior is unverified.
- **Not yet verified:** Windows installer/upgrade (shortcut cleanup, upgrade recognition), Apple
  Silicon runtime, Linux packages/runtime, physical printers and multi-computer LAN. Cross-built
  packages are not evidence for those platforms.
- Test installers are ad-hoc signed (macOS) / unsigned (Windows); production signing and
  notarization were not performed.

## References

- [Electron keyboard input events](https://www.electronjs.org/docs/latest/api/web-contents#event-before-input-event)
- [Electron power monitoring](https://www.electronjs.org/docs/latest/api/power-monitor)
- [Electron Builder v26 configuration](https://www.electron.build/v26/docs/configuration/)
