<?php

namespace App\Control\Services;

use App\Control\Models\ControlAdmin;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class ControlAdminService
{
    public function save(array $data, ?ControlAdmin $record = null): ControlAdmin
    {
        $data = Validator::make($data, [
            'name' => 'required|string|max:150',
            'email' => ['required', 'email', 'max:255', Rule::unique('control.control_admins', 'email')->ignore($record?->id)],
            'password' => [$record ? 'nullable' : 'required', 'string', 'min:12', 'max:255'],
            'active' => 'required|boolean',
        ])->validate();

        return DB::connection('control')->transaction(function () use ($data, $record) {
            // One shared lock serializes concurrent attempts to disable the last administrators.
            DB::connection('control')->table('control_bootstrap')->where('id', 1)->lockForUpdate()->first();
            if ($record) {
                $record = ControlAdmin::whereKey($record->id)->lockForUpdate()->firstOrFail();
                if (! $data['active'] && ((string) $record->id === (string) auth('control')->id() || ! ControlAdmin::where('active', true)->whereKeyNot($record->id)->exists())) {
                    throw ValidationException::withMessages(['active' => __('control.admin_keep_active')]);
                }
            }
            $passwordChanged = ! empty($data['password']);
            if (! $passwordChanged) {
                unset($data['password']);
            } else {
                $data['remember_token'] = Str::random(60);
            }
            $created = ! $record;
            $record ??= new ControlAdmin;
            $record->fill($data)->save();
            app(LicenseService::class)->audit(null, $created ? 'admin.created' : 'admin.updated', [
                'admin_id' => $record->id, 'name' => $record->name, 'email' => $record->email,
                'active' => $record->active, 'credentials_changed' => $passwordChanged,
            ]);

            return $record;
        });
    }
}
