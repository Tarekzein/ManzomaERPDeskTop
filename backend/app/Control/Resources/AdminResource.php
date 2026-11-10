<?php

namespace App\Control\Resources;

use App\Control\Models\ControlAdmin;
use App\Control\Services\ControlAdminService;
use Filament\Actions\EditAction;
use Filament\Forms\Components\TextInput;
use Filament\Forms\Components\Toggle;
use Filament\Resources\Resource;
use Filament\Schemas\Schema;
use Filament\Tables\Columns\IconColumn;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Filters\TernaryFilter;
use Filament\Tables\Table;

class AdminResource extends Resource
{
    protected static ?string $model = ControlAdmin::class;

    protected static ?int $navigationSort = 5;

    protected static string|\BackedEnum|null $navigationIcon = 'heroicon-o-users';

    public static function getNavigationLabel(): string
    {
        return __('control.administrators');
    }

    public static function getModelLabel(): string
    {
        return __('control.administrator');
    }

    public static function getPluralModelLabel(): string
    {
        return __('control.administrators');
    }

    public static function form(Schema $schema): Schema
    {
        return $schema->components([
            TextInput::make('name')->label(__('control.name'))->required()->maxLength(150),
            TextInput::make('email')->label(__('control.email'))->email()->required()->maxLength(255)->unique(ignoreRecord: true),
            TextInput::make('password')->label(__('control.password'))->password()->revealable()->minLength(12)->maxLength(255)
                ->required(fn (string $operation) => $operation === 'create')->dehydrated(fn ($state) => filled($state))
                ->helperText(__('control.password_help'))->confirmed(),
            TextInput::make('password_confirmation')->label(__('control.setup_confirm'))->password()->revealable()->dehydrated(false),
            Toggle::make('active')->label(__('control.active'))->default(true)->helperText(__('control.admin_access_help')),
        ]);
    }

    public static function table(Table $table): Table
    {
        return $table->columns([
            TextColumn::make('name')->label(__('control.name'))->searchable()->sortable(),
            TextColumn::make('email')->label(__('control.email'))->searchable(),
            IconColumn::make('active')->label(__('control.active'))->boolean(),
            TextColumn::make('created_at')->label(__('control.created_at'))->dateTime('d/m/Y H:i')->timezone('Africa/Cairo')->sortable(),
        ])->filters([TernaryFilter::make('active')->label(__('control.active'))])
            ->recordActions([EditAction::make()->mutateRecordDataUsing(function (array $data): array {
                unset($data['password'], $data['remember_token']);

                return $data;
            })->using(fn (ControlAdmin $record, array $data) => app(ControlAdminService::class)->save($data, $record))->successNotificationTitle(__('control.saved'))])
            ->defaultSort('name')->persistFiltersInSession();
    }

    public static function canDelete($record): bool
    {
        return false;
    }

    public static function getPages(): array
    {
        return ['index' => Pages\ManageAdmins::route('/')];
    }
}
