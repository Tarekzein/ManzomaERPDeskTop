<?php

namespace App\Control\Services;

use App\Control\Models\CompanyMigration;
use App\Control\Models\License;
use App\Control\Models\LicensedCompany;
use App\Control\Models\LicensedDevice;
use App\Modules\Core\Services\CompanyTransferService;
use App\Modules\Core\Services\SettingsService;
use App\Support\CompanyRegistry;
use App\Support\TransferException;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Spatie\Permission\PermissionRegistrar;

/**
 * Durable offline-to-online company conversion.
 *
 * preflight → frozen → uploading → importing → validating → ready_to_commit → committing → committed
 * (+ failed with its phase, + cancelled before commit)
 *
 * Every operation is bound to its original license, device and company and is
 * idempotent by the desktop's operation UUID. Imports run in a worker that
 * claims work from the control database with a lease; interrupted workers are
 * recovered when the lease expires. The destination stays unpublished until
 * commit, which reuses the company's existing license allocation.
 */
class CompanyMigrationService
{
    public const HEARTBEAT = 'company-migrations-worker';

    public function __construct(private readonly LicenseService $licenses, private readonly CompanyTransferService $transfer) {}

    private function control()
    {
        return DB::connection('control');
    }

    public static function slugFor(string $companyKey): string
    {
        return 'company_'.str_replace('-', '', strtolower($companyKey));
    }

    public function destination(string $slug): array
    {
        $server = rtrim((string) config('licensing.issuer'), '/');

        return ['slug' => $slug, 'serverUrl' => $server, 'url' => rtrim((string) config('app.url'), '/').'/app/'.$slug];
    }

    public function limits(): array
    {
        return ['chunkBytes' => (int) config('erp.conversion.chunk_bytes'), 'maxBytes' => (int) config('erp.conversion.max_bytes')];
    }

    private function directory(CompanyMigration|string $migration): string
    {
        $id = is_string($migration) ? $migration : $migration->id;

        return rtrim((string) config('erp.conversion.storage_path'), '/').'/'.$id;
    }

    private function uploadPath(CompanyMigration $migration): string
    {
        return $this->directory($migration).'/upload.zip';
    }

    // ── Preflight and creation ──────────────────────────────────────────

    /**
     * @param  array{operation_id: string, company_id: string, company_name: string, estimated_bytes: int, migrations: array<int, string>}  $data
     */
    public function preflight(LicensedDevice $device, array $data, bool $create): array
    {
        $existing = CompanyMigration::find($data['operation_id']);
        if ($existing) {
            $this->assertBound($existing, $device);

            return ['ok' => true, 'blockers' => [], 'operation' => $this->status($existing), 'destination' => $this->destination($existing->destination_slug), 'limits' => $this->limits()];
        }
        $slug = self::slugFor($data['company_id']);
        $blockers = $this->blockers($device, $data, $slug);
        $result = ['ok' => ! $blockers, 'blockers' => $blockers, 'destination' => $this->destination($slug), 'limits' => $this->limits(), 'operation' => null];
        if ($blockers || ! $create) {
            return $result;
        }

        $migration = $this->control()->transaction(function () use ($device, $data, $slug) {
            $license = License::whereKey($device->license_id)->lockForUpdate()->firstOrFail();
            $company = LicensedCompany::whereKey($device->fresh()->company_id)->lockForUpdate()->firstOrFail();
            if ($duplicate = CompanyMigration::find($data['operation_id'])) {
                return $duplicate;
            }
            $active = CompanyMigration::where('licensed_company_id', $company->id)->whereIn('state', CompanyMigration::ACTIVE)->first();
            abort_if($active, 409, 'Another move of this company is already in progress.');
            $migration = CompanyMigration::create([
                'id' => $data['operation_id'], 'license_id' => $license->id, 'licensed_company_id' => $company->id, 'device_id' => $device->id,
                'source_company_key' => $company->company_key, 'company_name' => mb_substr($data['company_name'], 0, 120), 'destination_slug' => $slug,
                'state' => 'preflight', 'chunk_bytes' => (int) config('erp.conversion.chunk_bytes'), 'upload_bytes' => max(0, (int) $data['estimated_bytes']),
                'source_schema' => ['migrations' => array_values($data['migrations'])], 'progress' => ['phase' => 'preflight'],
            ]);
            $this->licenses->audit($license->id, 'company.conversion_started', ['operation_id' => $migration->id, 'company_key' => $company->company_key, 'slug' => $slug]);

            return $migration;
        }, 3);
        $this->assertBound($migration, $device);
        $result['operation'] = $this->status($migration);

        return $result;
    }

