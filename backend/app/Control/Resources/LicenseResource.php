<?php

namespace App\Control\Resources;

use App\Control\Models\License;
use App\Control\Services\LicenseService;
use App\Control\Support\ControlDetails;
use App\Control\Support\ControlTable;
use App\Modules\Core\Http\Middleware\SelectCompany;
use Filament\Actions\Action;
use Filament\Actions\ActionGroup;
use Filament\Actions\EditAction;
use Filament\Forms\Components\DateTimePicker;
use Filament\Forms\Components\Select;
use Filament\Forms\Components\Textarea;
use Filament\Forms\Components\TextInput;
use Filament\Infolists\Components\TextEntry;
use Filament\Resources\Resource;
use Filament\Schemas\Schema;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Filters\SelectFilter;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;

class LicenseResource extends Resource
{
    protected static ?string $model = License::class;

    protected static ?int $navigationSort = 1;

    protected static string|\BackedEnum|null $navigationIcon = 'heroicon-o-key';

    public static function getNavigationLabel(): string
    {
        return __('control.licenses');
    }

    public static function getModelLabel(): string
    {
        return __('control.license');
    }

    public static function getPluralModelLabel(): string
    {
        return __('control.licenses');
    }

    public static function getEloquentQuery(): Builder
    {
        return parent::getEloquentQuery()->withCount('companies')->withCount(['devices as occupied_devices_count' => fn ($query) => $query->where(fn ($q) => $q->where('status', 'active')->orWhere('offline_reserved_until', '>', now()))]);
    }

    public static function form(Schema $schema): Schema
    {
        return $schema->components([
            TextInput::make('customer_name')->label(__('control.customer_name'))->required()->maxLength(150), TextInput::make('email')->label(__('control.email'))->email()->maxLength(255),
            Select::make('mode')->label(__('control.mode'))->options(['online' => __('control.mode_online'), 'offline' => __('control.mode_offline'), 'hybrid' => __('control.mode_hybrid')])->required()->default('hybrid')->live(),
            Select::make('status')->label(__('control.status'))->options(['active' => __('control.status_active'), 'suspended' => __('control.status_suspended'), 'revoked' => __('control.status_revoked')])->required()->default('active'),
            TextInput::make('max_companies')->label(__('control.max_companies'))->helperText(__('control.one_company_per_device'))->numeric()->integer()->minValue(1)->maxValue(10000)->required()->default(1), TextInput::make('max_devices')->label(__('control.max_devices'))->numeric()->integer()->minValue(1)->maxValue(10000)->required()->default(1),
            DateTimePicker::make('expires_at')->label(__('control.expires_at'))->timezone('Africa/Cairo')->required()->default(now()->addYear()), Textarea::make('notes')->label(__('control.notes'))->maxLength(5000)->columnSpanFull(),
        ]);
    }

