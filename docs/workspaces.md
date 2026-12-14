# Connected workspaces / مساحات العمل المترابطة

Updated 8 November 2026. This guide covers the redesigned desktop application. Existing stock, accounting, permissions and spare-parts rules still run through the same backend services.

## Simple screens by default — 1 December 2026

The application opens with daily screens only. **Settings → Show advanced tools** (remembered on that computer) brings back everything else. Nothing was deleted: data, permissions, saved links and drafts are unchanged, an open advanced page stays listed, and a role whose only pages are advanced (for example accounting) always sees them.

| Workspace | Daily | With advanced tools |
|---|---|---|
| Customers | Customers | Potential customers, tasks, contact history |
| Sales | Invoices, returns | Orders, quotations |
| Products & stock | Products, warehouse quantities, transfers, adjustments, low stock | Counts, opening stock, expiry, slow movers |
| Purchasing | Invoices, suppliers, returns | Orders, goods receipts |
| Service | Maintenance due, requests, visits, customer filters | Follow-up queue, exports |
| Money | Cash & banks, collections, supplier payments, expenses | Transfers list, cheques (and cheque payment), journals, chart of accounts |
| Reports | Overview, sales, profit & loss, customer and supplier debts | VAT, trial balance, balance sheet, cash movement, salespeople and the rest |
| Settings | Company, sales & tax, maintenance, printing, warehouses, items, import, users, backups, device | Inventory, numbering, branches, taxes, CRM, forms, roles, fiscal years, opening balances, audit log |

يفتح البرنامج بالشاشات اليومية فقط. لإظهار باقي الأدوات: **الإعدادات ← إظهار الأدوات المتقدمة**. لم تُحذف أي بيانات أو صلاحيات.

## Everyday use

Choose a business area from the sidebar, then choose its **View**. There is no global tab strip. Returning to an area brings back its last screen, including unfinished forms. **Today** also lists unfinished work with a Continue action.

Open a row with one click or the keyboard. Customer and other compact record files appear beside their list on wide screens. On smaller screens, use **Back** to return to the list. Larger invoice, stock and payment editors use the main workspace. Breadcrumbs show the record's parent task.

Search stays on the list; optional controls are under **More filters**. Exports under **More actions** include every matching server page. Optional form fields are under **More details**. Required and published custom fields remain visible, and sections containing validation errors expand automatically.

Use global search (Ctrl/Cmd+K) to find customers, products and screens. **New** contains only actions your role permits. Supporting customer, supplier and spare-part forms return to the current task and select the saved record.

Accounting, role and form-customization editors use the same protection, including changes of the selected role/form. Before replacing an unfinished editor, choose **Save draft**, **Discard**, or **Keep editing**. Local drafts do not post transactions. The desktop uses its existing encrypted draft store; drafts belong to the company and signed-in user. On reopening a recovered editor, choose **Restore draft** and review before saving. Supporting-form drafts are recovered by reopening that form from the same task. If encrypted storage is unavailable, the form explicitly reports that its draft is only in memory. Passwords must be re-entered after restoring an account/profile draft.

## Daily workflows

| Task | Steps |
|---|---|
| Sell and collect | Customers → open customer → New sale → products and quantities → Complete sale → review payment and stock changes. For an unpaid invoice, Receive payment opens its allocated collection. |
| Return goods | Open the original posted invoice → Create Sales return → quantities → Confirm return. Original component consumption determines spare-part restoration. |
| Buy stock | Purchasing → supplier or order → goods receipt → invoice. The connected document links preserve the existing receipt/invoice stock rules. A low-stock report can start a purchase. |
| Configure a product | Products & stock → Products & parts → New item. Enter initial stock if needed and optionally enable automatic spare-part consumption. A saved product file combines details, recipe, warehouse quantities and stock history. Later quantity changes use stock documents. |
| Perform service | Service → requests → schedule visit → record parts and work → complete visit → invoice. Already-issued products are not issued twice; invoice-triggered spare parts follow the configured recipe. |
| Review results | Reports → select the report and common period. Service performance is here; its contextual shortcut remains in Service. As-of reports keep their own date control. |
| Configure maintenance | Settings → Maintenance programs. Service includes a contextual link. Other setup remains in Settings, including team, warehouse/reference data, forms, LAN, backups and preferences. |

## الاستخدام اليومي

اختر مساحة العمل من القائمة الجانبية، ثم اختر **العرض** المطلوب. عند العودة إلى مساحة عمل، تظهر آخر شاشة كنت تستخدمها مع التعديلات غير المكتملة. تعرض صفحة **اليوم** الأعمال غير المكتملة وزر المتابعة.

افتح السجل بنقرة واحدة أو باستخدام لوحة المفاتيح. تظهر ملفات العملاء بجانب القائمة على الشاشات الواسعة، وبعرض كامل على الشاشات الصغيرة مع زر **رجوع**. تُفتح الفواتير وحركات المخزون والسندات الكبيرة داخل مساحة العمل نفسها.