    /** @return array<int, array{code: string, message: string}> */
    private function blockers(LicensedDevice $device, array $data, string $slug): array
    {
        $blockers = [];
        $add = function (string $code, string $message) use (&$blockers) {
            $blockers[] = ['code' => $code, 'message' => __($message)];
        };
        if (! config('erp.conversion.enabled')) {
            $add('conversion_disabled', 'Moving companies online is not enabled on this server yet. Contact your license administrator.');

            return $blockers;
        }
        $license = $device->license;
        if ($license->status !== 'active' || $license->expires_at->isPast()) {
            $add('license_inactive', 'The license is expired, suspended or revoked. Renew it before moving the company online.');
        } elseif ($license->mode === 'offline') {
            $add('license_offline_only', 'This license allows offline companies only. Ask your license administrator to change it to hybrid (online and offline), then try again.');
        }
        $company = $device->assignedCompany;
        if ($device->status !== 'active' || ! $company || $company->license_id !== $license->id || $company->mode !== 'offline' || $company->company_key !== $data['company_id'] || $company->device_id !== $device->id) {
            $add('not_main_computer', 'Only the main computer that owns this company can move it online. Staff computers connect to the main computer instead.');
        }
        if (! config('erp.multi_company') || ! $this->supportedDriver()) {
            $add('server_unsupported', 'The server is not configured for online companies (multi-company MySQL or MariaDB is required).');
        } elseif ($this->databaseExists($slug) || CompanyRegistry::entry($slug) || LicensedCompany::where('mode', 'online')->where('company_key', $slug)->exists()) {
            $add('destination_exists', 'A server company already uses this company’s address. Contact your license administrator.');
        }
        if ((int) $data['estimated_bytes'] > (int) config('erp.conversion.max_bytes')) {
            $add('archive_too_large', 'The company data is larger than the 10 GiB conversion limit.');
        }
        $free = @disk_free_space(is_dir((string) config('erp.conversion.storage_path')) ? config('erp.conversion.storage_path') : storage_path());
        if ($free !== false && $free < max(1, (int) $data['estimated_bytes']) * 3 + 64 * 1024 * 1024) {
            $add('storage_insufficient', 'The server does not have enough free storage for this company. Contact your server administrator.');
        }
        if (! $this->workerHealthy()) {
            $add('worker_unavailable', 'The server’s conversion worker is not running. Contact your server administrator and try again later.');
        }
        foreach ($this->transfer->schemaBlockers($data['migrations']) as $blocker) {
            $add($blocker['code'], $blocker['message']);
        }
        if ($company && CompanyMigration::where('licensed_company_id', $company->id)->whereIn('state', CompanyMigration::ACTIVE)->exists()) {
            $add('migration_in_progress', 'A move of this company is already in progress on this server.');
        }

        return $blockers;
    }

    private function supportedDriver(): bool
    {
        $driver = DB::connection(config('database.default'))->getDriverName();

        return in_array($driver, ['mysql', 'mariadb'], true) || ($driver === 'sqlite' && (config('erp.sqlite_companies') || app()->environment('testing')));
    }

    public function workerHealthy(): bool
    {
        $seen = $this->control()->table('control_heartbeats')->where('name', self::HEARTBEAT)->value('seen_at');

        return $seen && now()->subSeconds((int) config('erp.conversion.worker_heartbeat_seconds'))->lessThanOrEqualTo($seen);
    }

    public function heartbeat(): void
    {
        $this->control()->table('control_heartbeats')->upsert([['name' => self::HEARTBEAT, 'seen_at' => now()]], ['name'], ['seen_at']);
    }

    /** Every request is bound to the original license, device and company allocation. */
    public function assertBound(CompanyMigration $migration, LicensedDevice $device): void
    {
        abort_unless($migration->device_id === $device->id && $migration->license_id === $device->license_id && $migration->licensed_company_id === $device->fresh()->company_id, 403, 'This conversion belongs to another device or company.');
    }

    public function find(LicensedDevice $device, string $id): CompanyMigration
    {
        $migration = CompanyMigration::find($id);
        abort_unless($migration, 404, 'Unknown conversion.');
        $this->assertBound($migration, $device);

        return $migration;
    }

