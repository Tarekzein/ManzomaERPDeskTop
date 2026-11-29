<?php

namespace App\Modules\Core\Console;

use App\Control\Services\DesktopReleaseService;
use Illuminate\Console\Command;

class DesktopReleasesPruneCommand extends Command
{
    protected $signature = 'erp:desktop-releases-prune';

    protected $description = 'Remove desktop installer uploads abandoned for more than a day';

    public function handle(DesktopReleaseService $releases): int
    {
        if (! config('licensing.control_enabled')) {
            return self::SUCCESS;
        }
        $this->info('Removed '.$releases->prune().' abandoned upload(s).');

        return self::SUCCESS;
    }
}
