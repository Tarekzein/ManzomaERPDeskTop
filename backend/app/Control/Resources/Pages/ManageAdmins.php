<?php

namespace App\Control\Resources\Pages;

use App\Control\Resources\AdminResource;
use App\Control\Services\ControlAdminService;
use Filament\Actions\CreateAction;
use Filament\Resources\Pages\ManageRecords;

class ManageAdmins extends ManageRecords
{
    use Concerns\HandlesControlErrors;

    protected static string $resource = AdminResource::class;

    protected function getHeaderActions(): array
    {
        return [CreateAction::make()->using(fn (array $data) => app(ControlAdminService::class)->save($data))];
    }
}
