<?php

namespace App\Control\Resources;

use App\Control\Models\CompanyMigration;
use App\Control\Services\CompanyMigrationService;
use App\Control\Support\ControlDetails;
use App\Control\Support\ControlTable;
use Filament\Actions\Action;
use Filament\Actions\ActionGroup;
use Filament\Notifications\Notification;
use Filament\Resources\Resource;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Filters\SelectFilter;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

/** Licensing dashboard view of offline-to-online moves: status, reconciliation, safe retry and pre-commit cancellation. */
class ConversionResource extends Resource
{
    protected static ?string $model = CompanyMigration::class;

    protected static ?int $navigationSort = 3;

    protected static string|\BackedEnum|null $navigationIcon = 'heroicon-o-cloud-arrow-up';

    public static function getNavigationLabel(): string
    {
        return __('control.conversions');
    }

    public static function getModelLabel(): string
    {
        return __('control.conversion');
    }

    public static function getPluralModelLabel(): string
    {
        return __('control.conversions');
    }

    public static function getEloquentQuery(): Builder
    {
        return parent::getEloquentQuery()->with(['license', 'device']);
    }

    public static function reconciliation(?array $validation): ?string
    {
        if (! $validation) {
            return null;
        }
        $checks = collect($validation['checks'] ?? []);
        $failed = $checks->where('ok', false)->count();

        return $failed ? __('control.reconciliation_failed', ['failed' => $failed, 'count' => $checks->count()]) : __('control.reconciliation_passed', ['count' => $checks->count()]);
    }

    private static function run(callable $action): void
    {
        try {
            $action();
            Notification::make()->success()->title(__('control.saved'))->send();
        } catch (HttpExceptionInterface $error) {
            Notification::make()->danger()->title(__('control.action_failed'))->body(e(__($error->getMessage())))->send();
        }
    }

    public static function table(Table $table): Table
    {
        $state = fn ($state) => __('control.conversion_state_'.$state);

        return $table->description(__('control.conversion_help'))->columns([
            TextColumn::make('company_name')->label(__('control.name'))->searchable(),
            TextColumn::make('license.customer_name')->label(__('control.license_customer'))->searchable(),
            TextColumn::make('state')->label(__('control.conversion_state'))->formatStateUsing($state)->badge()
                ->color(fn ($state) => match ($state) { 'committed' => 'success', 'failed' => 'danger', 'cancelled' => 'gray', 'ready_to_commit' => 'info', default => 'warning' }),
            TextColumn::make('received_bytes')->label(__('control.upload_progress'))->formatStateUsing(fn ($state, $record) => $record->upload_bytes ? round(100 * $record->received_bytes / max(1, $record->upload_bytes)).'%' : '—'),
            TextColumn::make('validation')->label(__('control.reconciliation'))->state(fn ($record) => self::reconciliation($record->validation))->wrap(),
            TextColumn::make('failure_message')->label(__('control.failure'))->wrap()->limit(80)->toggleable(),
            TextColumn::make('destination_slug')->label(__('control.destination_slug'))->copyable()->toggleable(isToggledHiddenByDefault: true),
            TextColumn::make('device.name')->label(__('control.owning_device')),
            TextColumn::make('updated_at')->label(__('control.last_seen_at'))->since(),
        ])->filters([ControlTable::licenseFilter(), SelectFilter::make('state')->label(__('control.conversion_state'))->options(collect(CompanyMigration::STATES)->mapWithKeys(fn ($s) => [$s => __('control.conversion_state_'.$s)])->all())])
            ->recordActions([ActionGroup::make([
                ControlTable::detailsAction(fn (CompanyMigration $record) => ControlDetails::rows([
                    'name' => $record->company_name, 'license_customer' => $record->license?->customer_name, 'conversion_state' => __('control.conversion_state_'.$record->state),
                    'company_key' => $record->source_company_key, 'destination_slug' => $record->destination_slug, 'website' => app(CompanyMigrationService::class)->destination($record->destination_slug)['url'],
                    'owning_device' => $record->device?->name, 'reconciliation' => self::reconciliation($record->validation),
                    'failed_phase' => $record->failed_phase, 'failure' => $record->failure_message,
                ]) + collect($record->validation['checks'] ?? [])->where('ok', false)->mapWithKeys(fn ($check) => [$check['key'] => trim(($check['detail'] ?? '').' '.json_encode(['source' => $check['source'] ?? null, 'server' => $check['destination'] ?? null], JSON_UNESCAPED_UNICODE))])->all()),
                Action::make('retry')->label(__('control.retry'))->icon('heroicon-o-arrow-path')->visible(fn (CompanyMigration $record) => $record->state === 'failed')
                    ->requiresConfirmation()->modalDescription(__('control.retry_help'))->action(fn (CompanyMigration $record) => self::run(fn () => app(CompanyMigrationService::class)->retry($record))),
                Action::make('cancel')->label(__('control.cancel_conversion'))->icon('heroicon-o-x-circle')->color('danger')->visible(fn (CompanyMigration $record) => in_array($record->state, CompanyMigration::CANCELLABLE, true))
                    ->requiresConfirmation()->modalDescription(__('control.cancel_conversion_help'))->action(fn (CompanyMigration $record) => self::run(fn () => app(CompanyMigrationService::class)->cancel($record, 'administrator'))),
                Action::make('history')->label(__('control.events'))->url(fn (CompanyMigration $record) => EventResource::getUrl('index', ['filters' => ['license_id' => ['value' => $record->license_id]]])),
            ])->label(__('control.manage'))->button()])
            ->defaultSort('updated_at', 'desc')->poll('10s');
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
        return ['index' => Pages\ListConversions::route('/')];
    }
}