    // ── Freeze and upload ───────────────────────────────────────────────

    public function freeze(CompanyMigration $migration): CompanyMigration
    {
        return $this->transition($migration, ['preflight', 'frozen'], function (CompanyMigration $m) {
            if ($m->state === 'preflight') {
                $m->fill(['state' => 'frozen', 'frozen_at' => now(), 'progress' => ['phase' => 'backup']]);
            }
        });
    }

    public function declareArchive(CompanyMigration $migration, int $bytes, string $checksum): CompanyMigration
    {
        abort_unless($bytes > 0 && preg_match('/^[a-f0-9]{64}$/', $checksum), 422, 'Invalid archive description.');
        abort_if($bytes > (int) config('erp.conversion.max_bytes'), 422, 'The company data is larger than the 10 GiB conversion limit.');

        return $this->transition($migration, ['frozen', 'uploading'], function (CompanyMigration $m) use ($bytes, $checksum) {
            if ($m->state === 'uploading' && $m->upload_checksum === $checksum && $m->upload_bytes === $bytes) {
                return; // Resuming the same snapshot keeps already received chunks.
            }
            @unlink($this->uploadPath($m));
            $m->fill(['state' => 'uploading', 'upload_bytes' => $bytes, 'upload_checksum' => $checksum, 'chunk_count' => (int) ceil($bytes / $m->chunk_bytes),
                'received_chunks' => [], 'received_bytes' => 0, 'progress' => ['phase' => 'upload']]);
        });
    }

    public function storeChunk(CompanyMigration $migration, int $index, string $body, string $checksum): CompanyMigration
    {
        abort_unless($migration->state === 'uploading', 409, 'This conversion is not accepting uploads.');
        abort_unless($index >= 0 && $index < $migration->chunk_count, 422, 'Invalid chunk number.');
        $expected = $index === $migration->chunk_count - 1 ? $migration->upload_bytes - $index * $migration->chunk_bytes : $migration->chunk_bytes;
        abort_unless(strlen($body) === $expected, 422, 'The chunk size is wrong.');
        abort_unless(hash_equals(strtolower($checksum), hash('sha256', $body)), 422, 'The chunk was damaged in transit. It will be sent again.');
        $directory = $this->directory($migration);
        // Chunks may arrive in parallel; creating the folder must not race.
        abort_if(! is_dir($directory) && ! @mkdir($directory, 0700, true) && ! is_dir($directory), 500, 'Cannot store the upload.');
        $handle = fopen($this->uploadPath($migration), 'c+');
        abort_unless($handle && flock($handle, LOCK_EX), 500, 'Cannot store the upload.');
        try {
            fseek($handle, $index * $migration->chunk_bytes);
            abort_unless(fwrite($handle, $body) === strlen($body), 500, 'Cannot store the upload.');
            fflush($handle);
        } finally {
            flock($handle, LOCK_UN);
            fclose($handle);
        }

        return $this->transition($migration, ['uploading'], function (CompanyMigration $m) use ($index, $expected) {
            $received = $m->received_chunks ?? [];
            if (! in_array($index, $received, true)) {
                $received[] = $index;
                sort($received);
                $m->received_bytes += $expected;
            }
            $m->received_chunks = $received;
        });
    }

    /** Verify the complete upload and queue the import for the worker. */
    public function startImport(CompanyMigration $migration): CompanyMigration
    {
        if (in_array($migration->state, ['importing', 'validating', 'ready_to_commit', 'committing', 'committed'], true)) {
            return $migration;
        }
        abort_unless($migration->state === 'uploading' && count($migration->received_chunks ?? []) === $migration->chunk_count, 409, 'Upload every part of the company archive first.');
        $path = $this->uploadPath($migration);
        if (! is_file($path) || filesize($path) !== $migration->upload_bytes || ! hash_equals((string) $migration->upload_checksum, hash_file('sha256', $path))) {
            // Start the upload again rather than importing an inconsistent archive.
            $this->transition($migration, ['uploading'], fn (CompanyMigration $m) => $m->fill(['received_chunks' => [], 'received_bytes' => 0]));
            abort(422, 'The uploaded archive does not match its checksum. It will be uploaded again.');
        }

        return $this->transition($migration, ['uploading'], fn (CompanyMigration $m) => $m->fill(['state' => 'importing', 'uploaded_at' => now(), 'lease_owner' => null, 'lease_until' => null, 'progress' => ['phase' => 'import', 'message' => 'queued']]));
    }

