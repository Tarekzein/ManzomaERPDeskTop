<?php

namespace App\Modules\Core\Console;

use App\Control\Models\CompanyMigration;
use App\Control\Models\License;
use App\Control\Models\LicensedDevice;
use App\Control\Services\CompanyMigrationService;
use App\Control\Services\LicenseService;
use App\Control\Services\LicenseSigner;
use App\Models\User;
use App\Modules\Core\Services\BackupService;
use App\Modules\Core\Services\DemoDataService;
use App\Modules\Core\Services\InstallService;
use App\Modules\Core\Services\SettingsService;
use App\Support\CompanyRegistry;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Spatie\Permission\PermissionRegistrar;
use Symfony\Component\Process\Process;

/**
 * Local test data for browser access and offline-to-online conversion.
 *
 * Everything created is labelled with a marker in the license notes and uses
 * the demo_ / company_ slugs under the configured company database prefix;
 * --fresh removes only those labelled records and databases. Never available
 * in production.
 */
class DemoOnlineCommand extends Command
{
    public const MARKER = '[manzoma-demo]';

    protected $signature = 'erp:demo-online {--fresh : Remove previous demo licenses, companies and databases first}';

    protected $description = 'Seed demo licenses, online companies and conversions for testing browser access and moving companies online (local only)';

    public function handle(): int
    {
        if (app()->environment('production')) {
            $this->error('Demo seeding is never available in production.');

            return self::FAILURE;
        }
        if (! config('licensing.control_enabled') || ! config('erp.multi_company') || ! in_array(DB::connection()->getDriverName(), ['mysql', 'mariadb'], true)) {
            $this->error('Requires ERP_CONTROL_ENABLED=true, ERP_MULTI_COMPANY=true and a MySQL/MariaDB DB_CONNECTION.');

            return self::FAILURE;
        }
        $prefix = (string) config('erp.company_db_prefix');
        if (! preg_match('/^[a-z0-9_]{2,30}_$/', $prefix)) {
            $this->error('Set ERP_COMPANY_DB_PREFIX to a dedicated prefix such as erp_desktop_.');

            return self::FAILURE;
        }
        Artisan::call('erp:control-migrate', [], $this->output);
        if ($this->option('fresh')) {
            $this->clean();
        } elseif (License::where('notes', 'like', '%'.self::MARKER.'%')->exists()) {
            $this->warn('Demo data already exists. Run with --fresh to recreate it.');
            $this->summary();

            return self::SUCCESS;
        }

        $licenses = app(LicenseService::class);
        $year = now()->addYear()->toIso8601String();

        // A. Online license with two companies: full demo data + a second tenant with the same owner username.
        $online = $licenses->save(['customer_name' => 'Demo — online companies', 'mode' => 'online', 'status' => 'active', 'max_companies' => 2, 'max_devices' => 3, 'expires_at' => $year, 'notes' => self::MARKER.' Browser access and desktop server connections.']);
        $this->company('demo_filters', 'النيل لفلاتر المياه', 'Nile Water Filters', 'Demo-Owner-1', $online, true);
        $this->company('demo_second', 'شركة الاختبار الثانية', 'Second Test Company', 'Second-Owner-2', $online, false);

        // B. Licenses for testing the desktop flows.
        $licenses->save(['customer_name' => 'Demo — hybrid (create a local company, then move it online)', 'mode' => 'hybrid', 'status' => 'active', 'max_companies' => 1, 'max_devices' => 3, 'expires_at' => $year, 'notes' => self::MARKER.' Activate a desktop, create a company on that computer, then Settings → Move company online.']);
        $licenses->save(['customer_name' => 'Demo — offline only (move online is blocked)', 'mode' => 'offline', 'status' => 'active', 'max_companies' => 1, 'max_devices' => 2, 'expires_at' => $year, 'notes' => self::MARKER.' Shows the “ask for a hybrid license” instruction.']);

        // C. Conversions run through the real pipeline from a simulated main computer.
        app(CompanyMigrationService::class)->heartbeat();
        $this->conversion('Demo — company already moved online', 'مخازن الدلتا (تم نقلها أونلاين)', true);
        $this->conversion('Demo — failed move (try Retry / Cancel in /control)', 'شركة نقل متعثر', false);

        $this->summary();

        return self::SUCCESS;
    }

    private function company(string $slug, string $name, string $nameEn, string $password, License $license, bool $demo): void
    {
        $this->line("Creating $slug …");
        // A separate process keeps this command's own database connection untouched.
        $process = new Process([PHP_BINARY, base_path('artisan'), 'erp:company', $slug, $name, '--license='.$license->id, '--admin-username=owner', ...($demo ? ['--demo'] : [])], base_path(), ['ERP_ADMIN_PASSWORD' => $password]);
        $process->setTimeout(900)->mustRun();
        $this->withCompany($slug, function () use ($nameEn) {
            app(SettingsService::class)->set('company.name_en', $nameEn);
            $owner = User::query()->where('username', 'owner')->firstOrFail();
            if (! User::query()->where('username', 'tech')->exists()) {
                $tech = User::query()->create(['name' => 'فني الصيانة', 'username' => 'tech', 'password' => 'password', 'branch_id' => $owner->branch_id]);
                $tech->assignRole('technician');
            }
        });
    }

