<?php

namespace App\Control\Widgets;

use App\Control\Models\License;
use App\Control\Models\LicensedCompany;
use App\Control\Models\LicensedDevice;
use App\Control\Resources\CompanyResource;
use App\Control\Resources\DeviceResource;
use App\Control\Resources\LicenseResource;
use Filament\Widgets\StatsOverviewWidget;
use Filament\Widgets\StatsOverviewWidget\Stat;

class LicenseStats extends StatsOverviewWidget
{
    protected function getStats(): array
    {
        return [
            Stat::make(__('control.active_licenses'), License::where('status', 'active')->where('expires_at', '>', now())->count())->url(LicenseResource::getUrl('index', ['filters' => ['status' => ['value' => 'active'], 'expiry' => ['value' => 'valid']]])),
            Stat::make(__('control.recent_devices'), LicensedDevice::where('status', 'active')->where('last_seen_at', '>', now()->subMinutes(5))->count())->description(__('control.recent_help'))->url(DeviceResource::getUrl('index', ['filters' => ['contact' => ['value' => 'recent']]])),
            Stat::make(__('control.allocated_companies'), LicensedCompany::whereNotNull('registered_at')->count())->url(CompanyResource::getUrl('index', ['filters' => ['registration_state' => ['value' => 'registered']]])),
            Stat::make(__('control.unused_reservations'), LicensedCompany::whereNull('registered_at')->count())->description(__('control.reservations_help'))->url(CompanyResource::getUrl('index', ['filters' => ['registration_state' => ['value' => 'reserved']]])),
            Stat::make(__('control.expiring'), License::where('status', 'active')->whereBetween('expires_at', [now(), now()->addDays(30)])->count())->color('warning')->url(LicenseResource::getUrl('index', ['filters' => ['expiry' => ['value' => 'soon']]])),
            Stat::make(__('control.expired_licenses'), License::where('expires_at', '<=', now())->count())->color('danger')->url(LicenseResource::getUrl('index', ['filters' => ['expiry' => ['value' => 'expired']]])),
            Stat::make(__('control.suspended_licenses'), License::where('status', 'suspended')->count())->url(LicenseResource::getUrl('index', ['filters' => ['status' => ['value' => 'suspended']]])),
        ];
    }
}
