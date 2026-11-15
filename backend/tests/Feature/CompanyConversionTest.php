<?php

namespace Tests\Feature;

use App\Control\Models\CompanyMigration;
use App\Control\Models\License;
use App\Control\Models\LicensedCompany;
use App\Control\Models\LicensedDevice;
use App\Control\Services\CompanyMigrationService;
use App\Control\Services\LicenseService;
use App\Control\Services\LicenseSigner;
use App\Models\User;
use App\Modules\Core\Models\Attachment;
use App\Modules\Core\Models\CustomField;
use App\Modules\Core\Services\BackupService;
use App\Modules\Core\Services\InstallService;
use App\Modules\Core\Services\SettingsService;
use App\Modules\Core\Services\SetupGuideService;
use App\Modules\Finance\Models\CashAccount;
use App\Modules\Finance\Models\TaxRate;
use App\Modules\Inventory\Models\Warehouse;
use App\Modules\Trading\Services\TradingPoster;
use App\Modules\Trading\Services\TradingService;
use App\Support\CompanyRegistry;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

/**
 * Offline-to-online conversion with real business data.
 *
 * The default suite uses a SQLite destination (fast, always available). The
 * production engine is MySQL/MariaDB: run with CONVERSION_TEST_MYSQL=true and an
 * explicitly named disposable database prefix (see test_mysql_* below).
 */
class CompanyConversionTest extends TestCase
{
    private string $dir;

    private string $previousDefault;

    private static array $pairs = [];

    private string $companyId;

    private License $license;

    /** Attachment namespaces that existed before the test; anything new is removed afterwards. */
    private array $namespaces = [];

    public function createApplication()
    {
        putenv('ERP_CONTROL_ENABLED=true');
        $_ENV['ERP_CONTROL_ENABLED'] = $_SERVER['ERP_CONTROL_ENABLED'] = 'true';

        return parent::createApplication();
    }

    protected function setUp(): void
    {
        parent::setUp();
        $this->namespaces = Storage::disk('local')->directories('companies');
        $this->dir = sys_get_temp_dir().'/manzoma-conversion-test-'.bin2hex(random_bytes(6));
        mkdir($this->dir, 0700);
        $pair = $this->pair(0);
        file_put_contents($this->dir.'/private.pem', $pair['private']);
        file_put_contents($this->dir.'/public.pem', $pair['public']);
        config([
            'database.connections.control.database' => ':memory:', 'database.connections.control.driver' => 'sqlite',
            'licensing.control_enabled' => true, 'licensing.enforce' => false, 'licensing.issuer' => 'https://erp.test', 'app.url' => 'https://erp.test',
            'licensing.private_key' => $this->dir.'/private.pem', 'licensing.public_key' => $this->dir.'/public.pem',
            'erp.multi_company' => false, 'erp.company_db_prefix' => $this->dir.'/erp_', 'erp.companies_registry' => $this->dir.'/companies.json',
            'erp.backup_path' => $this->dir.'/backups', 'erp.web.enabled' => true,
            'erp.conversion.enabled' => true, 'erp.conversion.storage_path' => $this->dir.'/conversions', 'erp.conversion.chunk_bytes' => 64 * 1024,
        ]);
        DB::purge('control');
        Artisan::call('migrate:fresh', ['--database' => 'control', '--path' => 'database/control', '--force' => true]);
        $this->previousDefault = DB::getDefaultConnection();
        $this->companyId = (string) Str::uuid();
        $this->license = app(LicenseService::class)->save(['customer_name' => 'Filter company', 'mode' => 'hybrid', 'status' => 'active', 'max_companies' => 1, 'max_devices' => 2, 'expires_at' => now()->addYear()->toIso8601String()]);
        $service = app(LicenseService::class);
        $service->activate($this->license->id.'.'.$this->license->activation_secret, $this->device(1), '127.0.0.1');
        $device = LicensedDevice::findOrFail($this->device(1)['device_id']);
        $service->reserveOffline($device, $this->companyId);
        $service->confirmOffline($device->fresh(), [['id' => $this->companyId, 'name' => 'Local filters']]);
        app(CompanyMigrationService::class)->heartbeat();
    }

    protected function tearDown(): void
    {
        DB::purge('tenant');
        DB::purge('conversion_target');
        DB::purge('control');
        DB::setDefaultConnection($this->previousDefault);
        app(SettingsService::class)->flush();
        app(PermissionRegistrar::class)->forgetCachedPermissions();
        foreach (array_diff(Storage::disk('local')->directories('companies'), $this->namespaces) as $created) {
            Storage::disk('local')->deleteDirectory($created);
        }
        exec('rm -rf '.escapeshellarg($this->dir));
        putenv('ERP_CONTROL_ENABLED');
        unset($_ENV['ERP_CONTROL_ENABLED'], $_SERVER['ERP_CONTROL_ENABLED']);
        parent::tearDown();
    }