استخدم **المزيد من عوامل التصفية** للبحث المتقدم، و**إجراءات أخرى** للتصدير والطباعة والإجراءات الثانوية، و**تفاصيل إضافية** للبيانات الاختيارية. تبقى الحقول المطلوبة والحقول المخصصة المنشورة ظاهرة، ويُفتح القسم الذي يحتوي على خطأ تلقائياً.

عند مغادرة نموذج معدل، اختر **حفظ مسودة** أو **تجاهل التعديلات** أو **متابعة التعديل**. المسودة المحلية لا ترحّل أي حركة مالية أو مخزنية. تُحفظ المسودات لكل شركة ومستخدم على حدة باستخدام التخزين المشفر المتاح في تطبيق سطح المكتب. بعد إعادة الفتح، اختر **استعادة المسودة** وراجعها قبل الحفظ. لاستعادة مسودة نموذج مساعد، افتح النموذج مجدداً من المهمة نفسها. تظهر رسالة واضحة إذا كان الحفظ متاحاً في الذاكرة فقط.

لإتمام بيع: افتح العميل ← بيع جديد ← الأصناف والكميات ← **إتمام البيع** ← مراجعة الدفع وتأثير المخزون. يمكن التحصيل من الفاتورة نفسها، وإنشاء المرتجع من الفاتورة الأصلية. تُخصم قطع الغيار عند ترحيل فاتورة البيع وتُسترد من سجل الاستهلاك الأصلي عند المرتجع المرتبط.

للشراء: افتح **المشتريات** ثم المورد أو أمر الشراء، واستكمل الاستلام والفاتورة. لإعداد منتج: افتح **المنتجات والمخزون** وأضف الصنف ورصيده الافتتاحي إن لزم، ثم فعّل استهلاك قطع الغيار اختيارياً وحدد كمية كل قطعة لكل وحدة. بعد الحفظ يجمع ملف المنتج بياناته وكميات المخازن وحركته.

توجد تقارير أداء الخدمة في **التقارير**، وبرامج الصيانة في **الإعدادات**، مع روابط مباشرة من مساحة الخدمة. تظهر المساحات والإجراءات المسموحة فقط وفق صلاحيات الموظف.

## Route and capability checklist

All existing route definitions are retained. Record links opened from another record can stay inside the initiating workspace; the following are their default destinations when opened globally.

| Existing route family / capability | Default workspace | Reachability |
|---|---|---|
| `/dashboard`, `/advanced` | Today | Direct sidebar; old `/advanced` normalized to Today |
| `/parties/customers`, `/parties/view/:id` | Customers | Directory, search, customer file; supplier `?role=supplier` opens Purchasing |
| `/crm/leads`, `/crm/leads/:id`, `/crm/agenda`, `/crm/pipeline`, `/crm/activities` | Customers | View selector and contextual contact, task and deal actions |
| `/docs/sales_*`, including `/new` and `/:id` | Sales | Invoices, orders, quotations and returns; document conversions and payments retained |
| `/inventory/products`, `/new`, `/:id`, `/inventory/card/:id` | Products & stock | Product file details, recipe, warehouse stock and history |
| `/inventory/stock`, `/inventory/docs/:type`, `/new`, `/:id` | Products & stock | Quantities, transfers, adjustments, counts and opening stock |
| `/inventory/reports/reorder`, `/expiry`, `/slow` | Products & stock; also Reports | Alerts, history and contextual purchase actions |
| `/inventory/reports/reconcile` | Reports | Stock reconciliation, subject to existing cost/report permissions |
| `/parties/suppliers`, `/docs/purchase_*`, `/new`, `/:id` | Purchasing | Suppliers, invoices, orders, receipts, returns and supplier accounts |
| `/service/due`, `/followups`, `/requests`, `/visits`, `/units` | Service | Workflow view selector; `open`, `new`, `party`, `when`, visit and request links retained |
| `/service/profiles` | Settings | Maintenance programs and contextual Service link |
| `/service/reports`, `/crm/reports` | Reports | Service and customer follow-up reporting |
| `/finance/treasury`, `/:id`, `/finance/vouchers/:kind`, `/new`, `/:id`, `/finance/cheques`, `/:id` | Money | Cash/banks, statements, collections, payments, expenses, transfers and cheque lifecycle |
| `/finance/accounts`, `/finance/ledger/:id`, `/finance/journals`, `/new`, `/:id` | Money | Permission-controlled Accounting views |
| `/reports/overview`, `/advanced/overview`, `/reports/:side`, `/reports/salespeople`, `/finance/reports/:report` | Reports | Purpose-based view selector; old overview route normalized; shared period for period reports |
| `/settings/:section` | Settings | Company, taxes, stock, numbering, printing, branches, warehouses, item setup, CRM setup, team, roles, fiscal years, opening balances, audit, import, backups, device, profile and About |
| `/forms/studio`, `/getting-started` | Settings | Customization and company setup; existing permissions retained |

Saved `erp.tabs` navigation is migrated to company/user-scoped `erp.workspaces.v2` metadata. Query parameters remain part of the route. Invalid saved navigation falls back safely to Today. Form values are not written to navigation localStorage. API authorization remains authoritative even when a saved or direct link targets a hidden view.

