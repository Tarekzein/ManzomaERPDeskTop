# ManzomaERP Desktop

## Live server and desktop downloads — 21 November 2026

The backend, licensing dashboard and browser ERP run at **https://erpdesk.manzomatech.com**
(Hostinger shared hosting).

- **`/`** is a public landing page with the latest Windows, macOS Apple Silicon and macOS Intel
  installers and a company-code entry that opens `/app/<companySlug>` (online companies only).
- **`/control` → Desktop downloads → Upload desktop version** uploads the `.exe` / `.dmg` you built
  in resumable 8 MB parts (large files pass the hosting CDN). The newest *published* version of
  each platform is the one offered; hide or delete older ones from the same page. Stable links:
  `/download/windows`, `/download/mac_arm64`, `/download/mac_x64`; JSON at `/downloads/latest.json`.
- Shared hosting cannot create MySQL databases, so the server runs with `ERP_SQLITE_COMPANIES=true`:
  each online company is its own SQLite file under `storage/app/company-databases/`.
- `desktop/.env.production` points builds at this server. Rebuild installers after changing it.
- Redeploy code with `bash deploy/hostinger-deploy.sh`. It keeps `.env`, storage, company files,
  signing keys and uploaded installers, and saves a recovery copy first.
- **Moving a local company online** (Settings → Move company online on the main computer) is
  enabled on this server. Its import worker runs once a minute from the scheduler, so the cron
  job below is required; without it the desktop's readiness check reports the worker unavailable.
- The scheduler needs one hPanel cron job (every minute):
  `/usr/bin/php /home/u479622842/apps/erpdesk/artisan schedule:run`

يعمل الخادم على **https://erpdesk.manzomatech.com**: صفحة رئيسية فيها روابط تنزيل ويندوز وماك والدخول
من المتصفح للشركات الأونلاين، وترفع إصدارات سطح المكتب من لوحة الترخيص ← تنزيلات سطح المكتب.

## XO Arcade: game-first desktop with private ERP access — 15 November 2026

The desktop application is presented as **XO Arcade**, a complete offline tic-tac-toe game. Every
launch opens the game; the ERP is not loaded, activated or started until it is asked for.

- **Switch:** **Cmd + Shift + O** on macOS, **Ctrl + Shift + O** on Windows/Linux, while an app
  window is focused. It works in both directions, from any screen, and with Arabic keyboard layouts
  (the physical O key). The game shows no ERP button, hint or reference.
- **Return to game:** every ERP screen (activation, company choice, login, password, lock screen and
  workspaces) has a visible **Return to game / العودة إلى اللعبة** button.
- **Password:** returning to an open, signed-in company shows an opaque password screen first. A
  remembered sign-in never skips it. A wrong password, an expired session or no connection keeps
  the company hidden. Activation and login are unchanged; a fresh login counts as the password.
- **Automatic hiding:** minimizing, locking the computer (macOS/Windows) or sleep hide and lock the
  ERP; restoring or waking shows the game. Switching to another app does not.
- **Nothing is lost:** open tabs, typed values, drafts, running transactions and LAN sharing keep
  going behind the game. Notifications, file/print dialogs and opened files wait until the ERP is
  visible and unlocked; reminders that arrive meanwhile are not replayed.
- **Switch company** moved to **Cmd/Ctrl + Shift + C**.
- **Quitting** with unfinished work asks *Save drafts / Discard / Cancel* without showing any
  details. A failed save keeps the app open.

This conceals normal on-screen presentation only. Internal identifiers, the unchanged data folder
(`manzoma-erp-desktop`) and installed files remain visible to anyone inspecting the computer. On
Linux, Electron reports no screen-lock event, so locking the screen alone does not hide the ERP there
(minimize and sleep do). The browser ERP is unchanged. Details and verification status:
[implementation record](docs/xo-arcade-private-erp-implementation-plan.md).

يُعرض تطبيق سطح المكتب باسم **XO Arcade** ويفتح دائماً على لعبة إكس أو. اضغط **Cmd + Shift + O** على
ماك أو **Ctrl + Shift + O** على ويندوز/لينكس للانتقال إلى النظام، ويظهر زر **العودة إلى اللعبة** في كل
شاشات النظام. العودة إلى شركة مفتوحة تتطلب كلمة مرور الحساب، ولا يُفقد أي عمل غير مكتمل.

