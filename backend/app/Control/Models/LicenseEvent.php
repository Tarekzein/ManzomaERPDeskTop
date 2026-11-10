<?php

namespace App\Control\Models;

class LicenseEvent extends ControlModel
{
    public $timestamps = false;

    public function license()
    {
        return $this->belongsTo(License::class);
    }

    public function actor()
    {
        return $this->belongsTo(ControlAdmin::class, 'actor_id');
    }

    protected function casts(): array
    {
        return ['details' => 'array', 'created_at' => 'immutable_datetime'];
    }
}
