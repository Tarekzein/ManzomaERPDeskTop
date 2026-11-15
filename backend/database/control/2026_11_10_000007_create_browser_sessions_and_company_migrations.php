<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Additive: browser sessions for company users and durable offline-to-online conversions. */
return new class extends Migration
{
    protected $connection = 'control';

    public function up(): void
    {
        $s = Schema::connection('control');
        $s->create('company_user_sessions', function (Blueprint $t) {
            // SHA-256 of the random cookie value; the raw value is never stored.
            $t->string('id', 64)->primary();
            $t->string('company_key', 80)->index();
            $t->unsignedBigInteger('user_id');
            // Fingerprint of the user's password hash: a password change invalidates the session.
            $t->string('credential_hash', 64);
            $t->string('csrf_token', 64);
            $t->string('ip', 45)->nullable();
            $t->string('user_agent', 255)->nullable();
            $t->timestamp('last_seen_at')->nullable();
            $t->timestamp('expires_at')->index();
            $t->timestamps();
            $t->index(['company_key', 'user_id']);
        });

        $s->create('company_migrations', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->foreignUuid('license_id')->constrained('licenses');
            $t->foreignUuid('licensed_company_id')->constrained('licensed_companies');
            $t->string('device_id', 64);
            $t->foreign('device_id')->references('id')->on('licensed_devices');
            $t->string('source_company_key', 80)->index();
            $t->string('company_name', 120);
            $t->string('destination_slug', 40)->unique();
            $t->string('state', 20)->index();
            $t->string('failed_phase', 20)->nullable();
            $t->string('failure_code', 60)->nullable();
            $t->string('failure_message', 500)->nullable();
            $t->unsignedBigInteger('upload_bytes')->default(0);
            $t->string('upload_checksum', 64)->nullable();
            $t->unsignedInteger('chunk_bytes');
            $t->unsignedInteger('chunk_count')->default(0);
            $t->json('received_chunks')->nullable();
            $t->unsignedBigInteger('received_bytes')->default(0);
            $t->json('source_schema')->nullable();
            $t->json('progress')->nullable();
            $t->json('validation')->nullable();
            $t->unsignedInteger('attempts')->default(0);
            $t->string('lease_owner', 80)->nullable();
            $t->timestamp('lease_until')->nullable()->index();
            $t->timestamp('frozen_at')->nullable();
            $t->timestamp('uploaded_at')->nullable();
            $t->timestamp('validated_at')->nullable();
            $t->timestamp('committed_at')->nullable();
            $t->timestamp('cancelled_at')->nullable();
            $t->timestamp('failed_at')->nullable();
            $t->timestamp('purged_at')->nullable();
            $t->timestamps();
        });

        $s->create('control_heartbeats', function (Blueprint $t) {
            $t->string('name', 80)->primary();
            $t->timestamp('seen_at');
        });
    }

    public function down(): void
    {
        foreach (['control_heartbeats', 'company_migrations', 'company_user_sessions'] as $table) {
            Schema::connection('control')->dropIfExists($table);
        }
    }
};
