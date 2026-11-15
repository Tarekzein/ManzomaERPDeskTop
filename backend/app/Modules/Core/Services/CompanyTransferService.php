<?php

namespace App\Modules\Core\Services;

use App\Support\TransferException;
use Illuminate\Database\Connection;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use PDO;

/**
 * Controlled SQLite → server database transfer for offline-to-online conversion.
 *
 * This is deliberately separate from RestoreService/CompanyImportService, which
 * keep rejecting cross-engine restores. The destination must be a freshly
 * migrated, unpublished company database; nothing seeds business data into it.
 *
 * Column types come from the destination schema (authoritative): decimals are
 * rounded to their scale, booleans become 0/1, dates are normalized, JSON is
 * validated and strings are checked against their declared length. The same
 * normalization feeds the per-table fingerprints used for reconciliation.
 */
class CompanyTransferService
{
    /** Never copied: credentials, sessions, caches and queue internals. Derived work is rebuilt on the server. */
    public const EXCLUDED = ['personal_access_tokens', 'sessions', 'password_reset_tokens', 'cache', 'cache_locks', 'jobs', 'job_batches', 'failed_jobs', 'migrations', 'sqlite_sequence'];

    public const MAX_EXPANDED_BYTES = 10 * 1024 * 1024 * 1024;

    /** @var array<string, array<string, array{type: string, length: ?int, scale: ?int, nullable: bool}>> */
    private array $columns = [];

    /**
     * Verify and unpack a company bundle (BackupService::bundle format).
     *
     * @return array{database: string, attachments: array<int, array{path: string, name: string, sha256: string}>, source_database: string}
     */
    public function extract(string $archive, string $work): array
    {
        $zip = new \ZipArchive;
        if (! is_file($archive) || $zip->open($archive) !== true) {
            throw new TransferException('archive_invalid', 'The uploaded company archive cannot be opened. Create a new snapshot and upload it again.');
        }
        if (! is_dir($work)) {
            mkdir($work, 0700, true);
        }
        try {
            $manifest = json_decode($zip->getFromName('manifest.json') ?: '', true);
            if (($manifest['version'] ?? null) !== 1 || ! is_string($manifest['company_database'] ?? null) || ! is_array($manifest['files'] ?? null)) {
                throw new TransferException('archive_invalid', 'The company archive has no valid manifest.');
            }
            $prefix = 'storage/companies/'.hash('sha256', $manifest['company_database']).'/attachments/';
            $database = null;
            $attachments = [];
            $seen = [];
            $bytes = 0;
            foreach ($manifest['files'] as $index => $entry) {
                $name = $entry['path'] ?? '';
                $checksum = $entry['sha256'] ?? '';
                if (! is_string($name) || isset($seen[$name]) || ! is_string($checksum) || ! preg_match('/^[a-f0-9]{64}$/', $checksum)) {
                    throw new TransferException('archive_invalid', 'The company archive manifest has an invalid entry.');
                }
                $seen[$name] = true;
                $isDatabase = (bool) preg_match('~^database/backup-[a-zA-Z0-9_.-]+\.sqlite$~', $name);
                $isAttachment = str_starts_with($name, $prefix) && preg_match('~^[a-zA-Z0-9_.-]+$~', substr($name, strlen($prefix)));
                if (! $isDatabase && ! $isAttachment) {
                    throw new TransferException('archive_unsafe', 'The company archive contains an unexpected file.');
                }
                $stat = $zip->statName($name);
                if (! $stat) {
                    throw new TransferException('archive_invalid', 'The company archive is missing a listed file.');
                }
                $bytes += $stat['size'];
                if ($bytes > self::MAX_EXPANDED_BYTES) {
                    throw new TransferException('archive_too_large', 'The company data exceeds the 10 GiB conversion limit.');
                }
                $target = $work.'/'.($isDatabase ? 'company.sqlite' : 'file-'.$index);
                $stream = $zip->getStream($name);
                $output = fopen($target, 'wb');
                if (! is_resource($stream) || ! $output) {
                    throw new TransferException('archive_invalid', 'A file in the company archive cannot be read.');
                }
                try {
                    stream_copy_to_stream($stream, $output);
                } finally {
                    fclose($stream);
                    fclose($output);
                }
                if (! hash_equals($checksum, hash_file('sha256', $target))) {
                    throw new TransferException('archive_checksum', 'A file in the company archive is damaged (checksum mismatch). Upload a new snapshot.');
                }
                if ($isDatabase) {
                    if ($database !== null) {
                        throw new TransferException('archive_invalid', 'The company archive contains more than one database.');
                    }
                    $database = $target;
                } else {
                    $attachments[] = ['path' => $target, 'name' => basename($name), 'sha256' => $checksum];
                }
            }
            if (! $database) {
                throw new TransferException('archive_invalid', 'The company archive has no database.');
            }
            $probe = $this->source($database);
            if ($probe->query('PRAGMA integrity_check')->fetchColumn() !== 'ok') {
                throw new TransferException('source_damaged', 'The company database in the archive failed its integrity check.');
            }

            return ['database' => $database, 'attachments' => $attachments, 'source_database' => $manifest['company_database']];
        } finally {
            $zip->close();
        }
    }

