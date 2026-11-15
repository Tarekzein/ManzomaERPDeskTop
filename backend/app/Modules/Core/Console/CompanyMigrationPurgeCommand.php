<?php

namespace App\Modules\Core\Console;

use App\Control\Services\CompanyMigrationService;
use Illuminate\Console\Command;

class CompanyMigrationPurgeCommand extends Command
{
    protected $signature = 'erp:company-migrations-purge';

    protected $description = 'Reconcile interrupted commits and purge temporary conversion uploads 24 hours after completion';

    public function handle(CompanyMigrationService $service): int
    {
        $this->line(json_encode(['reconciled' => $service->reconcile(), 'purged' => $service->purge()]));

        return self::SUCCESS;
    }
}