    private function pair(int $n): array
    {
        if (! isset(self::$pairs[$n])) {
            $key = openssl_pkey_new(['private_key_bits' => 2048]);
            openssl_pkey_export($key, $private);
            self::$pairs[$n] = ['private' => $private, 'public' => openssl_pkey_get_details($key)['key']];
        }

        return self::$pairs[$n];
    }

    private function device(int $n = 1): array
    {
        $pair = $this->pair($n);
        $id = hash('sha256', $pair['public']);
        $machine = hash('sha256', 'machine-'.$n);
        openssl_sign(implode("\n", ['manzoma-device-v1', $id, $machine]), $sig, $pair['private'], OPENSSL_ALGO_SHA256);

        return ['device_id' => $id, 'public_key' => $pair['public'], 'machine_hash' => $machine, 'name' => 'Device '.$n, 'proof' => LicenseSigner::encode($sig), 'existing_companies' => []];
    }

    private function signed(string $method, string $path, int $n = 1): array
    {
        $id = $this->device($n)['device_id'];
        $time = (string) now()->timestamp;
        $nonce = bin2hex(random_bytes(24));
        openssl_sign(implode("\n", ['manzoma-api-v1', $id, $time, $nonce, $method, $path, '']), $sig, $this->pair($n)['private'], OPENSSL_ALGO_SHA256);

        return ['X-Device-Id' => $id, 'X-Device-Time' => $time, 'X-Device-Nonce' => $nonce, 'X-Device-Signature' => LicenseSigner::encode($sig)];
    }

    private function call_(string $method, string $path, array $body = [], int $n = 1)
    {
        Auth::forgetGuards();

        return $this->json($method, $path, $body, $this->signed($method, $path, $n));
    }

    /** A realistic local company: posted sales, stock, custom fields, attachments and setup progress. */
    private function sourceCompany(): array
    {
        $file = $this->dir.'/source.sqlite';
        touch($file);
        config(['database.connections.tenant' => array_replace(config('database.connections.sqlite'), ['database' => $file, 'url' => null]), 'database.default' => 'tenant']);
        DB::purge('tenant');
        app(SettingsService::class)->flush();
        app(PermissionRegistrar::class)->forgetCachedPermissions();
        Artisan::call('migrate', ['--database' => 'tenant', '--force' => true]);
        $admin = app(InstallService::class)->install(['company_name' => 'شركة الفلاتر المحلية', 'admin_username' => 'owner', 'admin_password' => 'owner-password', 'vat_rate' => 14]);
        Auth::setUser($admin);
        $this->warehouse = Warehouse::query()->where('code', 'WH1')->firstOrFail();
        $this->cash = CashAccount::query()->where('code', 'CASH1')->firstOrFail();
        $staff = User::query()->create(['name' => 'محاسب', 'username' => 'accountant', 'password' => 'staff-password', 'branch_id' => $admin->branch_id]);
        $staff->assignRole('accountant');
        $removed = $this->customer(['name' => 'Deleted customer']);
        $removed->delete();
        CustomField::query()->create(['entity_type' => 'parties', 'key' => 'water_source', 'type' => 'text', 'label_ar' => 'مصدر المياه', 'label_en' => 'Water source', 'usage_flags_json' => ['list' => true]]);
        $vat = TaxRate::query()->where('is_default', true)->first();
        $product = $this->product(['tax_rate_id' => $vat->id, 'name' => 'فلتر سبع مراحل'], [12]);
        $this->stockIn($product, 100, 60.125);
        $customer = $this->customer(['name' => 'عميل — “Unicode” ✓']);
        DB::table('entity_custom_data')->insert(['entity_type' => 'parties', 'entity_id' => $customer->id, 'values_json' => json_encode(['water_source' => 'النيل'], JSON_UNESCAPED_UNICODE), 'form_version' => 1, 'lock_version' => 0, 'created_at' => now(), 'updated_at' => now()]);
        $invoice = app(TradingService::class)->save('sales_invoice', ['party_id' => $customer->id, 'date' => now()->toDateString(), 'lines' => [['product_id' => $product->id, 'quantity' => 3, 'unit_price' => 333.33]]]);
        app(TradingPoster::class)->post($invoice, ['payment' => ['amount' => 500, 'cash_account_id' => $this->cash->id]]);
        app(SetupGuideService::class)->transition('start');
        app(SettingsService::class)->set('company.phone', '01000000000');
        $prefix = 'companies/'.hash('sha256', $file).'/attachments';
        Storage::disk('local')->put($prefix.'/evidence.pdf', '%PDF-1.4 evidence');
        Attachment::query()->create(['entity_type' => 'parties', 'entity_id' => $customer->id, 'storage_key' => $prefix.'/evidence.pdf', 'original_name' => 'evidence.pdf', 'mime' => 'application/pdf', 'size' => 17, 'checksum' => hash('sha256', '%PDF-1.4 evidence'), 'uploaded_by' => $admin->id]);
        $bundle = app(BackupService::class)->bundle();
        $snapshot = [
            'owner_hash' => DB::table('users')->where('username', 'owner')->value('password'),
            'removed_id' => $removed->id, 'invoice_id' => $invoice->id,
            'sequences' => DB::table('document_sequences')->orderBy('id')->get()->map(fn ($r) => (array) $r)->all(),
            'guide' => DB::table('settings')->where('key', SetupGuideService::KEY)->value('value'),
        ];
        // The server's own default connection is the company server (multi-company mode).
        config(['database.connections.tenant.database' => $this->dir.'/server-default.sqlite', 'erp.multi_company' => true]);
        touch($this->dir.'/server-default.sqlite');
        DB::purge('tenant');

        return ['bundle' => $bundle['path'], 'snapshot' => $snapshot];
    }