    private function withCompany(string $slug, callable $callback): void
    {
        $connection = config('database.default');
        $database = config("database.connections.$connection.database");
        config(["database.connections.$connection.database" => config('erp.company_db_prefix').$slug]);
        DB::purge($connection);
        app(SettingsService::class)->flush();
        app(PermissionRegistrar::class)->forgetCachedPermissions();
        try {
            $callback();
        } finally {
            config(["database.connections.$connection.database" => $database]);
            DB::purge($connection);
            app(SettingsService::class)->flush();
            app(PermissionRegistrar::class)->forgetCachedPermissions();
        }
    }

    /** A simulated main computer with a local SQLite company, moved online (or failing) through the real services. */
    private function conversion(string $customer, string $companyName, bool $succeed): void
    {
        $this->line("Simulating: $customer …");
        $licenses = app(LicenseService::class);
        $migrations = app(CompanyMigrationService::class);
        $license = $licenses->save(['customer_name' => $customer, 'mode' => 'hybrid', 'status' => 'active', 'max_companies' => 1, 'max_devices' => 2, 'expires_at' => now()->addYear()->toIso8601String(), 'notes' => self::MARKER.' Simulated main computer.']);
        $key = openssl_pkey_new(['private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA]);
        $public = openssl_pkey_get_details($key)['key'];
        $deviceId = hash('sha256', $public);
        $machine = hash('sha256', 'demo-machine-'.$deviceId);
        openssl_sign(implode("\n", ['manzoma-device-v1', $deviceId, $machine]), $proof, $key, OPENSSL_ALGO_SHA256);
        $licenses->activate($license->id.'.'.$license->activation_secret, ['device_id' => $deviceId, 'public_key' => $public, 'machine_hash' => $machine, 'name' => 'Demo main computer', 'platform' => 'demo', 'existing_companies' => [], 'proof' => LicenseSigner::encode($proof)], '127.0.0.1');
        $device = LicensedDevice::findOrFail($deviceId);
        $companyId = (string) Str::uuid();
        $licenses->reserveOffline($device, $companyId);
        $licenses->confirmOffline($device->fresh(), [['id' => $companyId, 'name' => $companyName]]);
        $device = $device->fresh();

        $work = storage_path('app/demo-conversion-'.bin2hex(random_bytes(4)));
        mkdir($work, 0700, true);
        $archive = null;
        try {
            [$archive, $schema] = $succeed ? $this->localCompany($work, $companyName) : [$this->corruptArchive($work), app(\App\Modules\Core\Services\CompanyTransferService::class)->serverMigrations()];
            $operation = (string) Str::uuid();
            $result = $migrations->preflight($device, ['operation_id' => $operation, 'company_id' => $companyId, 'company_name' => $companyName, 'estimated_bytes' => filesize($archive), 'migrations' => $schema], true);
            if (! $result['ok']) {
                throw new \RuntimeException('Preflight blocked: '.implode(' ', array_column($result['blockers'], 'message')));
            }
            $migration = CompanyMigration::findOrFail($operation);
            $migrations->freeze($migration);
            $bytes = file_get_contents($archive);
            $migration = $migrations->declareArchive($migration->fresh(), strlen($bytes), hash('sha256', $bytes));
            foreach (str_split($bytes, $migration->chunk_bytes) as $index => $chunk) {
                $migration = $migrations->storeChunk($migration->fresh(), $index, $chunk, hash('sha256', $chunk));
            }
            $migrations->startImport($migration->fresh());
            $processed = $migrations->work('demo-seeder');
            if ($succeed) {
                if ($processed?->state !== 'ready_to_commit') {
                    throw new \RuntimeException('Demo conversion did not reconcile: '.($processed?->failure_message ?? 'unknown'));
                }
                $migrations->commit($processed, $device);
            }
        } finally {
            exec('rm -rf '.escapeshellarg($work));
            if ($archive && is_file($archive)) {
                @unlink($archive); // The snapshot bundle is written to the backups folder.
            }
        }
    }

    /** @return array{0: string, 1: array<int, string>} archive path and migration names */
    private function localCompany(string $work, string $name): array
    {
        $file = $work.'/company.sqlite';
        touch($file);
        $previous = DB::getDefaultConnection();
        $prefix = config('cache.prefix');
        config(['database.connections.demo_source' => array_replace(config('database.connections.sqlite'), ['database' => $file, 'url' => null, 'foreign_key_constraints' => true]), 'cache.prefix' => 'erp_demo_source_']);
        DB::setDefaultConnection('demo_source');
        app(SettingsService::class)->flush();
        app(PermissionRegistrar::class)->forgetCachedPermissions();
        try {
            Artisan::call('migrate', ['--database' => 'demo_source', '--force' => true]);
            $owner = app(InstallService::class)->install(['company_name' => $name, 'company_name_en' => 'Delta Stores (moved online)', 'admin_username' => 'owner', 'admin_password' => 'Moved-Owner-3', 'vat_rate' => 14]);
            Auth::setUser($owner);
            app(DemoDataService::class)->seed();
            $bundle = app(BackupService::class)->bundle();

            return [$bundle['path'], DB::table('migrations')->orderBy('migration')->pluck('migration')->all()];
        } finally {
            Auth::forgetGuards();
            DB::purge('demo_source');
            DB::setDefaultConnection($previous);
            config(['cache.prefix' => $prefix]);
            app(SettingsService::class)->flush();
            app(PermissionRegistrar::class)->forgetCachedPermissions();
        }
    }

    private function corruptArchive(string $work): string
    {
        file_put_contents($work.'/corrupt.zip', random_bytes(96 * 1024));

        return $work.'/corrupt.zip';
    }

    /** Remove only labelled demo records and their databases. */
    private function clean(): void
    {
        $control = DB::connection('control');
        $prefix = (string) config('erp.company_db_prefix');
        $admin = DB::connection(config('database.default'));
        foreach (License::where('notes', 'like', '%'.self::MARKER.'%')->get() as $license) {
            $slugs = $control->table('licensed_companies')->where('license_id', $license->id)->where('mode', 'online')->pluck('company_key')->all();
            $migrations = $control->table('company_migrations')->where('license_id', $license->id)->get();
            $slugs = array_unique([...$slugs, ...$migrations->pluck('destination_slug')->all()]);
            foreach ($slugs as $slug) {
                if (! preg_match('/^(demo_[a-z0-9_]+|company_[a-f0-9]{32})$/', $slug)) {
                    continue;
                }
                $admin->statement('DROP DATABASE IF EXISTS `'.$prefix.$slug.'`');
                CompanyRegistry::forget($slug);
                $control->table('company_user_sessions')->where('company_key', $slug)->delete();
            }
            foreach ($migrations as $migration) {
                exec('rm -rf '.escapeshellarg(rtrim((string) config('erp.conversion.storage_path'), '/').'/'.$migration->id));
            }
            $devices = $control->table('licensed_devices')->where('license_id', $license->id)->pluck('id');
            $control->transaction(function () use ($control, $license, $devices) {
                $control->table('company_migrations')->where('license_id', $license->id)->delete();
                $control->table('company_registrations')->where('license_id', $license->id)->delete();
                $control->table('device_nonces')->whereIn('device_id', $devices)->delete();
                $control->table('licensed_devices')->whereIn('id', $devices)->update(['company_id' => null]);
                $control->table('licensed_companies')->where('license_id', $license->id)->delete();
                $control->table('licensed_devices')->whereIn('id', $devices)->delete();
                $control->table('license_events')->where('license_id', $license->id)->delete();
                $control->table('licenses')->where('id', $license->id)->delete();
            });
            $this->line('Removed demo license: '.$license->customer_name);
        }
    }

    private function summary(): void
    {
        $base = rtrim((string) config('app.url'), '/');
        $this->newLine();
        $this->info('Browser companies (sign in at the link):');
        $rows = [];
        foreach (License::where('notes', 'like', '%'.self::MARKER.'%')->with('companies')->get() as $license) {
            foreach ($license->companies->where('mode', 'online') as $company) {
                $password = match (true) {
                    $company->company_key === 'demo_filters' => 'Demo-Owner-1 (staff: ahmed, karim, hany, mona, mahmoud, sara, tech / password)',
                    $company->company_key === 'demo_second' => 'Second-Owner-2 (tech / password)',
                    default => 'Moved-Owner-3 (staff: ahmed, karim, hany, mona, mahmoud, sara / password)',
                };
                $rows[] = [$company->name, $base.'/app/'.$company->company_key, 'owner', $password];
            }
        }
        $this->table(['Company', 'Website', 'User', 'Password'], $rows);
        $this->info('Desktop activation keys:');
        $keys = [];
        foreach (License::where('notes', 'like', '%'.self::MARKER.'%')->where('mode', '!=', 'online')->whereDoesntHave('devices')->get() as $license) {
            $keys[] = [$license->customer_name, app(LicenseService::class)->activationKey($license)];
        }
        foreach (License::where('notes', 'like', '%'.self::MARKER.'%')->where('mode', 'online')->get() as $license) {
            $keys[] = [$license->customer_name.' (connect a desktop to demo_filters / demo_second)', app(LicenseService::class)->activationKey($license)];
        }
        $this->table(['License', 'Activation key'], $keys);
        $this->line('Licensing dashboard: '.$base.'/control → “Company moves online” shows the completed and the failed move.');
    }
}
