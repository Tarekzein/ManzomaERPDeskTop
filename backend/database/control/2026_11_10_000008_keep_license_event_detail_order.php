<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * MySQL/MariaDB JSON columns reorder object keys, so the audit summary showed
 * different details than were written. Store the same JSON as text there.
 * Additive and data-preserving; SQLite already stores JSON as text.
 */
return new class extends Migration
{
    protected $connection = 'control';

    public function up(): void
    {
        if (in_array(Schema::connection('control')->getConnection()->getDriverName(), ['mysql', 'mariadb'], true)) {
            Schema::connection('control')->table('license_events', fn (Blueprint $t) => $t->longText('details')->change());
        }
    }

    public function down(): void
    {
        if (in_array(Schema::connection('control')->getConnection()->getDriverName(), ['mysql', 'mariadb'], true)) {
            Schema::connection('control')->table('license_events', fn (Blueprint $t) => $t->json('details')->change());
        }
    }
};