    private function migrations(): array
    {
        return app(\App\Modules\Core\Services\CompanyTransferService::class)->serverMigrations();
    }

    private function create(string $operation, array $extra = [], int $n = 1)
    {
        return $this->call_('POST', '/api/licensing/company-migrations', $extra + ['operation_id' => $operation, 'company_id' => $this->companyId, 'company_name' => 'Local filters', 'estimated_bytes' => 1024, 'migrations' => $this->migrations()], $n);
    }

    private function upload(string $operation, string $archive, ?int $stopAfter = null): void
    {
        $bytes = file_get_contents($archive);
        $this->call_('POST', "/api/licensing/company-migrations/$operation/archive", ['bytes' => strlen($bytes), 'sha256' => hash('sha256', $bytes)])->assertOk()->assertJsonPath('operation.state', 'uploading');
        $chunk = (int) config('erp.conversion.chunk_bytes');
        foreach (str_split($bytes, $chunk) as $index => $part) {
            if ($stopAfter !== null && $index >= $stopAfter) {
                return;
            }
            $path = "/api/licensing/company-migrations/$operation/chunks/$index";
            Auth::forgetGuards();
            $server = collect($this->signed('PUT', $path))->mapWithKeys(fn ($v, $k) => ['HTTP_'.strtoupper(str_replace('-', '_', $k)) => $v])->all();
            $this->call('PUT', $path, [], [], [], $server + ['HTTP_X_CHUNK_SHA256' => hash('sha256', $part), 'CONTENT_TYPE' => 'application/octet-stream', 'HTTP_ACCEPT' => 'application/json'], $part)->assertOk();
        }
    }

    private function convertToReady(string $operation, string $archive): void
    {
        $this->create($operation)->assertOk()->assertJsonPath('operation.state', 'preflight');
        $this->call_('POST', "/api/licensing/company-migrations/$operation/freeze")->assertOk()->assertJsonPath('operation.state', 'frozen');
        $this->upload($operation, $archive);
        $this->call_('POST', "/api/licensing/company-migrations/$operation/import")->assertOk()->assertJsonPath('operation.state', 'importing');
        $processed = app(CompanyMigrationService::class)->work('test-worker');
        $this->assertSame('ready_to_commit', $processed->state, json_encode($processed->only(['failure_code', 'failure_message', 'validation'])));
    }

    private function destination(): \Illuminate\Database\Connection
    {
        config(['database.connections.verify_destination' => array_replace(config('database.connections.sqlite'), ['database' => $this->dir.'/erp_'.CompanyMigrationService::slugFor($this->companyId), 'url' => null])]);
        DB::purge('verify_destination');

        return DB::connection('verify_destination');
    }