## Verification checklist and scope

| Check | Evidence / status |
|---|---|
| All registered route families map to workspaces; legacy routes, supplier Back destination and query parameters retained | Desktop workspace tests; live traversal of every configured workspace view and remaining Settings sections |
| Area switching keeps editor identity and values; Back; Keep editing, Save draft, Discard; save failure; company/user isolation | Desktop workspace tests and live Shell runner |
| Related spare-part creation selects the backend record; supporting customer form protects and restores its draft | Live Shell runner |
| Customer → sale → allocated payment → linked partial return | Live UI against isolated Laravel/SQLite; actual stock and invoice balance assertions |
| Supplier → purchase order → receipt → invoice | Real APIs and resulting workspace screens; stock received once |
| Product → initial stock → optional recipe → invoice deduction → return after disabling recipe | Spare-parts integration runner plus backend regression suite |
| Service → visit completion → consumption → invoice | Real APIs and resulting Service screen; parent issued once and invoice parts consumed |
| Administrator and five employee roles; technician accounting deep link blocked | Live Shell runner; backend regression suite covers warehouse and cost access rules |
| Arabic/English at 420, 1024 and 1440 pixels; long product names; dark mode | Live screenshots and overflow assertions; inspected narrow/wide/RTL/dark images |
| Dialog naming, focus restoration/trap, nested Escape, picker keyboard pagination/retry, validation and narrow forms | Shared UI runner; live Shell checks lock-screen isolation and retained values/dirty guard after unlock |
| Backend regression | 161 passed, 2 MySQL-only tests skipped; 1,349 assertions |
| Desktop regression | 74 passed |
| Translation guard and TypeScript | Passed; 280 shared Arabic messages plus renderer-label checks |
| Live acceptance | 114 workspace checks, 35 shared UI checks, 10 spare-parts checks passed |
| Native installers and offline restart | Intel Mac packaged acceptance passed activation, online/local setup, offline restart, encrypted form draft recovery and isolated LAN checks. Native acceptance also confirms lock/unlock keeps the unfinished editor and its guard. See the packaged acceptance record below. |

The automated workflow combines real UI actions with API setup for purchasing and service. It does not certify every custom role combination or every customer-specific workflow. Physical multi-device LAN, native Windows/Apple Silicon execution and physical printing remain separate platform acceptance checks. SQLite checks do not replace the two skipped MySQL concurrency checks.

Run the checks from the repository root:

```sh
npm --prefix desktop test
npm --prefix desktop run typecheck
npm --prefix desktop run verify:translations
npm --prefix desktop run verify:ui
npm --prefix desktop run verify:spare-parts
npm --prefix desktop run verify:workspaces
```

Run `php artisan test --compact` inside `backend`. `npm --prefix desktop run dist:all -- --test` creates unsigned Windows and ad-hoc-signed Mac test installers. `npm --prefix desktop run verify:installed -- '/absolute/path/to/ManzomaERP Desktop.app'` checks the actual packaged native app using isolated company/device profiles. See the root README for production signing and release requirements.

## Review artifacts

The [automated workspace checklist](workspace-review/verification.json) records all 114 live checks. Screenshots use isolated fictional data: [Today](workspace-review/en-today-wide.png), [connected sale](workspace-review/en-connected-sale.png), [Arabic narrow product file](workspace-review/ar-workspace-420.png), and [Arabic dark mode](workspace-review/ar-workspace-dark.png).

## Packaged acceptance

The [native Intel Mac acceptance record](workspace-review/native-acceptance.json) passed 10 scenarios using the final packaged source: activation, online and local company setup, Arabic/English connection failures, offline process restart, encrypted workspace drafts, lock/unlock protection, stale-provider cache recovery, and pinned TLS LAN read/write. The test used 2 companies across 3 isolated device profiles and did not open normal company data. This is a single Intel Mac test; native Windows/Apple Silicon and physical multi-computer/printer acceptance remain pending.

## Build delivery — 8 November 2026

| Artifact | Status |
|---|---|
| [Windows x64 installer](../desktop/dist/ManzomaERP-Setup-1.0.0.exe) | Built; unsigned test installer |
| [Intel Mac DMG](../desktop/dist/ManzomaERP-1.0.0-x64.dmg) | Built; ad-hoc signature and disk-image integrity verified; native packaged acceptance passed |
| [Apple Silicon Mac DMG](../desktop/dist/ManzomaERP-1.0.0-arm64.dmg) | Built; ad-hoc signature and disk-image integrity verified; native execution pending |
| [SHA256SUMS](../desktop/dist/SHA256SUMS) | Generated by distribution verification |

The [build verification manifest](workspace-review/build-verification.json) records checksums, sizes and test totals. All 108 compiled main/preload/renderer files were compared against each of the three packaged application archives and matched. Bundled PHP, production backend and public trust passed the distribution checks. These are test installers; production signing/notarization remains a release task.