    public static function table(Table $table): Table
    {
        return $table->columns([
            TextColumn::make('customer_name')->label(__('control.customer_name'))->searchable()->sortable(), TextColumn::make('email')->label(__('control.email'))->searchable()->toggleable(isToggledHiddenByDefault: true), TextColumn::make('id')->label(__('control.license_id'))->searchable()->copyable()->toggleable(isToggledHiddenByDefault: true), TextColumn::make('mode')->label(__('control.mode'))->formatStateUsing(fn ($state) => __('control.mode_'.$state))->badge(), TextColumn::make('status')->label(__('control.status'))->formatStateUsing(fn ($state) => __('control.status_'.$state))->badge()->color(fn ($state) => match ($state) {
                'active' => 'success', 'suspended' => 'warning', default => 'danger'
            }),
            TextColumn::make('registered_companies_count')->counts('registeredCompanies')->label(__('control.company_usage'))->formatStateUsing(fn ($state, License $record) => $state.' / '.$record->max_companies)->extraCellAttributes(['dir' => 'ltr'])->tooltip(__('control.usage_hint')),
            TextColumn::make('reserved_companies_count')->counts('reservedCompanies')->label(__('control.unused_reservations'))->tooltip(__('control.reservations_help'))->toggleable(isToggledHiddenByDefault: true),
            TextColumn::make('free_companies')->label(__('control.free_capacity'))->state(fn (License $record) => max(0, $record->max_companies - $record->companies_count))->toggleable(isToggledHiddenByDefault: true),
            TextColumn::make('occupied_devices_count')->label(__('control.device_usage'))->formatStateUsing(fn ($state, License $record) => $state.' / '.$record->max_devices)->extraCellAttributes(['dir' => 'ltr'])->tooltip(__('control.device_usage_hint')),
            TextColumn::make('expires_at')->label(__('control.expires_at'))->dateTime('d/m/Y H:i')->timezone('Africa/Cairo')->sortable()->color(fn (License $record) => $record->expires_at->isPast() ? 'danger' : ($record->expires_at->lte(now()->addDays(30)) ? 'warning' : null)),
        ])->filters([
            SelectFilter::make('status')->label(__('control.status'))->options(['active' => __('control.status_active'), 'suspended' => __('control.status_suspended'), 'revoked' => __('control.status_revoked')]),
            SelectFilter::make('mode')->label(__('control.mode'))->options(['online' => __('control.mode_online'), 'offline' => __('control.mode_offline'), 'hybrid' => __('control.mode_hybrid')]),
            SelectFilter::make('expiry')->label(__('control.expiry'))->options(['expired' => __('control.expired'), 'soon' => __('control.expiring'), 'valid' => __('control.valid')])
                ->query(fn (Builder $query, array $data) => match ($data['value'] ?? null) {
                    'expired' => $query->where('expires_at', '<=', now()),
                    'soon' => $query->where('status', 'active')->whereBetween('expires_at', [now(), now()->addDays(30)]),
                    'valid' => $query->where('expires_at', '>', now()),
                    default => $query,
                }),
        ])->recordActions([ActionGroup::make([
            ControlTable::detailsAction(fn (License $record) => ControlDetails::rows([
                'customer_name' => $record->customer_name, 'email' => $record->email, 'license_id' => $record->id,
                'mode' => $record->mode, 'status' => $record->status, 'expires_at' => $record->expires_at->timezone('Africa/Cairo')->format('d/m/Y H:i'),
                'max_companies' => $record->max_companies, 'max_devices' => $record->max_devices,
                'companies_count' => $record->companies()->count(), 'devices_count' => $record->devices()->count(), 'notes' => $record->notes,
            ])),
            EditAction::make()->successNotificationTitle(__('control.saved'))->using(fn (License $record, array $data) => app(LicenseService::class)->save($data, $record)),
            Action::make('renew')->label(__('control.renew'))->icon('heroicon-o-calendar-days')
                ->schema([DateTimePicker::make('expires_at')->label(__('control.expires_at'))->timezone('Africa/Cairo')->required()->default(fn (License $record) => ($record->expires_at->isFuture() ? $record->expires_at : now())->addYear())->helperText(__('control.renew_help'))])
                ->action(fn (License $record, array $data) => app(LicenseService::class)->renew($record, $data['expires_at']))->successNotificationTitle(__('control.saved')),
            Action::make('suspend')->label(__('control.suspend_license'))->color('warning')->visible(fn (License $record) => $record->status === 'active')->requiresConfirmation()->modalDescription(__('control.status_help'))
                ->action(fn (License $record) => app(LicenseService::class)->changeStatus($record, 'suspended'))->successNotificationTitle(__('control.saved')),
            Action::make('resume')->label(__('control.resume_license'))->color('success')->visible(fn (License $record) => $record->status !== 'active')->requiresConfirmation()->modalDescription(__('control.resume_help'))
                ->action(fn (License $record) => app(LicenseService::class)->changeStatus($record, 'active'))->successNotificationTitle(__('control.saved')),
            Action::make('revokeLicense')->label(__('control.revoke_license'))->color('danger')->visible(fn (License $record) => $record->status !== 'revoked')->requiresConfirmation()->modalDescription(__('control.status_help'))
                ->action(fn (License $record) => app(LicenseService::class)->changeStatus($record, 'revoked'))->successNotificationTitle(__('control.saved')),
            Action::make('rotateKey')->label(__('control.rotate_key'))->icon('heroicon-o-arrow-path')->color('warning')->requiresConfirmation()->modalDescription(__('control.rotate_help'))
                ->action(fn (License $record) => app(LicenseService::class)->rotateActivationKey($record))->successNotificationTitle(__('control.key_replaced')),
            Action::make('devices')->label(__('control.devices'))->url(fn (License $record) => DeviceResource::getUrl('index', ['filters' => ['license_id' => ['value' => $record->id]]])),
            Action::make('companies')->label(__('control.companies'))->url(fn (License $record) => CompanyResource::getUrl('index', ['filters' => ['license_id' => ['value' => $record->id], 'registration_state' => ['value' => null]]])),
            Action::make('history')->label(__('control.events'))->url(fn (License $record) => EventResource::getUrl('index', ['filters' => ['license_id' => ['value' => $record->id]]])),
            Action::make('activation')->label(__('control.activation'))->modalDescription(__('control.activation_help'))
                ->schema([TextEntry::make('activation_key')->label(__('control.activation_key'))->state(fn (License $record) => app(LicenseService::class)->activationKey($record))->copyable()->copyMessage(__('control.copied'))->extraAttributes(['dir' => 'ltr', 'style' => 'overflow-wrap:anywhere;font-family:monospace'])])
                ->modalSubmitAction(false)->modalCancelActionLabel(__('control.close'))
                ->mountUsing(function (License $record, Schema $schema) {
                    $schema->fill();
                    app(LicenseService::class)->audit($record->id, 'activation.viewed');
                }),
            Action::make('online')->visible(fn (License $record) => $record->mode !== 'offline')->label(__('control.online'))->schema([Select::make('slug')->label(__('control.slug'))->options(fn () => collect(config('erp.multi_company') ? SelectCompany::companies() : [['slug' => 'default', 'name' => config('app.name')]])->pluck('name', 'slug')->all())->required()])->action(fn (License $record, array $data) => app(LicenseService::class)->bindOnline($record, $data['slug']))->successNotificationTitle(__('control.saved')),
        ])->label(__('control.manage'))->button()])->headerActions([
            ControlTable::exportAction('licenses', [
                'customer_name' => fn ($r) => $r->customer_name, 'email' => fn ($r) => $r->email,
                'license_id' => fn ($r) => $r->id, 'mode' => fn ($r) => __('control.mode_'.$r->mode), 'status' => fn ($r) => __('control.status_'.$r->status),
                'max_companies' => fn ($r) => $r->max_companies, 'max_devices' => fn ($r) => $r->max_devices,
                'expires_at' => fn ($r) => $r->expires_at->timezone('Africa/Cairo')->format('Y-m-d H:i:s'),
            ]),
        ])->defaultSort('created_at', 'desc')->persistFiltersInSession()->persistSearchInSession();
    }

    public static function getPages(): array
    {
        return ['index' => Pages\ManageLicenses::route('/')];
    }
}
