<?php

namespace App\Control\Resources;

use App\Control\Models\LicenseEvent;
use App\Control\Support\ControlDetails;
use App\Control\Support\ControlTable;
use Filament\Forms\Components\DatePicker;
use Filament\Resources\Resource;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Columns\ViewColumn;
use Filament\Tables\Filters\Filter;
use Filament\Tables\Filters\SelectFilter;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Carbon;

class EventResource extends Resource
{
    protected static ?string $model = LicenseEvent::class;

    protected static ?int $navigationSort = 4;

    protected static string|\BackedEnum|null $navigationIcon = 'heroicon-o-clock';

    public static function getNavigationLabel(): string
    {
        return __('control.events');
    }

    public static function getModelLabel(): string
    {
        return __('control.event_record');
    }

    public static function getPluralModelLabel(): string
    {
        return __('control.events');
    }

    public static function getEloquentQuery(): Builder
    {
        return parent::getEloquentQuery()->with(['license', 'actor']);
    }

    public static function table(Table $table): Table
    {
        return $table->columns([
            TextColumn::make('event')->label(__('control.event'))->formatStateUsing(fn ($state) => ControlDetails::eventLabel($state))->searchable()->wrap(),
            TextColumn::make('created_at')->label(__('control.created_at'))->dateTime('d/m/Y H:i')->timezone('Africa/Cairo')->sortable(),
            TextColumn::make('license.customer_name')->label(__('control.license_customer'))->searchable()->placeholder(__('control.system')),
            TextColumn::make('actor.name')->label(__('control.operator'))->searchable()->placeholder(__('control.system')),
            ViewColumn::make('details')->label(__('control.details'))->view('control.audit-summary'),
        ])->filters([
            ControlTable::licenseFilter(),
            SelectFilter::make('event')->label(__('control.event'))->options(fn () => LicenseEvent::distinct()->pluck('event', 'event')->map(fn ($event) => ControlDetails::eventLabel($event))->all())->searchable(),
            SelectFilter::make('actor_id')->label(__('control.operator'))->relationship('actor', 'name')->searchable()->preload(),
            Filter::make('date')->label(__('control.date_range'))->schema([
                DatePicker::make('from')->label(__('control.from')),
                DatePicker::make('until')->label(__('control.until'))->afterOrEqual('from'),
            ])->query(fn (Builder $query, array $data) => $query
                ->when($data['from'] ?? null, fn ($q, $date) => $q->where('created_at', '>=', Carbon::parse($date, 'Africa/Cairo')->startOfDay()->utc()))
                ->when($data['until'] ?? null, fn ($q, $date) => $q->where('created_at', '<=', Carbon::parse($date, 'Africa/Cairo')->endOfDay()->utc())))
                ->indicateUsing(fn (array $data) => array_filter([
                    ! empty($data['from']) ? __('control.from').': '.$data['from'] : null,
                    ! empty($data['until']) ? __('control.until').': '.$data['until'] : null,
                ])),
        ])->recordActions([
            ControlTable::detailsAction(fn (LicenseEvent $record) => array_merge([
                ['label' => __('control.event'), 'value' => ControlDetails::eventLabel($record->event)],
                ['label' => __('control.created_at'), 'value' => $record->created_at->timezone('Africa/Cairo')->format('d/m/Y H:i')],
                ['label' => __('control.license_customer'), 'value' => $record->license?->customer_name ?? __('control.system')],
                ['label' => __('control.license_id'), 'value' => $record->license_id ?? __('control.not_recorded')],
                ['label' => __('control.operator'), 'value' => $record->actor?->name ?? __('control.system')],
                ['label' => __('control.actor_id'), 'value' => $record->actor_id ?? __('control.not_recorded')],
            ], ControlDetails::rows($record->details ?? []))),
        ])->recordAction('details')->headerActions([
            ControlTable::exportAction('events', [
                'created_at' => fn ($r) => $r->created_at->timezone('Africa/Cairo')->format('Y-m-d H:i:s'),
                'license_customer' => fn ($r) => $r->license?->customer_name,
                'license_id' => fn ($r) => $r->license_id,
                'operator' => fn ($r) => $r->actor?->name ?? __('control.system'),
                'event' => fn ($r) => ControlDetails::eventLabel($r->event),
                'details' => fn ($r) => implode(' | ', array_map(fn ($row) => $row['label'].': '.$row['value'], ControlDetails::rows($r->details ?? []))),
            ]),
        ])->defaultSort('created_at', 'desc')->persistFiltersInSession()->persistSearchInSession()
            ->emptyStateHeading(__('control.no_events'))->emptyStateDescription(__('control.no_events_help'));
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
        return ['index' => Pages\ListEvents::route('/')];
    }
}
