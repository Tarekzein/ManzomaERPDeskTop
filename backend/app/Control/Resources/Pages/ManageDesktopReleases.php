<?php

namespace App\Control\Resources\Pages;

use App\Control\Resources\DesktopReleaseResource;
use Filament\Actions\Action;
use Filament\Resources\Pages\ManageRecords;

class ManageDesktopReleases extends ManageRecords
{
    use Concerns\HandlesControlErrors;

    protected static string $resource = DesktopReleaseResource::class;

    protected function getHeaderActions(): array
    {
        return [
            Action::make('landing')->label(__('control.release_view_page'))->icon('heroicon-o-globe-alt')->color('gray')->url(url('/'))->openUrlInNewTab(),
            Action::make('upload')->label(__('control.release_upload'))->icon('heroicon-o-arrow-up-tray')->url(DesktopReleaseResource::getUrl('upload')),
        ];
    }
}
