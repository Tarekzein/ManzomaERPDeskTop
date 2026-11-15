<?php

namespace App\Modules\Core\Console;

use App\Control\Services\CompanyMigrationService;
use Illuminate\Console\Command;

/**
 * Durable worker for offline-to-online conversions. Work is claimed from the
 * central control database with a lease, so a restarted or crashed worker's
 * operation is resumed by the next one once the lease expires.
 */
class CompanyMigrationWorkCommand extends Command
{
    protected $signature = 'erp:company-migrations-work {--once : Process at most one operation and exit} {--sleep=5 : Seconds between polls}';

    protected $description = 'Import, validate and recover offline-to-online company conversions';

    public function handle(CompanyMigrationService $service): int
    {
        if (! config('licensing.control_enabled')) {
            $this->error('The licensing control database is not enabled on this server.');

            return self::FAILURE;
        }
        $running = true;
        if (function_exists('pcntl_signal')) {
            $this->trap([SIGTERM, SIGINT], function () use (&$running) {
                $running = false;
            });
        }
        $owner = gethostname().':'.getmypid().':'.bin2hex(random_bytes(4));
        do {
            $migration = $service->work($owner);
            if ($migration) {
                $this->line(json_encode(['operation' => $migration->id, 'state' => $migration->state, 'phase' => $migration->failed_phase]));
            }
            if ($this->option('once')) {
                break;
            }
            if (! $migration) {
                sleep(max(1, (int) $this->option('sleep')));
            }
        } while ($running);

        return self::SUCCESS;
    }
}
