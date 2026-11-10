# Licensing dashboard / لوحة إدارة التراخيص

Open `/control` and use the language option in the user menu for Arabic or English. These administrator accounts are separate from company users.

افتح `/control` واختر العربية أو الإنجليزية من قائمة المستخدم. حسابات هذه اللوحة مستقلة عن حسابات مستخدمي الشركات.

| Area / القسم | Controls / أدوات الإدارة |
| --- | --- |
| Dashboard / لوحة التحكم | Click statistics to open the corresponding filtered list: active, expiring, expired or suspended licenses; recent devices; registered companies and unused reservations. اضغط الإحصاءات لفتح القائمة المطابقة. |
| Licenses / التراخيص | Create/edit customer information, mode, limits, expiry and notes. The Manage menu provides details, renewal, suspension, activation, revocation, activation-key replacement, company assignment, and related companies/devices/history. إنشاء وتعديل التراخيص وإدارتها وتجديدها وربطها بالشركات والأجهزة وسجل العمليات. |
| Devices / الأجهزة | View details, rename, revoke or restore a device, and open its license history. Administrator names remain after desktop refreshes. عرض التفاصيل وتغيير الاسم وإلغاء الجهاز أو استعادته. تبقى تسمية المسؤول بعد تحديث التطبيق. |
| Companies / تخصيص الشركات | Filter registered companies versus reserved capacity, license, mode and setup status. View details/history or release eligible allocations. فلترة الشركات والحجوزات وحالة الإعداد وعرض التفاصيل وتحرير التخصيصات المسموحة. |
| Audit history / سجل العمليات | Read localized field labels and values, open full details by selecting a row, and filter by customer, operator, event and date. The list shows customer and administrator names instead of long IDs. عرض تفاصيل مقروءة وتصفية السجل حسب العميل والمسؤول والعملية والتاريخ. |
| Administrators / المسؤولون | Create accounts, edit details, reset passwords, enable or disable access. Passwords require 12 characters and confirmation; an empty password during editing preserves the current password. إنشاء الحسابات وتعديلها وتغيير كلمات المرور وتفعيلها أو تعطيلها. |

Each management list supports search, and the license/device/company/audit lists export **all matching results** as UTF-8 CSV, rather than only the visible page. Activation secrets and credentials are excluded. Audit data is rendered as escaped text; empty details and numeric zero remain meaningful.

تدعم القوائم البحث. يصدّر زر CSV **جميع النتائج المطابقة** في قوائم التراخيص والأجهزة والشركات والعمليات. لا تتضمن الملفات مفاتيح التفعيل السرية أو كلمات المرور. تُعرض التفاصيل كنص آمن، مع الحفاظ على الصفر والحالات الفارغة.

Renewal extends the expiry and preserves the license status. Replacing an activation key invalidates the old key for activation and preserves already activated devices. Offline access and capacity reservations remain valid until the last signed expiry. Each device continues to use one company; multiple devices may share that company. Release removes the allocation, not company data.

يمدد التجديد الصلاحية مع الإبقاء على حالة الترخيص. يمنع استبدال المفتاح استخدام المفتاح القديم للتفعيل مع استمرار الأجهزة المفعلة. تبقى صلاحية الأوفلاين والحجوزات حتى انتهاء آخر شهادة موقعة. يستمر تخصيص شركة واحدة لكل جهاز، ويمكن لعدة أجهزة مشاركة الشركة نفسها. تحرير التخصيص لا يحذف بيانات الشركة.

Every enabled administrator has full licensing control. You cannot disable your own account or the last enabled administrator. Administrator changes and management actions are recorded in the audit history. Service validation failures appear in the modal and in a notification.

لكل مسؤول مفعل صلاحية كاملة في لوحة التراخيص. لا يمكن تعطيل الحساب الحالي أو آخر مسؤول مفعل. تُسجل تغييرات المسؤولين وإجراءات الإدارة في سجل العمليات، وتظهر أخطاء التحقق في نافذة الإجراء وإشعار واضح.

The detail-view CSS ships with `backend/resources/control-assets/css/control-font.css`. On another installation, publish the updated assets with `php artisan vendor:publish --tag=manzoma-control-assets --force` from `backend` (also run by `erp:control-migrate`). No new database migration is required for these controls.

لتحديث الأنماط في تثبيت آخر، شغّل أمر نشر الملفات أعلاه من مجلد `backend`. لا تحتاج أدوات الإدارة الجديدة إلى ترحيل جديد لقاعدة البيانات.
