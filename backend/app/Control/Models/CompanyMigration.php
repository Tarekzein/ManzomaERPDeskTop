<?php

namespace App\Control\Models;

/** One offline-to-online conversion, identified by the desktop's operation UUID. */
class CompanyMigration extends ControlModel
{
    public const STATES = ['preflight', 'frozen', 'uploading', 'importing', 'validating', 'ready_to_commit', 'committing', 'committed', 'failed', 'cancelled'];

    /** States in which the source company must stay frozen and no second operation may start. */
    public const ACTIVE = ['preflight', 'frozen', 'uploading', 'importing', 'validating', 'ready_to_commit', 'committing'];

    public const CANCELLABLE = ['preflight', 'frozen', 'uploading', 'importing', 'validating', 'ready_to_commit', 'failed'];

    public $incrementing = false;

    protected $keyType = 'string';

    protected function casts(): array
    {
        return [
            'received_chunks' => 'array', 'source_schema' => 'array', 'progress' => 'array', 'validation' => 'array',
            'upload_bytes' => 'integer', 'received_bytes' => 'integer', 'chunk_bytes' => 'integer', 'chunk_count' => 'integer', 'attempts' => 'integer',
            'lease_until' => 'immutable_datetime', 'frozen_at' => 'immutable_datetime', 'uploaded_at' => 'immutable_datetime', 'validated_at' => 'immutable_datetime',
            'committed_at' => 'immutable_datetime', 'cancelled_at' => 'immutable_datetime', 'failed_at' => 'immutable_datetime', 'purged_at' => 'immutable_datetime',
        ];
    }

    public function license()
    {
        return $this->belongsTo(License::class);
    }

    public function company()
    {
        return $this->belongsTo(LicensedCompany::class, 'licensed_company_id');
    }

    public function device()
    {
        return $this->belongsTo(LicensedDevice::class, 'device_id');
    }

    public function terminal(): bool
    {
        return in_array($this->state, ['committed', 'failed', 'cancelled'], true);
    }
}
