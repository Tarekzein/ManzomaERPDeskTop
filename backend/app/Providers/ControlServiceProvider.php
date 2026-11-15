<?php

namespace App\Providers;

use App\Control\Models\ControlAdmin;
use Illuminate\Support\ServiceProvider;

class ControlServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        if (config('licensing.control_enabled')) {
            $sessions = storage_path('framework/control-sessions');
            // Race-safe: concurrent first requests may create the folder at the same moment.
            if (! is_dir($sessions) && ! @mkdir($sessions, 0700, true) && ! is_dir($sessions)) {
                throw new \RuntimeException('Cannot create the licensing session folder.');
            }
            config(['session.driver' => 'file', 'session.files' => $sessions, 'session.cookie' => 'manzoma_control_session']);
        }
        config(['auth.guards.control' => ['driver' => 'session', 'provider' => 'control_admins'],
            'auth.providers.control_admins' => ['driver' => 'eloquent', 'model' => ControlAdmin::class]]);
    }

    public function boot(): void
    {
        $this->publishes([resource_path('control-assets') => public_path()], 'manzoma-control-assets');
    }
}
