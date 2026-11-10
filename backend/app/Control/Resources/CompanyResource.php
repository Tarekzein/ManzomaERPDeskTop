<?php

namespace App\Control\Resources;

use App\Control\Models\LicensedCompany;
use App\Control\Services\LicenseService;
use App\Control\Support\ControlDetails;
use App\Control\Support\ControlTable;
use Filament\Actions\Action;
use Filament\Actions\ActionGroup;
use Filament\Resources\Resource;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Filters\SelectFilter;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;

class CompanyResource extends Resource
{
    protected static ?string $model = LicensedCompany::class;

    protected static ?int $navigationSort = 2;

    protected static string|\BackedEnum|null $navigationIcon = 'heroicon-o-building-office';

    public static function getNavigationLabel(): string
    {
        return __('control.companies');
    }

    public static function getModelLabel(): string
    {
        return __('control.company');
    }

    public static function getPluralModelLabel(): string
    {
        return __('control.companies');
    }

    public static function getEloquentQuery(): Builder
    {
        return parent::getEloquentQuery()->with(['registration', 'device', 'license']);
    }

    public static function table(Table $table): Table
    {
        return $table->columns([TextColumn::make('name')->label(__('control.name'))->searchable()->formatStateUsing(fn ($state, $record) => $record->mode === 'offline' && ! $record->registered_at ? __('control.unused_capacity') : $state), TextColumn::make('license.customer_name')->label(__('control.license_customer'))->searchable(), TextColumn::make('mode')->label(__('control.mode'))->formatStateUsing(fn ($state) => __('control.mode_'.$state))->badge(), TextColumn::make('company_key')->label(__('control.company_key'))->searchable()->limit(16)->copyable()->toggleable(isToggledHiddenByDefault: true), TextColumn::make('device.name')->label(__('control.owning_device'))->searchable(), TextColumn::make('registration.status')->label(__('control.provisioning_status'))->formatStateUsing(fn ($state) => __('control.provisioning_'.$state))->badge(), TextColumn::make('registered_at')->label(__('control.registered_at'))->dateTime('d/m/Y H:i')->timezone('Africa/Cairo'), TextColumn::make('device.last_seen_at')->label(__('control.last_seen_at'))->since(), TextColumn::make('reserved_until')->label(__('control.reserved_until'))->dateTime('d/m/Y H:i')->timezone('Africa/Cairo')])->filters([ControlTable::licenseFilter(),
            SelectFilter::make('mode')->label(__('control.mode'))->options(['online' => __('control.mode_online'), 'offline' => __('control.mode_offline')]),
            SelectFilter::make('provisioning')->label(__('control.provisioning_status'))->options(['ready' => __('control.provisioning_ready'), 'installing' => __('control.provisioning_installing'), 'failed' => __('control.provisioning_failed')])
                ->query(fn (Builder $query, array $data) => $query->when($data['value'] ?? null, fn ($q, $value) => $q->whereHas('registration', fn ($r) => $r->where('status', $value)))),
            SelectFilter::make('registration_state')->label(__('control.registration_state'))->options(['registered' => __('control.registered'), 'reserved' => __('control.reserved')])->default('registered')->query(fn (Builder $query, array $data) => match ($data['value'] ?? null) {
                'registered' => $query->whereNotNull('registered_at'), 'reserved' => $query->whereNull('registered_at'), default => $query
            })])->recordActions([ActionGroup::make([
                ControlTable::detailsAction(fn (LicensedCompany $record) => ControlDetails::rows([
                    'name' => $record->name, 'company_key' => $record->company_key, 'license_customer' => $record->license?->customer_name,
                    'mode' => $record->mode, 'owning_device' => $record->device?->name,
                    'provisioning_status' => $record->registration ? __('control.provisioning_'.$record->registration->status) : null,
                    'registered_at' => $record->registered_at?->timezone('Africa/Cairo')->format('d/m/Y H:i'),
                    'reserved_until' => $record->reserved_until?->timezone('Africa/Cairo')->format('d/m/Y H:i'),
                ])),
                Action::make('history')->label(__('control.events'))->url(fn (LicensedCompany $record) => EventResource::getUrl('index', ['filters' => ['license_id' => ['value' => $record->license_id]]])),
                Action::make('release')->label(__('control.release'))->color('danger')->requiresConfirmation()->modalDescription(__('control.release_help'))->action(fn ($record) => app(LicenseService::class)->releaseCompany($record))->successNotificationTitle(__('control.saved')),
            ])->label(__('control.manage'))->button()])->headerActions([
                ControlTable::exportAction('companies', [
                    'name' => fn ($r) => $r->name, 'company_key' => fn ($r) => $r->company_key, 'license_customer' => fn ($r) => $r->license?->customer_name,
                    'mode' => fn ($r) => __('control.mode_'.$r->mode), 'owning_device' => fn ($r) => $r->device?->name,
                    'registered_at' => fn ($r) => $r->registered_at?->timezone('Africa/Cairo')->format('Y-m-d H:i:s'),
                    'reserved_until' => fn ($r) => $r->reserved_until?->timezone('Africa/Cairo')->format('Y-m-d H:i:s'),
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
        return ['index' => Pages\ListCompanies::route('/')];
    }
}