    // ── Worker ──────────────────────────────────────────────────────────

    /** Claim and process one queued conversion. Returns the processed operation, if any. */
    public function work(string $owner): ?CompanyMigration
    {
        $this->heartbeat();
        $this->reconcile();
        $claimed = $this->control()->transaction(function () use ($owner) {
            $migration = CompanyMigration::whereIn('state', ['importing', 'validating'])
                ->where(fn ($q) => $q->whereNull('lease_until')->orWhere('lease_until', '<', now()))
                ->orderBy('updated_at')->lockForUpdate()->first();
            if (! $migration) {
                return null;
            }
            $migration->fill(['lease_owner' => $owner, 'lease_until' => now()->addMinutes((int) config('erp.conversion.lease_minutes')), 'attempts' => $migration->attempts + 1])->save();

            return $migration;
        }, 3);
        if (! $claimed) {
            return null;
        }
        if ($claimed->attempts > 5) {
            $this->fail($claimed, $claimed->state === 'validating' ? 'validate' : 'import', 'too_many_attempts', 'The import was interrupted too many times. Use “Retry” in the licensing dashboard after checking the server.');

            return $claimed->fresh();
        }
        $this->process($claimed, $owner);

        return $claimed->fresh();
    }

    public function process(CompanyMigration $migration, string $owner): void
    {
        $phase = $migration->state === 'validating' ? 'validate' : 'import';
        $work = $this->directory($migration).'/work';
        try {
            if ($migration->state === 'importing' || ! is_file($work.'/company.sqlite')) {
                $phase = 'import';
                $this->import($migration, $owner, $work);
            }
            $phase = 'validate';
            $migration = $this->leased($migration, $owner, ['state' => 'validating', 'progress' => ['phase' => 'validate']]);
            $manifest = json_decode((string) @file_get_contents($work.'/source.json'), true) ?: [];
            $validation = $this->withDestination($migration->destination_slug, fn ($destination) => $this->transfer->validate($this->transfer->source($work.'/company.sqlite'), $destination, (string) ($manifest['source_database'] ?? '')));
            if (! $validation['ok']) {
                $this->leased($migration, $owner, ['validation' => $validation]);
                throw new TransferException('reconciliation_mismatch', 'The server copy does not match the company data. Nothing was published; review the reconciliation report and retry.');
            }
            $this->leased($migration, $owner, ['state' => 'ready_to_commit', 'validation' => $validation, 'validated_at' => now(), 'lease_owner' => null, 'lease_until' => null, 'progress' => ['phase' => 'commit']]);
            $this->cleanWork($work);
        } catch (LeaseLost) {
            // Cancelled or taken over: the current holder finishes; a cancelled destination is dropped.
            $fresh = $migration->fresh();
            if ($fresh?->state === 'cancelled') {
                $this->dropDestination($fresh);
            }
        } catch (\Throwable $error) {
            report($error);
            $this->fail($migration, $phase, $error instanceof TransferException ? $error->errorCode : 'internal_error',
                $error instanceof TransferException ? $error->getMessage() : 'The server could not finish this step. Nothing was published; retry, or contact your server administrator.');
        }
    }

