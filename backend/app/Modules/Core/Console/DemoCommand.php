<?php

namespace App\Modules\Core\Console;

use App\Models\User;
use App\Modules\Core\Services\DemoDataService;
use App\Modules\Core\Services\SettingsService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Auth;

class DemoCommand extends Command
{
    protected $signature = 'erp:demo';

    protected $description = 'Load the Arabic sample company (all areas, every role) into an installed company';

    public function handle(DemoDataService $demo, SettingsService $settings): int
    {
        if ($settings->get('demo.seeded_at')) {
            $this->error('Demo data is already loaded in this company.');

            return self::FAILURE;
        }
        $admin = User::role('admin')->firstOrFail();
        Auth::setUser($admin);
        $demo->seed();
        $this->info('Demo data loaded. Staff users (password: password): ahmed, karim, hany, mona, mahmoud, sara, sherif, noha, tech, youssef.');

        return self::SUCCESS;
    }
}