    public function test_one_company_license_converts_preserving_data_and_reusing_its_allocation(): void
    {
        $source = $this->sourceCompany();
        $operation = (string) Str::uuid();
        $slug = CompanyMigrationService::slugFor($this->companyId);
        $allocation = LicensedCompany::sole();
        $revision = $this->license->fresh()->revision;

        $this->create($operation, ['dry_run' => true])->assertOk()->assertJsonPath('ok', true)->assertJsonPath('destination.slug', $slug)->assertJsonPath('destination.url', "https://erp.test/app/$slug")->assertJsonPath('limits.chunkBytes', 64 * 1024);
        $this->assertSame(0, CompanyMigration::count(), 'A dry run never creates an operation.');
        $this->convertToReady($operation, $source['bundle']);
        // Duplicate requests return the existing operation; no second company is created.
        $this->create($operation)->assertOk()->assertJsonPath('operation.state', 'ready_to_commit');
        $this->assertSame(1, CompanyMigration::count());
        $validation = CompanyMigration::sole()->validation;
        $this->assertTrue($validation['ok']);
        foreach (['rows.users', 'content.users', 'content.settings', 'relationships', 'attachments.checksums', 'trial_balance', 'account_balances', 'party_balances', 'stock_quantities', 'stock_valuation', 'treasury_balances', 'document_sequences', 'content.custom_field_definitions'] as $key) {
            $this->assertTrue(collect($validation['checks'])->firstWhere('key', $key)['ok'] ?? false, "Missing or failed reconciliation check $key");
        }
        // Before commit the destination is neither registered nor reachable.
        $this->assertNull(CompanyRegistry::entry($slug));
        $this->getJson("/app/$slug/api/browser/bootstrap")->assertNotFound();

        $commit = $this->call_('POST', "/api/licensing/company-migrations/$operation/commit")->assertOk()->assertJsonPath('operation.state', 'committed');
        $claims = app(LicenseSigner::class)->verify($commit->json('certificate'));
        $this->assertSame([$slug], $claims['online_companies']);
        $this->assertSame('online', $claims['company_assignment']['mode']);
        $this->assertSame([], $claims['offline_companies']);
        $this->assertSame(1, LicensedCompany::count(), 'Conversion reuses the single company allocation.');
        $this->assertSame($allocation->id, LicensedCompany::sole()->id);
        $this->assertSame(['online', $slug], [LicensedCompany::sole()->mode, LicensedCompany::sole()->company_key]);
        $this->assertNotNull(LicensedCompany::sole()->reserved_until, 'Offline reservation accounting is preserved until its last signed expiry.');
        $this->assertGreaterThan($revision, $this->license->fresh()->revision);
        $this->assertSame('active', CompanyRegistry::entry($slug)['status'] ?? 'active');
        $this->assertDatabaseHas('license_events', ['event' => 'company.converted'], 'control');
        // Repeating the commit (lost response) is idempotent.
        $this->call_('POST', "/api/licensing/company-migrations/$operation/commit")->assertOk()->assertJsonPath('operation.state', 'committed');
        $this->call_('POST', "/api/licensing/company-migrations/$operation/cancel")->assertStatus(409);

        $db = $this->destination();
        $this->assertSame($source['snapshot']['owner_hash'], $db->table('users')->where('username', 'owner')->value('password'));
        $this->assertSame(['accountant'], $db->table('model_has_roles')->join('roles', 'roles.id', '=', 'model_has_roles.role_id')->where('model_id', $db->table('users')->where('username', 'accountant')->value('id'))->pluck('roles.name')->all());
        $this->assertSame($source['snapshot']['sequences'], $db->table('document_sequences')->orderBy('id')->get()->map(fn ($r) => (array) $r)->all());
        $this->assertSame($source['snapshot']['guide'], $db->table('settings')->where('key', SetupGuideService::KEY)->value('value'));
        $this->assertSame('النيل', json_decode($db->table('entity_custom_data')->value('values_json'), true)['water_source']);
        $this->assertSame(0, $db->table('personal_access_tokens')->count());
        $this->assertSame(1, $db->table('audit_logs')->where('action', 'company_converted')->count());
        $this->assertGreaterThanOrEqual($source['snapshot']['removed_id'], (int) $db->table('sqlite_sequence')->where('name', 'parties')->value('seq'), 'Deleted IDs are never reused.');
        $key = $db->table('attachments')->value('storage_key');
        $this->assertStringStartsWith('companies/'.hash('sha256', $db->getDatabaseName()).'/attachments/', $key);
        $this->assertSame(hash('sha256', '%PDF-1.4 evidence'), hash_file('sha256', Storage::disk('local')->path($key)));

        // The same credentials now work through the browser for the online company.
        config(['licensing.enforce' => true]);
        Auth::forgetGuards();
        $this->postJson("/app/$slug/api/browser/login", ['username' => 'owner', 'password' => 'owner-password'], ['X-Requested-With' => 'XMLHttpRequest'])->assertOk()->assertJsonPath('user.username', 'owner');
    }

    public function test_offline_only_license_staff_device_disabled_flag_and_schema_mismatches_are_blocked(): void
    {
        $operation = (string) Str::uuid();
        DB::connection('control')->table('licenses')->update(['mode' => 'offline']);
        $this->create($operation, ['dry_run' => true])->assertStatus(422)->assertJsonPath('blockers.0.code', 'license_offline_only');
        DB::connection('control')->table('licenses')->update(['mode' => 'hybrid']);
        config(['erp.multi_company' => true]);
        touch($this->dir.'/server-default.sqlite');
        config(['database.connections.tenant' => array_replace(config('database.connections.sqlite'), ['database' => $this->dir.'/server-default.sqlite', 'url' => null]), 'database.default' => 'tenant']);

        app(LicenseService::class)->activate($this->license->id.'.'.$this->license->activation_secret, $this->device(2), '127.0.0.1');
        app(LicenseService::class)->assignCompany(LicensedDevice::findOrFail($this->device(2)['device_id']), 'offline', $this->companyId);
        $codes = collect($this->create($operation, ['dry_run' => true], 2)->assertStatus(422)->json('blockers'))->pluck('code');
        $this->assertContains('not_main_computer', $codes);

        $codes = collect($this->create($operation, ['dry_run' => true, 'migrations' => array_slice($this->migrations(), 0, -1)])->assertStatus(422)->json('blockers'))->pluck('code');
        $this->assertSame(['schema_older'], $codes->all());
        $codes = collect($this->create($operation, ['dry_run' => true, 'migrations' => [...$this->migrations(), '2099_01_01_000000_future']])->json('blockers'))->pluck('code');
        $this->assertSame(['schema_newer'], $codes->all());

        DB::connection('control')->table('control_heartbeats')->update(['seen_at' => now()->subHour()]);
        $this->assertContains('worker_unavailable', collect($this->create($operation, ['dry_run' => true])->json('blockers'))->pluck('code'));

        config(['erp.conversion.enabled' => false]);
        $this->create($operation)->assertStatus(422)->assertJsonPath('blockers.0.code', 'conversion_disabled');
        $this->assertSame(0, CompanyMigration::count());
    }