    private function import(CompanyMigration $migration, string $owner, string $work): void
    {
        $this->cleanWork($work);
        $migration = $this->leased($migration, $owner, ['progress' => ['phase' => 'import', 'message' => 'verifying']]);
        $extracted = $this->transfer->extract($this->uploadPath($migration), $work);
        file_put_contents($work.'/source.json', json_encode(['source_database' => $extracted['source_database']]));
        $source = $this->transfer->source($extracted['database']);
        $sourceCompany = $source->query("SELECT value FROM settings WHERE key = 'company.name'")->fetchColumn();
        foreach ($this->transfer->schemaBlockers($source->query('SELECT migration FROM migrations')->fetchAll(\PDO::FETCH_COLUMN)) as $blocker) {
            throw new TransferException($blocker['code'], $blocker['message']);
        }
        if ($sourceCompany === false) {
            throw new TransferException('source_invalid', 'The archive is not a Manzoma company database.');
        }
        $this->createDestination($migration, $owner);
        $this->withDestination($migration->destination_slug, function ($destination) use ($migration, $owner, $source, $extracted) {
            $blockers = $this->transfer->mappingBlockers($source, $destination);
            if ($blockers) {
                $this->leased($migration, $owner, ['validation' => ['ok' => false, 'checks' => array_map(fn ($b) => ['key' => $b['code'], 'ok' => false, 'detail' => $b['message']], $blockers)]]);
                throw new TransferException('schema_unmapped', __('Some company data has no place on the server: :details', ['details' => implode(' ', array_slice(array_column($blockers, 'message'), 0, 3))]));
            }
            $this->transfer->copy($source, $destination, function (string $table, int $done, int $total) use ($migration, $owner) {
                $this->leased($migration, $owner, ['progress' => ['phase' => 'import', 'tables' => $total, 'tablesDone' => $done, 'message' => $table]]);
            });
            $this->transfer->attachments($destination, $extracted['attachments'], $extracted['source_database']);
        });
    }

    /** Persist under our lease; abort if the operation was cancelled or claimed by another worker. */
    private function leased(CompanyMigration $migration, string $owner, array $changes): CompanyMigration
    {
        return $this->control()->transaction(function () use ($migration, $owner, $changes) {
            $fresh = CompanyMigration::whereKey($migration->id)->lockForUpdate()->firstOrFail();
            if ($fresh->lease_owner !== $owner || ! in_array($fresh->state, ['importing', 'validating'], true)) {
                throw new LeaseLost;
            }
            $fresh->fill($changes);
            if (! array_key_exists('lease_until', $changes)) {
                $fresh->lease_until = now()->addMinutes((int) config('erp.conversion.lease_minutes'));
            }
            $fresh->save();

            return $fresh;
        }, 3);
    }

    private function fail(CompanyMigration $migration, string $phase, string $code, string $message): void
    {
        $this->control()->transaction(function () use ($migration, $phase, $code, $message) {
            $fresh = CompanyMigration::whereKey($migration->id)->lockForUpdate()->firstOrFail();
            if ($fresh->terminal()) {
                return;
            }
            $fresh->fill(['state' => 'failed', 'failed_phase' => $phase, 'failure_code' => substr($code, 0, 60), 'failure_message' => mb_substr(__($message), 0, 500), 'failed_at' => now(), 'lease_owner' => null, 'lease_until' => null])->save();
            $this->licenses->audit($fresh->license_id, 'company.conversion_failed', ['operation_id' => $fresh->id, 'phase' => $phase, 'code' => $code]);
        }, 3);
    }

    // ── Destination database ────────────────────────────────────────────

    private function destinationConfig(string $slug): array
    {
        $connection = config('database.connections.'.config('database.default'));
        $connection['database'] = config('erp.company_db_prefix').$slug;
        $connection['url'] = null;

        return $connection;
    }

    private function databaseName(string $slug): string
    {
        $name = config('erp.company_db_prefix').$slug;
        if (DB::connection(config('database.default'))->getDriverName() !== 'sqlite') {
            abort_unless(preg_match('/^[a-zA-Z0-9_]{1,64}$/', $name), 422, 'Invalid company database prefix.');
        }

        return $name;
    }

    private function databaseExists(string $slug): bool
    {
        $name = $this->databaseName($slug);
        $connection = DB::connection(config('database.default'));
        if ($connection->getDriverName() === 'sqlite') {
            return is_file($name) && filesize($name) > 0;
        }

        return (bool) $connection->selectOne('SELECT SCHEMA_NAME FROM INFORMATION_SCHEMA.SCHEMATA WHERE SCHEMA_NAME = ?', [$name]);
    }