### Replacing the old application

The app keeps the same application ID, data folder, license, encryption keys and companies.

- **macOS:** quit the app, drag **XO Arcade** from the DMG to Applications, then move the old
  **ManzomaERP Desktop.app** from Applications to the Trash. Removing the old bundle does **not**
  remove `~/Library/Application Support/manzoma-erp-desktop`, where companies, the license and
  drafts live. Never delete that folder.
- **Windows:** run `XO-Arcade-Setup-<version>.exe` over the existing installation. The installer
  keeps the same application ID, which is what lets it recognize and replace the old installation;
  company data stays in `%APPDATA%\manzoma-erp-desktop`. *Not yet verified on a Windows machine:*
  confirm after upgrading that only the XO Arcade shortcuts remain, and delete a leftover
  **ManzomaERP** desktop shortcut by hand if one does (shortcuts only; never the data folder).
- Developers can check the switch with `npm run verify:arcade` (built app or a packaged app path),
  the game UI with `npm run verify:game-ui`, and the full packaged flow with `npm run verify:installed`.

## Browser access and moving companies online — 10 November 2026

Online companies can also be used from a browser at `https://<server>/app/<companySlug>` with the
same users, passwords and permissions, and a local company can be moved online once from its
main computer (Settings → Move company online). Both are behind `ERP_WEB_ENABLED` and
`ERP_COMPANY_CONVERSION_ENABLED` (disabled by default). Build the browser app with
`cd desktop && npm run build:web`. See the [operating guide](docs/operations-guide.md#browser-access-and-moving-a-company-online--10-november-2026)
and the [implementation status](docs/online-access-and-company-conversion-plan.md).

يمكن استخدام الشركات الأونلاين من المتصفح بنفس المستخدمين والصلاحيات، ونقل شركة محلية أونلاين مرة واحدة
من الكمبيوتر الرئيسي. الخاصيتان معطلتان افتراضياً؛ راجع دليل التشغيل.

## Connected workspaces — 8 November 2026

The application now uses nine connected, permission-filtered business workspaces. See the bilingual [workspace operating guide and route/workflow checklist](docs/workspaces.md) for navigation, drafts, daily sales/purchasing/service flows and verification details. The [spare-parts guide](docs/spare-parts.md) documents automatic component stock deductions and returns.

Arabic/English ERP focused on household water-filter sales, installation and maintenance in Egypt.
It uses Laravel 13, React 19, Vite 8 and Electron 45, with a separate Filament license-control panel.

The daily workflow connects customers and service locations, filter units/stage schedules, staff
follow-ups, technician/van visits, actual stock consumption, invoices and customer collections.
Existing inventory, purchasing, accounting, treasury, CRM and reporting remain in their normal
permission-controlled workspaces. The interface uses ink navy, muted sapphire and warm pearl, with coordinated dark mode.
Arabic uses bundled Cairo and RTL; invoices, thermal receipts,
service reports and unit QR labels print without online font dependencies.

- [Current plan and delivery status](docs/water-filter-adaptation-plan.md)
- [Setup, licensing, operations and recovery](docs/operations-guide.md)
- [Optional spare parts and initial stock — English / العربية](docs/spare-parts.md)

## Structure

```
backend/   Laravel API: Core, Parties, CRM, Inventory, Trading, Finance, Reports, Service
           Separate vendor Control models, migrations and Filament dashboard
desktop/   Electron main/preload, React renderer, printing, local PHP/SQLite and OS keychain
deploy/    MySQL/Docker shared server, scheduler and tenant worker supervisor
docs/      Plans, operating guide and bilingual feature instructions
.github/   Regression and manually triggered installer workflows
```

Shared-server companies use separate databases; standalone local companies are independent SQLite
companies. Server disconnection preserves drafts but does not silently queue financial postings or
synchronize a local database with the server.

## Fresh development setup

Requirements: PHP 8.3+ with PDO SQLite/MySQL, mbstring, bcmath, intl and ZIP; Composer; Node 22+.
Use MySQL/MariaDB for a server hosting multiple companies. The desktop needs a supported OS keychain.

For a fresh checkout, install backend dependencies, create `.env` from `.env.example`, generate
APP_KEY once and ensure `database/database.sqlite` exists. Existing installations retain their
original APP_KEY, signing pair and company data.

Configure `ERP_CONTROL_ENABLED=true`, `ERP_LICENSE_ENFORCE=true`, matching `APP_URL` and
`ERP_LICENSE_ISSUER`, then:

```bash
cd backend
composer install
php artisan erp:control-install --email=owner@example.com
php artisan serve
```

Open `/control` on that server, sign in with the vendor operator account and issue a license key.
Copy only its PUBLIC signing key to `desktop/resources/license-public-key.pem` before starting or
packaging a fresh desktop build. See the operating guide for production HTTPS, backup configuration
and planned key rollover; do not replace existing trust anchors casually.

```bash
cd desktop
npm ci
npm run dev
```

Paste the activation key while connected, then register an online company or create/import a
local company and sign in with that company's ERP credentials. The vendor account and ERP users
are separate. Activation registers the device without reserving company capacity. Each device then creates or
joins **one company**. Several devices sharing that company consume one company allocation.
Local/LAN devices work through their signed expiry without mandatory check-in. Development bypass is explicit:
`ERP_LICENSE_BYPASS=development`; packaged builds always enforce licensing.

Local company upgrades run automatically when opened. For shared servers, back up first and run
control migrations and company upgrades as described in the operating guide. Never reset data as
part of activation, an upgrade or verification.

## Fresh-start test reset — 3 November 2026

The active **local development** data was reset at your request. Old licenses, device/company
allocations, desktop activation/configuration, five leftover local company databases, drafts,
attachments, sessions and business data were cleared. The server company schema is empty and
ready for desktop registration. The **Filament operator login**, backend APP_KEY, environment,
issuer signing pair and installer public trust were preserved. Sign in to `/control` with your
existing operator credentials; previous activation keys no longer correspond to a license in
this reset authority.

A private pre-reset recovery copy is outside active data at
`../manzoma-erp-reset-backups/20261103-140038-fresh-start/`. It contains sensitive records/keys;
do not upload or distribute it. This was an explicit local reset, not installation behavior
and not a reset of another computer or any deployed production server.

To test from the beginning:

1. Start `cd backend && php artisan serve --host=127.0.0.1 --port=8000` if it is not running.
2. Open `/control`, sign in and issue a **new** license with a future expiry. For the local/LAN
   scenario use **1 company** and the number of actual devices you need.
3. Launch the latest desktop build and paste the key. Verify that no company is accessible
   before activation, and activation alone creates no company allocation.
4. On the main device create/import the company and follow Getting started. Pair staff devices
   with that same company as described below. Confirm they show one shared company allocation.
5. For a separate online test, use another unassigned device/profile and a separate test company
   license, or perform a coordinated test reset again. A device already assigned to a local
   company cannot also create an online company. Never delete only a desktop folder to free
   license seats: offline grants and server allocations must be handled together.

Automated acceptance uses isolated issuers/profiles, leaving this fresh state untouched. Do not
restore the recovery copy or import old data unless that is the specific flow you want to test.

## Checks and builds

```bash
cd backend
vendor/bin/phpunit

cd ../desktop
npm run verify:translations
npm run typecheck
npm test
npm run build
npm run build:web
npm run verify:ui
```

After building a matching installer, `npm run verify:onboarding` runs the same packaged flow
as `verify:installed` (an explicit app path is optional).

The UI fixture verifies Arabic/English, Cairo PDFs, button contrast, responsive forms, focus,
payment review and license gates. Native onboarding uses an isolated issuer and separate single-company device profiles;
it requires a real OS keychain and does not modify the normal application's companies. MySQL
concurrency/provisioning tests require explicitly named disposable databases.

## Build Windows EXE and macOS DMGs

**One installer supports both online and offline companies.** There are no separate online/offline
binaries. The issued license controls the permitted modes, companies, devices and expiry.

### Development and production server URLs

Copy `desktop/.env.development.example` to `desktop/.env.development` and
`desktop/.env.production.example` to `desktop/.env.production`. These local files are ignored
by source control. Set the public URLs in each file:

```dotenv
ERP_SERVER_URL=https://erp.your-domain.com
# Optional; defaults to ERP_SERVER_URL when empty.
ERP_LICENSE_SERVER_URL=https://erp.your-domain.com
```

| Command | Defaults loaded |
|---|---|
| `npm run dev` / `npm run renderer:dev` | `.env.development`; defaults to `http://127.0.0.1:8000` |
| `npm run build` / `npm run dist:win` / `npm run dist:mac` | `.env.production`; no localhost default |

Leave production URLs blank until the domain is ready: activation keys still carry their own
issuer address. `--test` changes signing only; it still uses production URL settings. Restart
development or rebuild installers after changing these files. Shell/CI environment values take
precedence; configure optional `ERP_SERVER_URL` and `ERP_LICENSE_SERVER_URL` repository variables
for the release workflow. Only these public defaults are embedded, never backend credentials.
Online-company APIs currently share the license issuer's base URL; a distinct license URL is
useful for offline-only installations, not for splitting those online APIs across servers.

For the uploaded backend, set its own `.env` to `APP_ENV=production`, `APP_DEBUG=false`,
`APP_URL=https://erp.your-domain.com` and `ERP_LICENSE_ISSUER=https://erp.your-domain.com`.
After editing, run `php artisan config:clear` and restart long-running workers. Local backend
development uses the loopback URL instead. Serve Laravel's **public/** directory, preserve its
APP_KEY/issuer signing keys/control database, and follow the operating guide for database,
permissions and `/control` setup. The desktop `.env` files do not configure the uploaded server.

Existing server profiles and signed license issuer addresses are retained when build defaults
change. Edit an existing profile or issue/reactivate with a key for the new issuer URL after a
server move; URL defaults never redirect a verified license silently. Local company databases
continue using their isolated automatically selected loopback ports.

### Create installers

Build requirements are Node 22+, Composer and PHP 8.3+ with the extensions listed above. Install
Xcode Command Line Tools on a Mac (`xcode-select --install`). Build macOS DMGs on macOS. Windows
x64 NSIS can also be built from this Mac; native Windows builds are supported through the same
script and the release workflow. Clients do **not** install PHP, Node or Composer: the installer
includes the production Laravel backend, target-specific PHP, renderer and fonts.

First configure the issuer as described in Fresh development setup. Ensure
`desktop/resources/license-public-key.pem` contains that issuer's **public** key. Never put its
private key, `.env`, control database or company backups in application resources.

From a Mac, build all three test installers:

```bash
cd desktop
npm ci
npm run typecheck
npm run dist:all -- --test
```

Or build one platform:

```bash
npm run dist:win -- --test
npm run dist:mac -- --test
```

On Windows, open PowerShell in `desktop`, run `npm ci`, then `npm run dist:win -- --test`.
The macOS command builds both CPU architectures. Choose the matching file in `desktop/dist/`:

| File | Target |
|---|---|
| `XO-Arcade-Setup-1.0.0.exe` | Windows x64 NSIS installer |
| `XO-Arcade-1.0.0-x64.dmg` | Intel Mac |
| `XO-Arcade-1.0.0-arm64.dmg` | Apple Silicon Mac |
| `XO-Arcade-1.0.0-<arch>.AppImage` / `.deb` | Linux (built on a Linux host with `npm run dist:linux`) |
| `SHA256SUMS` | SHA-256 checksums for the installers |

Names follow the version in `desktop/package.json`. The directories `win-unpacked`, `mac` and
`mac-arm64` expose unpacked build outputs (Mac paths link to a temporary signing workspace); distribute the EXE/DMG files instead. A `.blockmap` file
is build metadata, not another installer. Verify checksums with `shasum -a 256` on macOS or
`Get-FileHash .\XO-Arcade-Setup-1.0.0.exe -Algorithm SHA256` in PowerShell.

`--test` disables distribution identity discovery; Mac apps use ad-hoc signing without
notarization. Windows test installers are unsigned. They are for your own testing and can
trigger Gatekeeper/SmartScreen prompts. Do not label them as signed public releases. Production
release builds omit `--test` and require Windows signing or Apple Developer ID/notarization
credentials. `.github/workflows/release.yml` validates these prerequisites before building.
Test DMGs use macOS `hdiutil`, avoiding another DMG-tool download; signed release builds retain
the standard electron-builder DMG/notarization pipeline.

The packaging script stages production dependencies, validates runtime CPU/format and native
PHP requirements, checks SQLite PDO operation, and refuses a bundle missing PHP, backend or
public trust. macOS/Linux use the upstream `bulk` PHP build: the smaller `common` build lacks
`intl`. SQLite is checked through a real PDO database, including builds that register it through
Swoole. See [StaticPHP's build variants](https://github.com/crazywhalecc/static-php-cli#direct-download).

### Readable errors and startup cache recovery

Application errors display Arabic or English according to the selected language. PHP class/file
errors, SQL diagnostics, stack traces and proxy HTML are replaced with a recovery message;
technical desktop details remain in private logs. Normal validation messages remain attached to
their fields. Shared API failures are sanitized even if a development server enables debug mode.

When a company was previously opened from development or an older installation, the app checks
the backend/dependency fingerprint and rebuilds its generated bootstrap caches. This prevents a
stale `Laravel\\Pail\\PailServiceProvider` reference from blocking a production app. It removes
only generated Laravel caches, preserving company records, activation, keys and backups.

### Recover from NSIS `ETIMEDOUT`

Rerun the same command. The wrapper retries transient network failures up to three times and
retains valid Electron/NSIS/PHP caches. No company or license data is removed. The first build
needs access to GitHub release downloads and `dl.static-php.dev`; an interrupted dependency
download does not mean the application source failed to compile.

Do not delete every cache or disable TLS/checksums. Check your connection, proxy or firewall if
all retries fail. PHP downloads are installed atomically, so a failed replacement retains a
working runtime. `FORCE=1` can deliberately refresh a PHP download; `PHP_VERSION` / `ERP_PHP_URL`
are explicit overrides for a compatible runtime. Cross-target runtime resources use the target
OS, not the host `${platform}` macro, which previously omitted PHP from Windows-on-Mac builds.

A macOS `resource fork, Finder information ... not allowed` signing error is handled by removing
extended attributes only from the generated app bundle and signing outside File Provider-backed
Documents folders before copying the final DMGs into `dist`, following
[Apple QA1940](https://developer.apple.com/library/archive/qa/qa1940/_index.html). User company
folders and original source assets are not cleaned by this hook.

## Build a private Windows copy that already contains a company

Use this to deliver the program to one customer with their old records inside. `Script/output/` and
`Script/build/` hold private customer data and are ignored by git.

```bash
# 1. Old Word cards and Excel sheets → import files, plus review.csv (what to check by hand).
python3 -m pip install xlrd
python3 Script/convert_mostafa_data.py

# 2. Import files → a checked company backup, and the administrator's first password.
python3 Script/build_company.py

# 3. Save the customer's MZ1 activation key in Script/build/activation-key.txt, then:
cd desktop && npm run dist:win -- --starter=../Script/build
```

For a customer with one computer, sign a licence that needs no activation and no internet instead
of saving a key: `python3 Script/portable_license.py --license-id <id> --expires 2033-12-31T21:59:59Z`.
It writes `Script/build/license.json`, signed with the issuer key and valid only for that company, on
any computer. The program then sets the company up by itself on first start; sharing with staff
computers and moving online are not available in that copy. Keep `license.json` between rebuilds so
a reinstall opens the same data.

The installer is written to `Script/build/installer/`, never to `desktop/dist/`. On its first start it
activates the computer (one internet connection) and imports the company by itself; if it is
interrupted it continues on the next start. Without `activation-key.txt` it asks for the key first.
A computer that already has a company is never touched. The installer carries customer data and a
key: give it only to that customer and do not upload it to the public downloads page. Use it on the
main computer only; staff computers use the normal installer and join over the LAN.

Pressing the start button binds the license's company to that computer. To free it (wrong computer,
replaced computer, or after a trial), open `/control` → Devices, revoke the device, then choose
**Delete device permanently** and type `delete`. Its seat and local company registration are released
at once; online companies are kept. A computer that still holds a local company registers it again
when it is activated, so clear the app's data folder on it before using it for another company.

The import files also work on their own from **Settings → Import data**. Besides the usual columns:

- Customers and suppliers: `notes`, `opening_balance`, `opening_date`. The balance is posted only
  when the row creates the account.
- Customer filters: `stage.<key>` accepts one date or every past date separated by `|`, and
  `visit_notes` accepts `YYYY-MM-DD=text|YYYY-MM-DD=text`.

`maintenance.followups_from` (Settings → maintenance) makes follow-ups start from a chosen day, so
years of old due dates do not become thousands of tasks. Empty means every due date, as before.

## Try the installed online and offline modes

### 1. Start the issuer/server and issue a test key

For testing on the **same computer**, start the configured backend:

```bash
cd backend
php artisan serve --host=127.0.0.1 --port=8000
```

Use matching `APP_URL=http://127.0.0.1:8000` and `ERP_LICENSE_ISSUER=http://127.0.0.1:8000` in
that test server's `.env`, with `ERP_CONTROL_ENABLED=true` and `ERP_LICENSE_ENFORCE=true`.
Open `http://127.0.0.1:8000/control` and sign in with the vendor operator account. On a fresh
issuer, provision it first with `php artisan erp:control-install --email=owner@example.com`.
Preserve the existing signing pair and APP_KEY on an established issuer.

Issue a **hybrid** license with a future expiry and copy its full `MZ1...` activation key.
For **one company shared by a main computer and two staff computers**, allow **1 company and
3 devices**. Choose either online hosting or local/LAN hosting for that company. Each device
can use only one company, and joining the existing company never consumes another company slot.
Activation alone creates no company reservation.

Installed builds accept HTTP only for `127.0.0.1`, `localhost` or `::1`; remote servers require
HTTPS. **127.0.0.1 always means the computer running the app.** A Windows PC cannot reach the
Mac's server using the Mac's localhost address. For activating different computers, use a reachable
HTTPS issuer; the production domain can be decided later. Encrypted local-network sharing uses
the main computer pairing code and does not require a public domain after initial activation.

The server URL is carried in the activation key. Choosing a new URL later does not require a
new installer if the issuer's public key stays the same. Issue a new activation key using the
correct URL and preserve the issuer database/key pair when moving that server.

### 2. Install and activate

- Mac: open the DMG, drag **XO Arcade** to Applications, eject the DMG and launch the app. If an
  older **ManzomaERP Desktop.app** is installed, quit it and move that old bundle to the Trash
  (see [Replacing the old application](#replacing-the-old-application)).
- Windows: run the EXE and complete the NSIS installer. Launch it from the **XO Arcade** shortcut.
- The app opens on the game. Press **Cmd + Shift + O** (macOS) or **Ctrl + Shift + O**
  (Windows/Linux) to reach activation, then continue below.
- Paste the copied activation key while the issuer is reachable. Company/login access remains
  locked until the signed device activation succeeds. No packaged development bypass is used.

### 3. Try an online company

Choose **Register an online company**, enter company/administrator details, sign in and follow
the setup guide. On the second device, connect to the same server and select the existing
company rather than registering it again. Data lives on the shared server. Both devices need
connectivity to that server; losing it must not silently queue financial postings.

### 4. Try a local/offline company

Use a device that is not already assigned to an online company. While connected to the issuer,
choose **New company on this PC** (or import one backup), enter its administrator, sign in and
complete the setup guide. This is the company’s main computer.
Enter a real test item/customer and save. Close the app, disconnect the issuer/internet and
reopen the local company. The saved data and license should remain usable until signed expiry.
The bundled PHP/SQLite runs locally; the server does not need to be running for existing local
companies. Initial activation and company creation/joining need the issuer; another company
cannot be created on an already assigned device.

### 5. Connect staff computers over the LAN without internet

1. On the main computer, open the local company as its administrator. Go to **Settings → This
   computer → Share this company on the local network**.
2. Enable sharing (default HTTPS port **9443**), select its private-network address and generate
   a pairing code. Reserve that address in the router; allow the port for the private network
   in the host firewall. Do not expose it through public port forwarding.
3. On each staff computer, activate the **same license** while the issuer is reachable. Choose
   **Connect to the main computer**, paste its code and sign in using a user created in that
   company. Do not create/import another local company on staff computers.
4. After pairing, disconnect internet/issuer access while retaining Wi-Fi/Ethernet. Staff can
   read and save into the **main computer’s same database**, using their ERP roles. No database
   is copied or synchronized to their devices. Keep the main computer on, with its company open.
5. Reopen a paired client while disconnected: it uses its cached signed grant until expiry.
   Closing the main company, switching off the host or losing the LAN stops client access;
   drafts remain recoverable and transactions are not silently queued.

The gateway uses TLS with a per-host certificate pinned by a signed pairing invitation. Each
request also proves the client’s issuer-signed, single-company device grant and is replay checked;
ERP login/permissions still apply. Initial pairing requires the issuer. A new pairing code can
update the **same company’s** address while already paired and offline. Revocations are learned
when a device refreshes its license; disconnected grants remain valid until expiry. New devices do not consume new
company capacity. A failed creation can retry the same reserved company; it cannot allocate
another company on that device. Online companies similarly accept multiple separately activated
devices bound to that one shared server company.

Local companies are independent databases, **not synchronized copies** of the online company.
Backup import preserves company records and ERP users; it is not an online/offline sync operation.
For upgrades, close the app and install the new application over the old one and keep the existing app-data folder;
never delete company folders to fix an installer/network error.

### Isolated automated acceptance of the actual packaged app

A GUI session and a working OS keychain are required. The checkout's configured issuer private
key must match the app's public key; it is read only by an isolated test issuer, never copied
into the client or installer. The helper uses temporary server databases and an explicit
`--user-data-dir`, so it does not open or reset normal company data.

```bash
cd desktop
npm run verify:installed -- "dist/mac/XO Arcade.app"
```

On Apple Silicon use `dist/mac-arm64/XO Arcade.app`. On Windows run the helper on that
Windows machine, passing the installed EXE or `dist/win-unpacked/XO Arcade.exe` (not the
NSIS installer). The helper requires host PHP only to run its isolated issuer; the client uses
its bundled PHP/backend. It exercises packaged activation, online registration/login, local
creation/product save, local automation, an offline process restart and reconnection confirmation.
It uses separate online/main/LAN device profiles, checks shared TLS read/write and second-company
denial, then verifies company/device counts. It also verifies Arabic/English connection-error rendering
and offline restart after deliberately introducing stale development provider caches.
Evidence remains in a private temporary directory. The helper opens a temporary loopback
DevTools port for automation and closes the test app when finished; ordinary launches do not.

For an extra manual clean profile, launch with an **absolute** path:

```bash
open -na "/Applications/XO Arcade.app" --args --user-data-dir="/tmp/manzoma-manual-test"
```

In PowerShell: `& "C:\path\to\XO Arcade.exe" --user-data-dir="C:\Manzoma-Manual-Test"`.
Omit the switch for normal use; the default company-data location remains unchanged. A separate
profile has separate activation state and may consume another device seat with your real issuer.
The automated helper uses an isolated issuer, so its test allocations do not consume real seats.

### Build/acceptance record — 3 November 2026

| Artifact/check | Result |
|---|---|
| Windows x64 EXE | NSIS installer built successfully; bundled Windows PHP and production resources checked. Native Windows installation/runtime acceptance remains pending. |
| Intel Mac DMG | Built; disk-image integrity, mounted app signature and payload hashes checked. Packaged Intel app passed the workflow below. |
| Apple Silicon DMG | Built; ARM64 binaries, disk-image integrity, mounted app signature and payload hashes checked. Native Apple Silicon runtime acceptance remains pending. |
| Packaged Intel workflow | Separate online/main/LAN profiles: activation, online registration/login, AR/EN errors, main-company setup and saved product, offline restart/cache recovery, second-company denial, pinned TLS pairing and shared database read/write while the issuer was disconnected. Exactly **2 companies across 3 isolated device profiles**: the LAN client consumed no extra company. These simulate clients on one Intel Mac; physical multi-computer acceptance remains pending. |
| Focused source checks | Typecheck, translation guard (280 shared Arabic messages), 28 focused desktop tests and the updated backend licensing suite (**30 passed, 2 MySQL-only checks skipped; 195 assertions**) passed. Earlier backend friendly-error localization check passed (6 assertions). Vite configuration loading confirmed matching main/renderer dev/build defaults and an explicit production URL override. |

All three installers and `SHA256SUMS` are in `desktop/dist/`. Both DMGs are ad-hoc signed test
builds; the Windows EXE is unsigned. The automated workflow launched the packaged Intel app;
it did not exercise a manual drag-install or the Windows installer wizard. Signed/notarized
public releases, native Windows/Apple Silicon execution and physical-printer acceptance remain
separate release checks. The production server URL is deferred; same-computer loopback testing
works now. Build checks used isolated data. Issuer keys remain unchanged; the separately requested
local data reset is recorded above.