    public function source(string $path): PDO
    {
        $pdo = new PDO('sqlite:'.$path, null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::SQLITE_ATTR_OPEN_FLAGS => PDO::SQLITE_OPEN_READONLY]);
        $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);

        return $pdo;
    }

    /** Migration names the server knows (application migrations shipped with this build). */
    public function serverMigrations(): array
    {
        return collect(glob(database_path('migrations/*.php')) ?: [])->map(fn ($file) => basename($file, '.php'))->sort()->values()->all();
    }

    /**
     * Compatibility of a source schema with this server, before or after upload.
     *
     * @param  array<int, string>  $migrations
     * @return array<int, array{code: string, message: string}>
     */
    public function schemaBlockers(array $migrations): array
    {
        if (! $migrations) {
            return [['code' => 'schema_unknown', 'message' => 'The company database version could not be read. Open the company once on this computer, then try again.']];
        }
        $server = $this->serverMigrations();
        $unknown = array_values(array_diff($migrations, $server));
        if ($unknown) {
            return [['code' => 'schema_newer', 'message' => 'This company was created by a newer application version than the server. Update the server before moving it online.']];
        }
        // An older company may still need data upgrades that only the desktop applies when it opens the company.
        $missing = array_values(array_diff($server, $migrations));

        return $missing ? [['code' => 'schema_older', 'message' => 'This company has not been upgraded to the server version yet. Update the desktop application, open the company once, then try again.']] : [];
    }

    /**
     * Full compatibility check against the migrated destination: every source
     * table and column must map, or the conversion stops with a report.
     *
     * @return array<int, array{code: string, message: string}>
     */
    public function mappingBlockers(PDO $source, Connection $destination): array
    {
        $blockers = $this->schemaBlockers($source->query('SELECT migration FROM migrations')->fetchAll(PDO::FETCH_COLUMN));
        foreach ($this->sourceTables($source) as $table) {
            if (! $destination->getSchemaBuilder()->hasTable($table)) {
                $blockers[] = ['code' => 'unmapped_table', 'message' => __('The company table ":table" does not exist on the server.', ['table' => $table])];

                continue;
            }
            $target = array_keys($this->destinationColumns($destination, $table));
            foreach ($this->sourceColumns($source, $table) as $column) {
                if (! in_array($column, $target, true)) {
                    $blockers[] = ['code' => 'unmapped_column', 'message' => __('The company field ":field" does not exist on the server.', ['field' => $table.'.'.$column])];
                }
            }
        }

        return $blockers;
    }

    /** @return array<int, string> */
    public function sourceTables(PDO $source): array
    {
        $tables = $source->query("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")->fetchAll(PDO::FETCH_COLUMN);

        return array_values(array_diff($tables, self::EXCLUDED));
    }

    /** @return array<int, string> */
    private function sourceColumns(PDO $source, string $table): array
    {
        return array_column($source->query('PRAGMA table_info('.$this->quoteSqlite($table).')')->fetchAll(), 'name');
    }

    /** @return array<string, array{type: string, length: ?int, scale: ?int, nullable: bool}> */
    public function destinationColumns(Connection $destination, string $table): array
    {
        $key = $destination->getName().'.'.$table;
        if (! isset($this->columns[$key])) {
            $columns = [];
            foreach ($destination->getSchemaBuilder()->getColumns($table) as $column) {
                $type = strtolower((string) ($column['type'] ?? $column['type_name']));
                $name = strtolower((string) $column['type_name']);
                preg_match('/\((\d+)(?:\s*,\s*(\d+))?\)/', $type, $size);
                $kind = match (true) {
                    in_array($name, ['decimal', 'numeric'], true) => 'decimal',
                    $name === 'tinyint' && ($size[1] ?? null) === '1', in_array($name, ['boolean', 'bool'], true) => 'boolean',
                    in_array($name, ['integer', 'int', 'bigint', 'smallint', 'mediumint', 'tinyint'], true) => 'integer',
                    in_array($name, ['datetime', 'timestamp'], true) => 'datetime',
                    $name === 'date' => 'date',
                    $name === 'json' => 'json',
                    in_array($name, ['varchar', 'char'], true) => 'string',
                    default => 'other',
                };
                $columns[$column['name']] = ['type' => $kind, 'length' => $kind === 'string' && isset($size[1]) ? (int) $size[1] : null, 'scale' => $kind === 'decimal' && isset($size[2]) ? (int) $size[2] : null, 'nullable' => (bool) $column['nullable']];
            }
            $this->columns[$key] = $columns;
        }

        return $this->columns[$key];
    }

    /** Normalize one value for the destination column; identical rules feed reconciliation fingerprints. */
    public function normalize(mixed $value, array $column, string $where): mixed
    {
        if ($value === null) {
            return null;
        }
        switch ($column['type']) {
            case 'boolean':
                return in_array(strtolower((string) $value), ['1', 'true', 't', 'yes'], true) || (is_numeric($value) && (float) $value !== 0.0) ? 1 : 0;
            case 'integer':
                if (! is_numeric($value)) {
                    throw new TransferException('value_invalid', __('A whole number in :field is not numeric.', ['field' => $where]));
                }

                return (string) (int) $value;
            case 'decimal':
                if (! is_numeric($value)) {
                    throw new TransferException('value_invalid', __('An amount in :field is not numeric.', ['field' => $where]));
                }
                if ($column['scale'] !== null) {
                    return number_format(round((float) $value, $column['scale']), $column['scale'], '.', '');
                }
                // Destination without declared scale (SQLite test targets): canonical trimmed form.
                $text = sprintf('%.8F', (float) $value);

                return rtrim(rtrim($text, '0'), '.') ?: '0';
            case 'datetime':
                $text = trim((string) $value);
                if (preg_match('/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:?\d{2})$/', $text)) {
                    return Carbon::parse($text)->setTimezone(config('app.timezone'))->format('Y-m-d H:i:s');
                }
                if (preg_match('/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(:\d{2})?/', $text, $m)) {
                    return $m[1].' '.$m[2].($m[3] ?? ':00');
                }
                if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $text)) {
                    return $text.' 00:00:00';
                }
                throw new TransferException('value_invalid', __('A date and time in :field cannot be read.', ['field' => $where]));
            case 'date':
                if (! preg_match('/^(\d{4}-\d{2}-\d{2})/', (string) $value, $m)) {
                    throw new TransferException('value_invalid', __('A date in :field cannot be read.', ['field' => $where]));
                }

                return $m[1];
            case 'json':
                $decoded = json_decode((string) $value, true);
                if (json_last_error() !== JSON_ERROR_NONE) {
                    throw new TransferException('value_invalid', __('Structured data in :field is not valid JSON.', ['field' => $where]));
                }

                // MySQL stores JSON in a normalized form (object keys reordered); compare canonically.
                return json_encode($this->canonicalJson($decoded), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION);
            case 'string':
                $text = (string) $value;
                if (! mb_check_encoding($text, 'UTF-8')) {
                    throw new TransferException('value_invalid', __('Text in :field is not valid Unicode.', ['field' => $where]));
                }
                if ($column['length'] !== null && mb_strlen($text) > $column['length']) {
                    throw new TransferException('value_too_long', __('Text in :field is longer than the server allows (:length characters). Shorten it on this computer, then try again.', ['field' => $where, 'length' => $column['length']]));
                }

                return $text;
            default:
                $text = (string) $value;
                if (! mb_check_encoding($text, 'UTF-8')) {
                    throw new TransferException('value_invalid', __('Text in :field is not valid Unicode.', ['field' => $where]));
                }

                return $text;
        }
    }

    /** Object keys sorted recursively; list order is meaningful and kept. */
    private function canonicalJson(mixed $value): mixed
    {
        if (! is_array($value)) {
            return $value;
        }
        $value = array_map(fn ($item) => $this->canonicalJson($item), $value);
        if (! array_is_list($value)) {
            ksort($value, SORT_STRING);
        }

        return $value;
    }

    /** Parents before children; cycles and self-references are handled by deferring constraint checks. */
    public function order(Connection $destination, array $tables): array
    {
        $parents = [];
        foreach ($tables as $table) {
            $parents[$table] = collect($destination->getSchemaBuilder()->getForeignKeys($table))->pluck('foreign_table')
                ->filter(fn ($parent) => $parent !== $table && in_array($parent, $tables, true))->unique()->values()->all();
        }
        $ordered = [];
        $visiting = [];
        $visit = function (string $table) use (&$visit, &$ordered, &$visiting, $parents) {
            if (isset($ordered[$table]) || isset($visiting[$table])) {
                return;
            }
            $visiting[$table] = true;
            foreach ($parents[$table] as $parent) {
                $visit($parent);
            }
            unset($visiting[$table]);
            $ordered[$table] = true;
        };
        foreach ($tables as $table) {
            $visit($table);
        }

        return array_keys($ordered);
    }

    /**
     * Copy every business table into the empty destination.
     *
     * @param  callable(string, int, int): void  $progress  table, done, total
     */
    public function copy(PDO $source, Connection $destination, callable $progress): array
    {
        $tables = $this->order($destination, $this->sourceTables($source));
        foreach ($tables as $table) {
            if ($destination->table($table)->exists()) {
                throw new TransferException('destination_not_empty', __('The destination table ":table" already contains data. The conversion never merges into existing data.', ['table' => $table]));
            }
        }
        $sequences = [];
        if ($source->query("SELECT COUNT(*) FROM sqlite_master WHERE name = 'sqlite_sequence'")->fetchColumn()) {
            $sequences = $source->query('SELECT name, seq FROM sqlite_sequence')->fetchAll(PDO::FETCH_KEY_PAIR);
        }
        $driver = $destination->getDriverName();
        $this->constraints($destination, false);
        $counts = [];
        try {
            foreach ($tables as $index => $table) {
                $columns = $this->destinationColumns($destination, $table);
                $sourceColumns = $this->sourceColumns($source, $table);
                $batchSize = max(1, min(500, intdiv(60000, max(1, count($sourceColumns)))));
                $statement = $source->query('SELECT * FROM '.$this->quoteSqlite($table));
                $batch = [];
                $count = 0;
                $destination->beginTransaction();
                try {
                    while ($row = $statement->fetch()) {
                        $values = [];
                        foreach ($row as $column => $value) {
                            $values[$column] = $this->normalize($value, $columns[$column], "$table.$column");
                        }
                        $batch[] = $values;
                        $count++;
                        if (count($batch) >= $batchSize) {
                            $destination->table($table)->insert($batch);
                            $batch = [];
                        }
                    }
                    if ($batch) {
                        $destination->table($table)->insert($batch);
                    }
                    $destination->commit();
                } catch (\Throwable $error) {
                    $destination->rollBack();
                    throw $error;
                }
                $counts[$table] = $count;
                $this->identity($destination, $driver, $table, $columns, (int) ($sequences[$table] ?? 0));
                $progress($table, $index + 1, count($tables));
            }
        } finally {
            $this->constraints($destination, true);
        }

        return $counts;
    }

    /** Keep identity counters at least past the source's highest issued ID (never reuse deleted IDs). */
    private function identity(Connection $destination, string $driver, string $table, array $columns, int $sequence): void
    {
        if (! isset($columns['id']) || $columns['id']['type'] !== 'integer') {
            return;
        }
        $next = max($sequence, (int) $destination->table($table)->max('id')) + 1;
        if (in_array($driver, ['mysql', 'mariadb'], true)) {
            $destination->statement('ALTER TABLE `'.str_replace('`', '', $table).'` AUTO_INCREMENT = '.$next);
        } elseif ($driver === 'sqlite' && $next > 1) {
            $destination->table('sqlite_sequence')->where('name', $table)->delete();
            $destination->table('sqlite_sequence')->insert(['name' => $table, 'seq' => $next - 1]);
        }
    }

    private function constraints(Connection $destination, bool $enabled): void
    {
        match ($destination->getDriverName()) {
            'mysql', 'mariadb' => $destination->statement('SET FOREIGN_KEY_CHECKS='.($enabled ? 1 : 0)),
            'sqlite' => $destination->statement('PRAGMA foreign_keys = '.($enabled ? 'ON' : 'OFF')),
            default => null,
        };
    }

    /**
     * Copy attachment files into the destination company's private namespace,
     * rebase their storage keys and verify every checksum.
     */
    public function attachments(Connection $destination, array $files, string $sourceDatabase): int
    {
        $sourcePrefix = 'companies/'.hash('sha256', $sourceDatabase).'/attachments/';
        $targetPrefix = 'companies/'.hash('sha256', $destination->getDatabaseName()).'/attachments/';
        $byName = collect($files)->keyBy('name');
        $copied = 0;
        foreach ($destination->table('attachments')->orderBy('id')->get(['id', 'storage_key', 'checksum']) as $row) {
            if (! str_starts_with($row->storage_key, $sourcePrefix)) {
                throw new TransferException('attachment_namespace', __('Attachment #:id is stored outside this company’s files.', ['id' => $row->id]));
            }
            $name = substr($row->storage_key, strlen($sourcePrefix));
            $file = $byName->get($name);
            if (! $file) {
                throw new TransferException('attachment_missing', __('The file for attachment #:id is missing from the archive.', ['id' => $row->id]));
            }
            if ($row->checksum && ! hash_equals((string) $row->checksum, $file['sha256'])) {
                throw new TransferException('attachment_checksum', __('The file for attachment #:id does not match its recorded checksum.', ['id' => $row->id]));
            }
            $stream = fopen($file['path'], 'rb');
            try {
                if (! Storage::disk('local')->put($targetPrefix.$name, $stream)) {
                    throw new TransferException('attachment_write', 'An attachment could not be stored on the server.');
                }
            } finally {
                if (is_resource($stream)) {
                    fclose($stream);
                }
            }
            if (! hash_equals($file['sha256'], hash_file('sha256', Storage::disk('local')->path($targetPrefix.$name)))) {
                throw new TransferException('attachment_checksum', __('Attachment #:id changed while it was copied.', ['id' => $row->id]));
            }
            $destination->table('attachments')->where('id', $row->id)->update(['storage_key' => $targetPrefix.$name]);
            $copied++;
        }

        return $copied;
    }

    /**
     * Compare source and destination: table counts and content fingerprints,
     * relationships, attachment checksums and business totals.
     *
     * @return array{ok: bool, checks: array<int, array{key: string, ok: bool, source?: mixed, destination?: mixed, detail?: string}>}
     */
    public function validate(PDO $source, Connection $destination, string $sourceDatabase): array
    {
        $checks = [];
        $add = function (string $key, mixed $from, mixed $to, ?string $detail = null) use (&$checks) {
            $checks[] = array_filter(['key' => $key, 'ok' => $from === $to, 'source' => $from, 'destination' => $to, 'detail' => $detail], fn ($v) => $v !== null);
        };
        $sourcePrefix = 'companies/'.hash('sha256', $sourceDatabase).'/attachments/';
        $targetPrefix = 'companies/'.hash('sha256', $destination->getDatabaseName()).'/attachments/';
        foreach ($this->sourceTables($source) as $table) {
            $columns = $this->destinationColumns($destination, $table);
            $add("rows.$table", (int) $source->query('SELECT COUNT(*) FROM '.$this->quoteSqlite($table))->fetchColumn(), $destination->table($table)->count());
            $rebase = $table === 'attachments' ? fn (array $row) => ['storage_key' => str_replace($sourcePrefix, $targetPrefix, (string) $row['storage_key'])] + $row : null;
            $add("content.$table", $this->fingerprint($source->query('SELECT * FROM '.$this->quoteSqlite($table)), $columns, $table, $rebase), $this->fingerprint($destination->table($table)->cursor(), $columns, $table));
        }
        // Relationships: no declared foreign key points at a missing row.
        $orphans = 0;
        $broken = [];
        foreach ($this->sourceTables($source) as $table) {
            foreach ($destination->getSchemaBuilder()->getForeignKeys($table) as $key) {
                if (count($key['columns']) !== 1) {
                    continue;
                }
                $column = $key['columns'][0];
                $parent = $key['foreign_table'];
                $count = $destination->table($table.' as child')->whereNotNull("child.$column")
                    ->whereNotExists(fn ($q) => $q->selectRaw('1')->from($parent.' as parent')->whereColumn('parent.'.$key['foreign_columns'][0], "child.$column"))->count();
                if ($count) {
                    $broken[] = "$table.$column";
                }
                $orphans += $count;
            }
        }
        $add('relationships', 0, $orphans, $broken ? implode(', ', array_slice($broken, 0, 5)) : null);
        // Attachments: every stored file matches its recorded checksum.
        $bad = 0;
        foreach ($destination->table('attachments')->get(['storage_key', 'checksum']) as $row) {
            $path = Storage::disk('local')->path($row->storage_key);
            if (! is_file($path) || ($row->checksum && ! hash_equals((string) $row->checksum, hash_file('sha256', $path)))) {
                $bad++;
            }
        }
        $add('attachments.checksums', 0, $bad);
        foreach ($this->totals() as $key => $sql) {
            try {
                $from = $this->money($source->query($sql)->fetchAll());
            } catch (\Throwable) {
                continue;
            }
            $add($key, $from, $this->money(array_map(fn ($row) => (array) $row, $destination->select($sql))));
        }

        return ['ok' => collect($checks)->every(fn ($check) => $check['ok']), 'checks' => $checks];
    }

    /** Business reconciliation: identical SQL on both engines. */
    private function totals(): array
    {
        return [
            'trial_balance' => 'SELECT SUM(l.debit) AS debit, SUM(l.credit) AS credit FROM journal_lines l JOIN journal_entries e ON e.id = l.journal_entry_id WHERE e.status <> \'draft\'',
            'journal_totals' => 'SELECT e.status AS k, COUNT(DISTINCT e.id) AS entries, SUM(l.debit) AS debit, SUM(l.credit) AS credit FROM journal_entries e LEFT JOIN journal_lines l ON l.journal_entry_id = e.id GROUP BY e.status ORDER BY e.status',
            'account_balances' => 'SELECT l.account_id AS k, SUM(l.debit) - SUM(l.credit) AS balance FROM journal_lines l JOIN journal_entries e ON e.id = l.journal_entry_id WHERE e.status <> \'draft\' GROUP BY l.account_id ORDER BY l.account_id',
            'party_balances' => 'SELECT l.party_id AS k, SUM(l.debit) - SUM(l.credit) AS balance FROM journal_lines l JOIN journal_entries e ON e.id = l.journal_entry_id WHERE e.status <> \'draft\' AND l.party_id IS NOT NULL GROUP BY l.party_id ORDER BY l.party_id',
            'stock_quantities' => 'SELECT product_id AS k, warehouse_id AS w, SUM(quantity) AS quantity FROM stock_balances GROUP BY product_id, warehouse_id ORDER BY product_id, warehouse_id',
            'stock_valuation' => 'SELECT SUM(total_cost) AS value, SUM(quantity) AS quantity FROM stock_moves',
            'treasury_balances' => 'SELECT c.id AS k, SUM(l.debit) - SUM(l.credit) AS balance FROM cash_accounts c JOIN journal_lines l ON l.account_id = c.account_id JOIN journal_entries e ON e.id = l.journal_entry_id WHERE e.status <> \'draft\' GROUP BY c.id ORDER BY c.id',
            'document_sequences' => 'SELECT COUNT(*) AS n, SUM(next_value) AS next FROM document_sequences',
        ];
    }

    /** Rows of numeric aggregates → a stable string with amounts at 4 decimals. */
    private function money(array $rows): string
    {
        return json_encode(array_map(fn ($row) => array_map(fn ($v) => is_numeric($v) ? number_format(round((float) $v, 4), 4, '.', '') : $v, array_values((array) $row)), $rows));
    }

    /** Order-independent fingerprint of normalized rows (collations differ between engines). */
    private function fingerprint(iterable $rows, array $columns, string $table, ?callable $map = null): string
    {
        $hashes = [];
        foreach ($rows as $row) {
            $row = (array) $row;
            if ($map) {
                $row = $map($row);
            }
            ksort($row);
            $values = [];
            foreach ($row as $column => $value) {
                $normalized = isset($columns[$column]) ? $this->normalize($value, $columns[$column], "$table.$column") : $value;
                $values[] = $column.'='.($normalized === null ? "\0" : (string) $normalized);
            }
            $hashes[] = hash('sha256', implode("\x1f", $values), true);
        }
        sort($hashes, SORT_STRING);

        return hash('sha256', implode('', $hashes)).':'.count($hashes);
    }

    private function quoteSqlite(string $identifier): string
    {
        return '"'.str_replace('"', '""', $identifier).'"';
    }
}