    /** Create a fresh, unpublished database and run the trusted application migrations. Never seeds business data. */
    private function createDestination(CompanyMigration $migration, string $owner): void
    {
        $progress = $migration->fresh()->progress ?? [];
        if ($this->databaseExists($migration->destination_slug)) {
            if (! ($progress['database_created'] ?? false)) {
                throw new TransferException('destination_exists', 'A database for this company already exists on the server. Contact your server administrator.');
            }
            $this->dropDestination($migration); // Our own unpublished attempt: start clean.
        }
        $this->leased($migration, $owner, ['progress' => ['phase' => 'import', 'message' => 'creating', 'database_created' => true]]);
        $name = $this->databaseName($migration->destination_slug);
        $admin = DB::connection(config('database.default'));
        if ($admin->getDriverName() === 'sqlite') {
            if (! is_dir(dirname($name))) {
                @mkdir(dirname($name), 0700, true);
            }
            touch($name);
            @chmod($name, 0600);
        } else {
            $admin->statement("CREATE DATABASE `{$name}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
        }
        $this->withDestination($migration->destination_slug, function () {
            if (Artisan::call('migrate', ['--database' => 'conversion_target', '--force' => true]) !== 0) {
                throw new TransferException('destination_migration', 'The server could not prepare the company database.');
            }
        }, asDefault: true);
    }

    private function dropDestination(CompanyMigration $migration): void
    {
        if (! (($migration->progress ?? [])['database_created'] ?? false) || $migration->state === 'committed') {
            return;
        }
        // Only an unpublished database this operation created is ever dropped.
        abort_if(CompanyRegistry::entry($migration->destination_slug) && (CompanyRegistry::entry($migration->destination_slug)['status'] ?? 'active') === 'active', 409, 'Refusing to drop a published company.');
        DB::purge('conversion_target');
        $name = $this->databaseName($migration->destination_slug);
        $admin = DB::connection(config('database.default'));
        if ($admin->getDriverName() === 'sqlite') {
            foreach (['', '-wal', '-shm'] as $suffix) {
                @unlink($name.$suffix);
            }
        } else {
            $admin->statement("DROP DATABASE IF EXISTS `{$name}`");
        }
        Storage::disk('local')->deleteDirectory('companies/'.hash('sha256', $name));
    }

    private function withDestination(string $slug, callable $callback, bool $asDefault = false): mixed
    {
        config(['database.connections.conversion_target' => $this->destinationConfig($slug)]);
        DB::purge('conversion_target');
        $previous = DB::getDefaultConnection();
        $prefix = config('cache.prefix');
        if ($asDefault) {
            config(['cache.prefix' => 'erp_'.$slug.'_']);
            DB::setDefaultConnection('conversion_target');
        }
        try {
            return $callback(DB::connection('conversion_target'));
        } finally {
            if ($asDefault) {
                DB::setDefaultConnection($previous);
                config(['cache.prefix' => $prefix]);
                app(SettingsService::class)->flush();
                app(PermissionRegistrar::class)->forgetCachedPermissions();
            }
            DB::purge('conversion_target');
        }
    }

    private function cleanWork(string $work): void
    {
        foreach (glob($work.'/*') ?: [] as $file) {
            @unlink($file);
        }
        @rmdir($work);
    }

    // ── Commit, cancel, retry ───────────────────────────────────────────

    /**
     * Publish the validated destination and move the existing allocation online.
     * The registry entry is published (inaccessible) before the final central
     * commit; access opens only once the commit is durable.
     */
    public function commit(CompanyMigration $migration, ?LicensedDevice $device = null): array
    {
        $migration = $this->control()->transaction(function () use ($migration) {
            $fresh = CompanyMigration::whereKey($migration->id)->lockForUpdate()->firstOrFail();
            if ($fresh->state === 'committed') {
                return $fresh;
            }
            abort_if($fresh->state === 'committing' && $fresh->lease_until?->isFuture(), 409, 'The move is being committed. Check its status shortly.');
            abort_unless(in_array($fresh->state, ['ready_to_commit', 'committing'], true), 409, 'This move is not ready to commit.');
            abort_unless($fresh->validation['ok'] ?? false, 409, 'The reconciliation report must pass before commit.');
            $fresh->fill(['state' => 'committing', 'lease_owner' => 'commit', 'lease_until' => now()->addMinutes(2)])->save();

            return $fresh;
        }, 3);

        if ($migration->state !== 'committed') {
            try {
                CompanyRegistry::put(['slug' => $migration->destination_slug, 'name' => $migration->company_name, 'status' => 'migrating', 'migration' => $migration->id]);
                $this->recordCompanyAudit($migration);
                $this->control()->transaction(function () use ($migration) {
                    $license = License::whereKey($migration->license_id)->lockForUpdate()->firstOrFail();
                    $this->licenses->available($license, 'online');
                    $company = LicensedCompany::whereKey($migration->licensed_company_id)->lockForUpdate()->firstOrFail();
                    abort_unless($company->license_id === $license->id && $company->mode === 'offline' && $company->company_key === $migration->source_company_key, 409, 'The company allocation changed during the move.');
                    abort_if(LicensedCompany::where('mode', 'online')->where('company_key', $migration->destination_slug)->exists(), 409, 'Another company already uses this online address.');
                    // Same allocation, same identity: no second company is ever allocated.
                    $company->update(['mode' => 'online', 'company_key' => $migration->destination_slug, 'name' => $migration->company_name, 'registered_at' => now()]);
                    $license->increment('revision');
                    CompanyMigration::whereKey($migration->id)->update(['state' => 'committed', 'committed_at' => now(), 'lease_owner' => null, 'lease_until' => null, 'progress' => json_encode(['phase' => 'reconnect'])]);
                    $this->licenses->audit($license->id, 'company.converted', ['operation_id' => $migration->id, 'previous_key' => $migration->source_company_key, 'slug' => $migration->destination_slug, 'allocation_id' => $company->id]);
                }, 3);
            } catch (\Throwable $error) {
                $this->revertCommit($migration);
                throw $error;
            }
        }
        $this->finalizeRegistry($migration->fresh());
        $migration = $migration->fresh();
        $result = ['operation' => $this->status($migration)];
        if ($device) {
            $result['certificate'] = $this->licenses->certificate($device->license, $device->fresh());
        }

        return $result;
    }

    private function revertCommit(CompanyMigration $migration): void
    {
        $fresh = $migration->fresh();
        if ($fresh->state !== 'committing') {
            return;
        }
        $company = LicensedCompany::find($fresh->licensed_company_id);
        if ($company && $company->mode === 'online' && $company->company_key === $fresh->destination_slug) {
            return; // The central commit happened; reconciliation completes it.
        }
        $entry = CompanyRegistry::entry($fresh->destination_slug);
        if ($entry && ($entry['status'] ?? null) === 'migrating') {
            CompanyRegistry::forget($fresh->destination_slug);
        }
        $fresh->fill(['state' => 'ready_to_commit', 'lease_owner' => null, 'lease_until' => null])->save();
    }

    private function finalizeRegistry(CompanyMigration $migration): void
    {
        if ($migration->state === 'committed') {
            $entry = CompanyRegistry::entry($migration->destination_slug);
            if (! $entry || ($entry['status'] ?? 'active') !== 'active') {
                CompanyRegistry::put(['slug' => $migration->destination_slug, 'name' => $migration->company_name]);
            }
        }
    }

    private function recordCompanyAudit(CompanyMigration $migration): void
    {
        $this->withDestination($migration->destination_slug, function ($destination) use ($migration) {
            $description = 'Company moved online (operation '.$migration->id.')';
            if (! $destination->table('audit_logs')->where('action', 'company_converted')->where('description', $description)->exists()) {
                $destination->table('audit_logs')->insert(['user_id' => null, 'action' => 'company_converted', 'description' => $description, 'changes' => json_encode(['from' => 'offline', 'to' => 'online', 'slug' => $migration->destination_slug]), 'created_at' => now()]);
            }
        });
    }

    /** Pre-commit cancellation only. A committed company is never reopened locally from here. */
    public function cancel(CompanyMigration $migration, string $by = 'device'): CompanyMigration
    {
        $migration = $this->control()->transaction(function () use ($migration, $by) {
            $fresh = CompanyMigration::whereKey($migration->id)->lockForUpdate()->firstOrFail();
            if ($fresh->state === 'cancelled') {
                return $fresh;
            }
            abort_unless(in_array($fresh->state, CompanyMigration::CANCELLABLE, true), 409, 'This move can no longer be cancelled.');
            $fresh->fill(['state' => 'cancelled', 'cancelled_at' => now()])->save();
            $this->licenses->audit($fresh->license_id, 'company.conversion_cancelled', ['operation_id' => $fresh->id, 'by' => $by]);

            return $fresh;
        }, 3);
        // A worker holding the lease drops the destination itself when it notices.
        if (! $migration->lease_until?->isFuture()) {
            $this->dropDestination($migration);
            $this->cleanWork($this->directory($migration).'/work');
            @unlink($this->uploadPath($migration));
        }

        return $migration->fresh();
    }

    /** Safe retry of a failed conversion from its failed phase. */
    public function retry(CompanyMigration $migration): CompanyMigration
    {
        return $this->transition($migration, ['failed'], function (CompanyMigration $m) {
            $uploaded = is_file($this->uploadPath($m)) && filesize($this->uploadPath($m)) === $m->upload_bytes;
            $state = in_array($m->failed_phase, ['import', 'validate'], true) && $uploaded ? 'importing' : 'uploading';
            $m->fill(['state' => $state, 'failed_phase' => null, 'failure_code' => null, 'failure_message' => null, 'failed_at' => null, 'attempts' => 0, 'validation' => null, 'lease_owner' => null, 'lease_until' => null]);
            if ($state === 'uploading') {
                $m->fill(['received_chunks' => [], 'received_bytes' => 0, 'progress' => ['phase' => 'upload'] + ($m->progress ?? [])]);
            }
            $this->licenses->audit($m->license_id, 'company.conversion_retried', ['operation_id' => $m->id, 'state' => $state]);
        });
    }

    private function transition(CompanyMigration $migration, array $from, callable $change): CompanyMigration
    {
        return $this->control()->transaction(function () use ($migration, $from, $change) {
            $fresh = CompanyMigration::whereKey($migration->id)->lockForUpdate()->firstOrFail();
            abort_unless(in_array($fresh->state, $from, true), 409, 'This conversion is in a different state. Refresh its status.');
            $change($fresh);
            $fresh->save();

            return $fresh;
        }, 3);
    }

    // ── Recovery and housekeeping ───────────────────────────────────────

    /** Finish or roll back interrupted commits and repair registry publication. */
    public function reconcile(): int
    {
        $fixed = 0;
        foreach (CompanyMigration::where('state', 'committing')->where('lease_until', '<', now())->get() as $migration) {
            $company = LicensedCompany::find($migration->licensed_company_id);
            if ($company && $company->mode === 'online' && $company->company_key === $migration->destination_slug) {
                $migration->fill(['state' => 'committed', 'committed_at' => $migration->committed_at ?? now(), 'lease_owner' => null, 'lease_until' => null])->save();
            } else {
                $this->revertCommit($migration);
            }
            $fixed++;
        }
        foreach (CompanyMigration::where('state', 'committed')->where('committed_at', '>', now()->subDays(7))->get() as $migration) {
            $entry = CompanyRegistry::entry($migration->destination_slug);
            if (! $entry || ($entry['status'] ?? 'active') !== 'active') {
                $this->finalizeRegistry($migration);
                $fixed++;
            }
        }

        return $fixed;
    }

    /** Remove temporary uploads 24 hours after a terminal state; drop unpublished destinations. */
    public function purge(): int
    {
        $count = 0;
        $before = now()->subHours((int) config('erp.conversion.purge_hours'));
        foreach (CompanyMigration::whereIn('state', ['committed', 'cancelled', 'failed'])->whereNull('purged_at')->where('updated_at', '<', $before)->get() as $migration) {
            if ($migration->state !== 'committed') {
                $this->dropDestination($migration);
            }
            $directory = $this->directory($migration);
            $this->cleanWork($directory.'/work');
            @unlink($directory.'/upload.zip');
            @rmdir($directory);
            $migration->forceFill(['purged_at' => now()])->saveQuietly();
            $count++;
        }

        return $count;
    }

    public function status(CompanyMigration $migration): array
    {
        $migration = $migration->fresh() ?? $migration;
        $progress = $migration->progress ?? [];

        return [
            'operationId' => $migration->id, 'companyId' => $migration->source_company_key, 'state' => $migration->state,
            'phase' => $progress['phase'] ?? null,
            'progress' => array_filter(['uploadedBytes' => $migration->received_bytes, 'totalBytes' => $migration->upload_bytes, 'tables' => $progress['tables'] ?? null, 'tablesDone' => $progress['tablesDone'] ?? null, 'message' => $progress['message'] ?? null], fn ($v) => $v !== null),
            'receivedChunks' => $migration->received_chunks ?? [], 'chunkBytes' => $migration->chunk_bytes, 'chunkCount' => $migration->chunk_count,
            'validation' => $migration->validation,
            'destination' => $this->destination($migration->destination_slug),
            'failure' => $migration->state === 'failed' ? ['phase' => $migration->failed_phase, 'code' => $migration->failure_code, 'message' => $migration->failure_message] : null,
            'updatedAt' => $migration->updated_at?->toIso8601String(),
        ];
    }
}