    public function test_interrupted_uploads_resume_and_damaged_chunks_are_rejected(): void
    {
        $source = $this->sourceCompany();
        config(['erp.conversion.chunk_bytes' => 4096]);
        $operation = (string) Str::uuid();
        $this->create($operation)->assertOk();
        $this->call_('POST', "/api/licensing/company-migrations/$operation/freeze")->assertOk();
        $this->assertGreaterThan(3, (int) ceil(filesize($source['bundle']) / 4096));
        $this->upload($operation, $source['bundle'], stopAfter: 2);
        $this->call_('POST', "/api/licensing/company-migrations/$operation/import")->assertStatus(409);
        $bytes = file_get_contents($source['bundle']);
        // Re-declaring the same snapshot after a restart keeps received parts.
        $this->call_('POST', "/api/licensing/company-migrations/$operation/archive", ['bytes' => strlen($bytes), 'sha256' => hash('sha256', $bytes)])->assertOk()->assertJsonPath('operation.receivedChunks', [0, 1]);
        $path = "/api/licensing/company-migrations/$operation/chunks/2";
        $server = collect($this->signed('PUT', $path))->mapWithKeys(fn ($v, $k) => ['HTTP_'.strtoupper(str_replace('-', '_', $k)) => $v])->all();
        $part = substr($bytes, 2 * 4096, 4096);
        $this->call('PUT', $path, [], [], [], $server + ['HTTP_X_CHUNK_SHA256' => hash('sha256', 'tampered'), 'HTTP_ACCEPT' => 'application/json'], $part)->assertUnprocessable();
        $this->upload($operation, $source['bundle']);
        $this->call_('POST', "/api/licensing/company-migrations/$operation/import")->assertOk()->assertJsonPath('operation.state', 'importing');
    }

    public function test_corrupt_archives_fail_safely_and_can_be_cancelled_without_publishing(): void
    {
        $this->sourceCompany();
        $operation = (string) Str::uuid();
        $corrupt = $this->dir.'/corrupt.zip';
        file_put_contents($corrupt, random_bytes(150 * 1024));
        $this->create($operation)->assertOk();
        $this->call_('POST', "/api/licensing/company-migrations/$operation/freeze")->assertOk();
        $this->upload($operation, $corrupt);
        $this->call_('POST', "/api/licensing/company-migrations/$operation/import")->assertOk();
        $failed = app(CompanyMigrationService::class)->work('test-worker');
        $this->assertSame(['failed', 'import', 'archive_invalid'], [$failed->state, $failed->failed_phase, $failed->failure_code]);
        $this->call_('GET', "/api/licensing/company-migrations/$operation")->assertOk()->assertJsonPath('operation.failure.code', 'archive_invalid');
        $this->assertSame('offline', LicensedCompany::sole()->mode);
        $this->assertSame([], CompanyRegistry::all());
        $this->call_('POST', "/api/licensing/company-migrations/$operation/commit")->assertStatus(409);
        // Safe retry from the failed phase, then pre-commit cancellation.
        app(CompanyMigrationService::class)->retry($failed);
        $this->assertSame('importing', $failed->fresh()->state);
        $this->call_('POST', "/api/licensing/company-migrations/$operation/cancel")->assertOk()->assertJsonPath('operation.state', 'cancelled');
        $this->assertNull(app(CompanyMigrationService::class)->work('test-worker'), 'Cancelled work is never picked up again.');
        $this->assertFileDoesNotExist($this->dir.'/erp_'.CompanyMigrationService::slugFor($this->companyId));
        $this->assertSame('offline', LicensedCompany::sole()->mode);
        // A new operation may start after cancellation.
        $this->create((string) Str::uuid(), ['dry_run' => true])->assertOk();
    }

