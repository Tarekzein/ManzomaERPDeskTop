<?php

namespace App\Control\Resources;

use App\Control\Models\DesktopRelease;
use App\Control\Services\DesktopReleaseService;
use Filament\Actions\Action;
use Filament\Actions\ActionGroup;
use Filament\Actions\EditAction;
use Filament\Forms\Components\Textarea;
use Filament\Forms\Components\TextInput;
use Filament\Resources\Resource;
use Filament\Schemas\Schema;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Filters\SelectFilter;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;

/** Desktop installers (Windows, macOS Apple Silicon, macOS Intel) offered on the public download page. */
class DesktopReleaseResource extends Resource
{
    protected static ?string $model = DesktopRelease::class;

    protected static ?int $navigationSort = 6;

    protected static string|\BackedEnum|null $navigationIcon = 'heroicon-o-arrow-down-tray';

    public static function getNavigationLabel(): string
    {
        return __('control.releases');
    }

    public static function getModelLabel(): string
    {
        return __('control.release_record');
    }

    public static function getPluralModelLabel(): string
    {
        return __('control.releases');
    }

    public static function platformLabel(?string $platform): string
    {
        return $platform ? __('control.platform_'.$platform) : '';
    }

    public static function getEloquentQuery(): Builder
    {
        // Unfinished uploads are resumed from the upload page and pruned after a day.
        return parent::getEloquentQuery()->where('status', '!=', 'uploading');
    }

    public static function form(Schema $schema): Schema
    {
        return $schema->components([
            TextInput::make('version')->label(__('control.release_version'))->required()->maxLength(40)->regex('/^[0-9A-Za-z][0-9A-Za-z.+_-]*$/'),
            Textarea::make('notes')->label(__('control.release_notes'))->maxLength(2000)->columnSpanFull(),
        ]);
    }

    public static function table(Table $table): Table
    {
        $current = null;
        $latest = function () use (&$current): array {
            return $current ??= collect(app(DesktopReleaseService::class)->latest())->filter()->map->id->values()->all();
        };

        return $table->columns([
            TextColumn::make('platform')->label(__('control.release_platform'))->formatStateUsing(fn ($state) => self::platformLabel($state))->badge()->color('gray'),
            TextColumn::make('version')->label(__('control.release_version'))->searchable()->sortable()->extraCellAttributes(['dir' => 'ltr'])
                ->description(fn (DesktopRelease $record) => in_array($record->id, $latest(), true) ? __('control.release_current') : null),
            TextColumn::make('file_name')->label(__('control.release_file'))->searchable()->extraCellAttributes(['dir' => 'ltr'])->toggleable(),
            TextColumn::make('size')->label(__('control.release_size'))->formatStateUsing(fn ($state) => DesktopRelease::formatBytes((int) $state))->extraCellAttributes(['dir' => 'ltr']),
            TextColumn::make('status')->label(__('control.status'))->formatStateUsing(fn ($state) => __('control.release_status_'.$state))->badge()
                ->color(fn ($state) => $state === 'published' ? 'success' : 'gray'),
            TextColumn::make('downloads')->label(__('control.release_downloads'))->numeric()->sortable(),
            TextColumn::make('published_at')->label(__('control.release_published_at'))->dateTime('d/m/Y H:i')->timezone('Africa/Cairo')->sortable(),
            TextColumn::make('sha256')->label('SHA-256')->copyable()->copyMessage(__('control.copied'))->limit(16)->extraCellAttributes(['dir' => 'ltr', 'style' => 'font-family:monospace'])->toggleable(isToggledHiddenByDefault: true),
        ])->filters([
            SelectFilter::make('platform')->label(__('control.release_platform'))->options(collect(DesktopRelease::PLATFORMS)->mapWithKeys(fn ($p) => [$p => self::platformLabel($p)])->all()),
            SelectFilter::make('status')->label(__('control.status'))->options(['published' => __('control.release_status_published'), 'hidden' => __('control.release_status_hidden')]),
        ])->recordActions([ActionGroup::make([
            Action::make('download')->label(__('control.release_download'))->icon('heroicon-o-arrow-down-tray')->url(fn (DesktopRelease $record) => $record->url())->openUrlInNewTab(),
            EditAction::make()->successNotificationTitle(__('control.saved')),
            Action::make('publish')->label(__('control.release_publish'))->icon('heroicon-o-eye')->color('success')->visible(fn (DesktopRelease $record) => $record->status !== 'published')
                ->requiresConfirmation()->modalDescription(__('control.release_publish_help'))
                ->action(fn (DesktopRelease $record) => app(DesktopReleaseService::class)->publish($record))->successNotificationTitle(__('control.saved')),
            Action::make('hide')->label(__('control.release_hide'))->icon('heroicon-o-eye-slash')->color('warning')->visible(fn (DesktopRelease $record) => $record->status === 'published')
                ->requiresConfirmation()->modalDescription(__('control.release_hide_help'))
                ->action(fn (DesktopRelease $record) => app(DesktopReleaseService::class)->hide($record))->successNotificationTitle(__('control.saved')),
            Action::make('delete')->label(__('control.release_delete'))->icon('heroicon-o-trash')->color('danger')
                ->requiresConfirmation()->modalDescription(__('control.release_delete_help'))
                ->action(fn (DesktopRelease $record) => app(DesktopReleaseService::class)->delete($record))->successNotificationTitle(__('control.release_deleted')),
        ])->label(__('control.manage'))->button()])
            ->emptyStateHeading(__('control.release_empty'))->emptyStateDescription(__('control.release_empty_help'))
            ->defaultSort('created_at', 'desc');
    }

    public static function getPages(): array
    {
        return ['index' => Pages\ManageDesktopReleases::route('/'), 'upload' => Pages\UploadDesktopRelease::route('/upload')];
    }
}
