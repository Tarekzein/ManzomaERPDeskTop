<?php

namespace Database\Seeders;

use App\Modules\Core\Services\InstallService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Artisan;

/**
 * Development only: `php artisan migrate:fresh --seed` gives a company full of
 * Arabic sample data (admin / password, staff users / password).
 */
class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $installer = app(InstallService::class);
        if (! $installer->isInstalled()) {
            $installer->install(['company_name' => 'النخبة للتجارة والتوزيع', 'company_name_en' => 'Elite Trading & Distribution', 'admin_name' => 'أحمد الشريف', 'admin_password' => 'password', 'vat_rate' => 14, 'locale' => 'ar']);
        }
        Artisan::call('erp:demo', [], $this->command?->getOutput());
    }
}