    public function test_interrupted_workers_and_commits_are_recovered(): void
    {
        $source = $this->sourceCompany();
        $operation = (string) Str::uuid();
        $this->create($operation)->assertOk();
        $this->call_('POST', "/api/licensing/company-migrations/$operation/freeze")->assertOk();
        $this->upload($operation, $source['bundle']);
        $this->call_('POST', "/api/licensing/company-migrations/$operation/import")->assertOk();
        // A worker died holding the lease: nobody else takes it until the lease expires.
        CompanyMigration::whereKey($operation)->update(['lease_owner' => 'dead-worker', 'lease_until' => now()->addMinutes(5)]);
        $this->assertNull(app(CompanyMigrationService::class)->work('second-worker'));
        CompanyMigration::whereKey($operation)->update(['lease_until' => now()->subMinute()]);
        $this->assertSame('ready_to_commit', app(CompanyMigrationService::class)->work('second-worker')->state);

        // Interrupted publication before the central commit: rolled back, still committable.
        $slug = CompanyMigrationService::slugFor($this->companyId);
        CompanyMigration::whereKey($operation)->update(['state' => 'committing', 'lease_until' => now()->subMinute()]);
        CompanyRegistry::put(['slug' => $slug, 'name' => 'Local filters', 'status' => 'migrating', 'migration' => $operation]);
        $this->getJson("/app/$slug/api/browser/bootstrap")->assertStatus(503);
        app(CompanyMigrationService::class)->reconcile();
        $this->assertSame('ready_to_commit', CompanyMigration::find($operation)->state);
        $this->assertNull(CompanyRegistry::entry($slug));

        // Central commit done but the response and registry finalization were lost: reconciliation completes it.
        app(CompanyMigrationService::class)->commit(CompanyMigration::find($operation));
        CompanyRegistry::put(['slug' => $slug, 'name' => 'Local filters', 'status' => 'migrating', 'migration' => $operation]);
        app(CompanyMigrationService::class)->reconcile();
        $this->assertSame('active', CompanyRegistry::entry($slug)['status'] ?? 'active');
        $this->call_('GET', "/api/licensing/company-migrations/$operation")->assertOk()->assertJsonPath('operation.state', 'committed');

        // Temporary uploads are purged 24 hours after completion.
        CompanyMigration::whereKey($operation)->update(['updated_at' => now()->subHours(25)]);
        $this->assertSame(1, app(CompanyMigrationService::class)->purge());
        $this->assertDirectoryDoesNotExist($this->dir.'/conversions/'.$operation);
        $this->assertFileExists($this->dir.'/erp_'.$slug, 'A committed company database is never dropped by purge.');
    }

    public function test_reconciliation_detects_changed_amounts_stock_and_relationships(): void
    {
        $source = $this->sourceCompany();
        $this->convertToReady((string) Str::uuid(), $source['bundle']);
        $transfer = app(\App\Modules\Core\Services\CompanyTransferService::class);
        $extracted = $transfer->extract($source['bundle'], $this->dir.'/verify');
        $db = $this->destination();
        $db->table('journal_lines')->where('debit', '>', 0)->limit(1)->update(['debit' => DB::raw('debit + 0.01')]);
        $db->table('stock_balances')->limit(1)->update(['quantity' => DB::raw('quantity - 1')]);
        $db->statement('PRAGMA foreign_keys = OFF');
        $db->table('journal_lines')->limit(1)->update(['account_id' => 999999]);
        $report = $transfer->validate($transfer->source($extracted['database']), $db, $extracted['source_database']);
        $failed = collect($report['checks'])->where('ok', false)->pluck('key')->all();
        $this->assertFalse($report['ok']);
        foreach (['trial_balance', 'stock_quantities', 'relationships', 'content.journal_lines', 'content.stock_balances'] as $key) {
            $this->assertContains($key, $failed);
        }
    }

    public function test_licensing_dashboard_shows_status_and_offers_safe_retry_and_cancellation(): void
    {
        $this->sourceCompany();
        $operation = (string) Str::uuid();
        file_put_contents($this->dir.'/corrupt.zip', random_bytes(5000));
        $this->create($operation)->assertOk();
        $this->call_('POST', "/api/licensing/company-migrations/$operation/freeze")->assertOk();
        $this->upload($operation, $this->dir.'/corrupt.zip');
        $this->call_('POST', "/api/licensing/company-migrations/$operation/import")->assertOk();
        app(CompanyMigrationService::class)->work('test-worker');
        $migration = CompanyMigration::findOrFail($operation);
        $operator = \App\Control\Models\ControlAdmin::create(['name' => 'Operator', 'email' => 'operator@example.test', 'password' => 'test-only-long-password']);
        Auth::forgetGuards();
        $this->actingAs($operator, 'control')->get('/control/conversions')->assertOk()->assertSee('Local filters');
        \Filament\Facades\Filament::setCurrentPanel(\Filament\Facades\Filament::getPanel('control'));
        \Livewire\Livewire::test(\App\Control\Resources\Pages\ListConversions::class)->assertCanSeeTableRecords([$migration])
            ->callAction(\Filament\Actions\Testing\TestAction::make('retry')->table($migration));
        $this->assertSame('importing', $migration->fresh()->state);
        \Livewire\Livewire::test(\App\Control\Resources\Pages\ListConversions::class)->callAction(\Filament\Actions\Testing\TestAction::make('cancel')->table($migration));
        $this->assertSame('cancelled', $migration->fresh()->state);
        $this->assertDatabaseHas('license_events', ['event' => 'company.conversion_cancelled'], 'control');
    }

