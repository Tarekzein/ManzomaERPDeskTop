<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Additive: desktop installers uploaded from /control and offered on the public download page. */
return new class extends Migration
{
    protected $connection = 'control';

    public function up(): void
    {
        Schema::connection('control')->create('desktop_releases', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->string('platform', 20)->index();
            $t->string('version', 40);
            $t->text('notes')->nullable();
            // uploading → published | hidden
            $t->string('status', 20)->index();
            $t->boolean('auto_publish')->default(true);
            $t->string('file_name', 180);
            // Relative to the public folder once the upload is complete.
            $t->string('path', 255)->nullable();
            $t->unsignedBigInteger('size');
            $t->unsignedBigInteger('received_bytes')->default(0);
            $t->string('sha256', 64)->nullable();
            $t->unsignedInteger('downloads')->default(0);
            $t->unsignedBigInteger('uploaded_by')->nullable();
            $t->timestamp('published_at')->nullable();
            $t->timestamps();
            $t->index(['platform', 'status', 'published_at']);
        });
    }

    public function down(): void
    {
        Schema::connection('control')->dropIfExists('desktop_releases');
    }
};
