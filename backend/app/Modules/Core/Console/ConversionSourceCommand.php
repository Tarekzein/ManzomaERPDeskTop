<?php

namespace App\Modules\Core\Console;

use App\Modules\Core\Services\SettingsService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/** Read-only facts about a local company for the move-online preflight. */
class ConversionSourceCommand extends Command
{
    protected $signature = 'erp:conversion-source {--json}';

    protected $description = 'Describe this local company (schema version and data size) for moving it online';

    public function handle(SettingsService $settings): int
    {
        $database = DB::connection()->getDatabaseName();
        $bytes = is_file($database) ? filesize($database) : 0;
        $root = 'companies/'.hash('sha256', $database).'/attachments';
        foreach (Storage::disk('local')->allFiles($root) as $file) {
            $bytes += Storage::disk('local')->size($file);
        }
        $result = [
            'ok' => true,
            'driver' => DB::connection()->getDriverName(),
            'migrations' => DB::table('migrations')->orderBy('migration')->pluck('migration')->all(),
            'bytes' => $bytes,
            'company_name' => (string) $settings->get('company.name'),
        ];
        $this->line(json_encode($result, JSON_UNESCAPED_UNICODE));

        return self::SUCCESS;
    }
}