    public function test_a_frozen_local_company_refuses_ordinary_writes_but_stays_readable(): void
    {
        config(['erp.frozen' => true]);
        Auth::forgetGuards();
        $this->actingAs($this->admin, 'sanctum');
        $this->getJson('/api/parties')->assertOk();
        $this->postJson('/api/parties', ['is_customer' => true, 'name' => 'During move'])->assertStatus(423)->assertJsonPath('code', 'company_frozen');
        $this->withHeader('X-Manzoma-LAN', '1')->putJson('/api/settings', ['company.name' => 'Changed'])->assertStatus(423);
        $this->postJson('/api/auth/verify-password', ['password' => 'secret123'])->assertOk();
        $this->artisan('erp:maintenance-scan')->assertSuccessful();
        $this->assertDatabaseMissing('parties', ['name' => 'During move']);
    }

    public function test_released_converted_allocations_wait_for_their_last_offline_expiry(): void
    {
        $company = LicensedCompany::sole();
        $company->update(['mode' => 'online', 'company_key' => 'company_converted']);
        $this->expectException(\Illuminate\Validation\ValidationException::class);
        app(LicenseService::class)->releaseCompany($company->fresh());
    }

    /** Disposable MySQL settings, refusing anything that is not clearly a verification database. */
    private function mysqlVerification(): array
    {
        if (getenv('CONVERSION_TEST_MYSQL') !== 'true') {
            $this->markTestSkipped('Requires CONVERSION_TEST_MYSQL=true, DB_CONNECTION=mysql with DB_DATABASE=erp_conversion_verify_* and CONVERSION_TEST_PREFIX=erp_conversion_verify_.');
        }
        $prefix = (string) getenv('CONVERSION_TEST_PREFIX');
        $admin = (string) config('database.connections.mysql.database');
        if (! str_starts_with($prefix, 'erp_conversion_verify_') || ! str_starts_with($admin, 'erp_conversion_verify_')) {
            throw new \RuntimeException('Refusing an unsafe conversion test database name.');
        }

        // A separate admin connection: DDL must not commit the test's own rollback transaction.
        config(['database.connections.verification_admin' => config('database.connections.mysql')]);
        DB::purge('verification_admin');

        return [$prefix, $admin];
    }

    public function test_mysql_conversion_uses_an_isolated_server_database(): void
    {
        [$prefix] = $this->mysqlVerification();
        $source = $this->sourceCompany();
        config(['database.default' => 'verification_admin', 'erp.company_db_prefix' => $prefix]);
        $slug = CompanyMigrationService::slugFor($this->companyId);
        try {
            $operation = (string) Str::uuid();
            $this->convertToReady($operation, $source['bundle']);
            $this->assertTrue(CompanyMigration::findOrFail($operation)->validation['ok']);
            $this->call_('POST', "/api/licensing/company-migrations/$operation/commit")->assertOk()->assertJsonPath('operation.state', 'committed');
            config(['database.connections.verify_mysql' => array_replace(config('database.connections.mysql'), ['database' => $prefix.$slug])]);
            $db = DB::connection('verify_mysql');
            $this->assertSame($source['snapshot']['owner_hash'], $db->table('users')->where('username', 'owner')->value('password'));
            $this->assertTrue(Hash::check('owner-password', $db->table('users')->where('username', 'owner')->value('password')));
            $this->assertSame($source['snapshot']['sequences'], $db->table('document_sequences')->orderBy('id')->get()->map(fn ($r) => (array) $r)->all());
            $this->assertSame('النيل', json_decode($db->table('entity_custom_data')->value('values_json'), true)['water_source']);
            $this->assertSame('عميل — “Unicode” ✓', $db->table('parties')->where('name', 'like', 'عميل%')->value('name'));
            $next = $db->selectOne('SELECT AUTO_INCREMENT AS n FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?', [$prefix.$slug, 'parties'])->n;
            $this->assertGreaterThan($source['snapshot']['removed_id'], (int) $next, 'Deleted IDs are never reused on MySQL.');
            // Browser sign-in works on the converted MySQL company.
            config(['licensing.enforce' => true]);
            Auth::forgetGuards();
            $this->postJson("/app/$slug/api/browser/login", ['username' => 'owner', 'password' => 'owner-password'], ['X-Requested-With' => 'XMLHttpRequest'])->assertOk();
        } finally {
            DB::purge('verify_mysql');
            DB::connection('verification_admin')->statement('DROP DATABASE IF EXISTS `'.$prefix.$slug.'`');
        }
    }

