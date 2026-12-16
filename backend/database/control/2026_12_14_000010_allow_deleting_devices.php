<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Registration and conversion history stays readable after its device, or the local company on it, is deleted. */
return new class extends Migration
{
    protected $connection = 'control';

    public function up(): void
    {
        $s = Schema::connection('control');
        $s->table('company_registrations', fn (Blueprint $t) => $t->string('device_id', 64)->nullable()->change());
        $s->table('company_migrations', function (Blueprint $t) {
            $t->string('device_id', 64)->nullable()->change();
            $t->uuid('licensed_company_id')->nullable()->change();
        });
    }

    public function down(): void
    {
        // Stays nullable: rows of deleted devices have nothing to point back to.
    }
};
