<?php

namespace App\Control\Resources\Pages;

use App\Control\Resources\ConversionResource;
use Filament\Resources\Pages\ListRecords;

class ListConversions extends ListRecords
{
    use Concerns\HandlesControlErrors;

    protected static string $resource = ConversionResource::class;
}