    /** Two simultaneous commits of one operation: exactly one allocation change, no second company. */
    public function test_mysql_concurrent_commits_publish_once(): void
    {
        [$prefix, $admin] = $this->mysqlVerification();
        if (getenv('CONTROL_TEST_MYSQL') !== 'true' || ! str_starts_with((string) getenv('CONTROL_TEST_DATABASE'), 'erp_license_verification_')) {
            $this->markTestSkipped('Concurrent commits need the shared MySQL control database (CONTROL_TEST_MYSQL=true, CONTROL_TEST_DATABASE=erp_license_verification_*).');
        }
        $source = $this->sourceCompany();
        // Re-create the control state on MySQL so separate processes share it.
        config(['database.connections.control' => array_replace(config('database.connections.mysql'), ['database' => (string) getenv('CONTROL_TEST_DATABASE')])]);
        DB::purge('control');
        Artisan::call('migrate:fresh', ['--database' => 'control', '--path' => 'database/control', '--force' => true]);
        $this->license = app(LicenseService::class)->save(['customer_name' => 'Filter company', 'mode' => 'hybrid', 'status' => 'active', 'max_companies' => 1, 'max_devices' => 2, 'expires_at' => now()->addYear()->toIso8601String()]);
        app(LicenseService::class)->activate($this->license->id.'.'.$this->license->activation_secret, $this->device(1), '127.0.0.1');
        app(LicenseService::class)->reserveOffline(LicensedDevice::findOrFail($this->device(1)['device_id']), $this->companyId);
        app(CompanyMigrationService::class)->heartbeat();
        config(['database.default' => 'verification_admin', 'erp.company_db_prefix' => $prefix, 'erp.companies_registry' => $this->dir.'/companies.json']);
        $slug = CompanyMigrationService::slugFor($this->companyId);
        try {
            $operation = (string) Str::uuid();
            $this->convertToReady($operation, $source['bundle']);
            $code = 'require "vendor/autoload.php"; $app=require "bootstrap/app.php"; $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap(); try { $r = app(App\Control\Services\CompanyMigrationService::class)->commit(App\Control\Models\CompanyMigration::findOrFail($argv[1])); echo $r["operation"]["state"]; } catch (Throwable $e) { echo "refused"; }';
            $mysql = config('database.connections.mysql');
            $env = ['APP_ENV' => 'testing', 'APP_URL' => 'https://erp.test', 'ERP_CONTROL_ENABLED' => 'true', 'ERP_MULTI_COMPANY' => 'true', 'ERP_COMPANY_DB_PREFIX' => $prefix, 'ERP_COMPANIES_REGISTRY' => $this->dir.'/companies.json',
                'DB_CONNECTION' => 'mysql', 'DB_DATABASE' => $admin, 'DB_HOST' => (string) $mysql['host'], 'DB_PORT' => (string) $mysql['port'], 'DB_USERNAME' => (string) $mysql['username'], 'DB_PASSWORD' => (string) $mysql['password'],
                'CONTROL_DB_CONNECTION' => 'mysql', 'CONTROL_DB_HOST' => (string) $mysql['host'], 'CONTROL_DB_PORT' => (string) $mysql['port'], 'CONTROL_DB_DATABASE' => (string) getenv('CONTROL_TEST_DATABASE'), 'CONTROL_DB_USERNAME' => (string) $mysql['username'], 'CONTROL_DB_PASSWORD' => (string) $mysql['password'],
                'ERP_LICENSE_PRIVATE_KEY' => config('licensing.private_key'), 'ERP_LICENSE_PUBLIC_KEY' => config('licensing.public_key'), 'ERP_LICENSE_ISSUER' => 'https://erp.test'];
            $processes = [];
            foreach ([1, 2] as $n) {
                $process = new \Symfony\Component\Process\Process([PHP_BINARY, '-r', $code, $operation], base_path(), $env + ['ERP_STORAGE_PATH' => $this->dir.'/storage-'.$n]);
                $process->start();
                $processes[] = $process;
            }
            $results = [];
            foreach ($processes as $process) {
                $process->wait();
                $this->assertTrue($process->isSuccessful(), $process->getErrorOutput());
                $results[] = trim($process->getOutput());
            }
            $this->assertContains('committed', $results);
            $this->assertSame(1, LicensedCompany::count());
            $this->assertSame(['online', $slug], [LicensedCompany::sole()->mode, LicensedCompany::sole()->company_key]);
            $this->assertSame(1, DB::connection('control')->table('license_events')->where('event', 'company.converted')->count(), 'The allocation changed exactly once.');
            $this->assertSame('committed', CompanyMigration::findOrFail($operation)->state);
        } finally {
            DB::connection('verification_admin')->statement('DROP DATABASE IF EXISTS `'.$prefix.$slug.'`');
        }
    }
}
