<?php

namespace App\Control\Resources;

use App\Control\Models\LicensedDevice;
use App\Control\Services\LicenseService;
use App\Control\Support\ControlDetails;
use App\Control\Support\ControlTable;
use Filament\Actions\Action;
use Filament\Actions\ActionGroup;
use Filament\Forms\Components\TextInput;
use Filament\Resources\Resource;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Filters\SelectFilter;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;

class DeviceResource extends Resource
{
    protected static ?string $model = LicensedDevice::class;

    protected static ?int $navigationSort = 3;

    protected static string|\BackedEnum|null $navigationIcon = 'heroicon-o-computer-desktop';

    public static function getNavigationLabel(): string
    {
        return __('control.devices');
    }

    public static function getModelLabel(): string
    {
        return __('control.device');
    }

    public static function getPluralModelLabel(): string
    {
        return __('control.devices');
    }

    public static function getEloquentQuery(): Builder
    {
        return parent::getEloquentQuery()->with(['license', 'assignedCompany']);
    }

    public static function table(Table $table): Table
    {
        return $table->columns([
            TextColumn::make('name')->label(__('control.name'))->searchable()->sortable(),
            TextColumn::make('id')->label(__('control.device_id'))->searchable()->limit(16)->tooltip(fn ($record) => $record->id)->copyable()->toggleable(isToggledHiddenByDefault: true),
            TextColumn::make('license.customer_name')->label(__('control.license_customer'))->searchable(),
            TextColumn::make('assignedCompany.name')->label(__('control.assigned_company'))->searchable()->placeholder(__('control.unassigned')),
            TextColumn::make('status')->label(__('control.status'))->formatStateUsing(fn ($state) => __('control.status_'.$state))->badge()->color(fn ($state) => $state === 'active' ? 'success' : 'danger'),
            TextColumn::make('platform')->label(__('control.platform'))->searchable()->toggleable(),
            TextColumn::make('app_version')->label(__('control.app_version'))->toggleable(),
            TextColumn::make('last_ip')->label(__('control.last_ip'))->searchable()->toggleable(isToggledHiddenByDefault: true),
            TextColumn::make('last_seen_at')->label(__('control.last_seen_at'))->dateTime('d/m/Y H:i')->timezone('Africa/Cairo')->sortable(),
            TextColumn::make('offline_reserved_until')->label(__('control.offline_reserved_until'))->dateTime('d/m/Y H:i')->timezone('Africa/Cairo')->toggleable(isToggledHiddenByDefault: true),
        ])->filters([
            ControlTable::licenseFilter(),
            SelectFilter::make('status')->label(__('control.status'))->options(['active' => __('control.status_active'), 'revoked' => __('control.status_revoked')]),
            SelectFilter::make('assignment')->label(__('control.assigned_company'))->options(['assigned' => __('control.assigned'), 'unassigned' => __('control.unassigned')])
                ->query(fn (Builder $query, array $data) => match ($data['value'] ?? null) {
                    'assigned' => $query->whereNotNull('company_id'), 'unassigned' => $query->whereNull('company_id'), default => $query,
                }),
            SelectFilter::make('contact')->label(__('control.last_seen_at'))->options(['recent' => __('control.recent_devices'), 'stale' => __('control.stale_devices')])
                ->query(fn (Builder $query, array $data) => match ($data['value'] ?? null) {
                    'recent' => $query->where('status', 'active')->where('last_seen_at', '>', now()->subMinutes(5)),
                    'stale' => $query->where(fn ($q) => $q->whereNull('last_seen_at')->orWhere('last_seen_at', '<=', now()->subDays(30))), default => $query,
                }),
        ])->recordActions([ActionGroup::make([
            ControlTable::detailsAction(fn (LicensedDevice $record) => ControlDetails::rows([
                'name' => $record->name, 'device_id' => $record->id, 'license_customer' => $record->license?->customer_name,
                'assigned_company' => $record->assignedCompany?->name, 'status' => $record->status, 'platform' => $record->platform,
                'app_version' => $record->app_version, 'last_ip' => $record->last_ip,
                'last_seen_at' => $record->last_seen_at?->timezone('Africa/Cairo')->format('d/m/Y H:i'),
                'offline_reserved_until' => $record->offline_reserved_until?->timezone('Africa/Cairo')->format('d/m/Y H:i'),
            ])),
            Action::make('rename')->label(__('control.rename_device'))->schema([TextInput::make('name')->label(__('control.name'))->required()->maxLength(120)])
                ->fillForm(fn (LicensedDevice $record) => ['name' => $record->name])
                ->action(fn (LicensedDevice $record, array $data) => app(LicenseService::class)->renameDevice($record, $data['name']))->successNotificationTitle(__('control.saved')),
            Action::make('history')->label(__('control.events'))->url(fn (LicensedDevice $record) => EventResource::getUrl('index', ['filters' => ['license_id' => ['value' => $record->license_id]]])),
            Action::make('revoke')->label(__('control.revoke'))->color('danger')->requiresConfirmation()->modalDescription(__('control.revoke_help'))
                ->visible(fn ($record) => $record->status === 'active')->action(fn ($record) => app(LicenseService::class)->revokeDevice($record))->successNotificationTitle(__('control.saved')),
            Action::make('restore')->label(__('control.restore'))->requiresConfirmation()->visible(fn ($record) => $record->status === 'revoked')
                ->action(fn ($record) => app(LicenseService::class)->restoreDevice($record))->successNotificationTitle(__('control.saved')),
            Action::make('deletePermanently')->label(__('control.delete_device'))->icon('heroicon-o-trash')->color('danger')->requiresConfirmation()
                ->visible(fn ($record) => $record->status === 'revoked')
                ->modalDescription(function (LicensedDevice $record) {
                    $local = $record->companies()->where('mode', 'offline')->pluck('name');

                    return __('control.delete_device_help', ['name' => $record->name]).($local->isEmpty() ? '' : ' '.__('control.delete_device_local_help', ['companies' => $local->implode('، ')]));
                })
                ->schema([TextInput::make('confirmation')->label(__('control.delete_device_type'))->required()->regex('/^\s*delete\s*$/i')
                    ->validationMessages(['required' => __('control.delete_device_type'), 'regex' => __('control.delete_device_type')])
                    ->autocomplete(false)->extraInputAttributes(['dir' => 'ltr'])])
                ->modalSubmitActionLabel(__('control.delete_device'))
                ->action(fn ($record) => app(LicenseService::class)->deleteDevice($record))->successNotificationTitle(__('control.device_deleted')),
        ])->label(__('control.manage'))->button()])->headerActions([
            ControlTable::exportAction('devices', [
                'name' => fn ($r) => $r->name, 'device_id' => fn ($r) => $r->id, 'license_customer' => fn ($r) => $r->license?->customer_name,
                'assigned_company' => fn ($r) => $r->assignedCompany?->name, 'status' => fn ($r) => __('control.status_'.$r->status),
                'platform' => fn ($r) => $r->platform, 'app_version' => fn ($r) => $r->app_version,
                'last_seen_at' => fn ($r) => $r->last_seen_at?->timezone('Africa/Cairo')->format('Y-m-d H:i:s'),
            ]),
        ])->defaultSort('updated_at', 'desc')->persistFiltersInSession()->persistSearchInSession();
    }

    public static function canCreate(): bool
    {
        return false;
    }

    public static function canEdit($record): bool
    {
        return false;
    }

    public static function canDelete($record): bool
    {
        return false;
    }

    public static function getPages(): array
    {
        return ['index' => Pages\ListDevices::route('/')];
    }
}
