<?php

namespace App\Control\Support;

use App\Control\Services\LicenseService;
use Filament\Actions\Action;
use Filament\Tables\Filters\SelectFilter;
use Illuminate\Database\Eloquent\Model;

class ControlTable
{
    public static function licenseFilter(): SelectFilter
    {
        return SelectFilter::make('license_id')->label(__('control.license_customer'))
            ->relationship('license', 'customer_name')->searchable()->preload();
    }

    public static function detailsAction(callable $rows): Action
    {
        return Action::make('details')->label(__('control.view_details'))->icon('heroicon-o-eye')
            ->modalHeading(__('control.details'))->stickyModalHeader()->stickyModalFooter()->modalContent(fn (Model $record) => view('control.detail-rows', ['rows' => $rows($record)]))
            ->modalSubmitAction(false)->modalCancelActionLabel(__('control.close'));
    }

    /** Export every matching row using an explicit allowlist; never export activation secrets. */
    public static function exportAction(string $scope, array $columns): Action
    {
        return Action::make('export')->label(__('control.export'))->icon('heroicon-o-arrow-down-tray')
            ->action(function ($livewire) use ($scope, $columns) {
                $query = clone $livewire->getFilteredSortedTableQuery();
                app(LicenseService::class)->audit(null, 'report.exported', ['report' => __('control.'.$scope)]);

                return response()->streamDownload(function () use ($query, $columns) {
                    $stream = fopen('php://output', 'w');
                    fwrite($stream, "\xEF\xBB\xBF");
                    fputcsv($stream, array_map(fn ($key) => __('control.'.$key), array_keys($columns)), escape: '');
                    foreach ($query->lazy(500) as $record) {
                        fputcsv($stream, array_map(fn ($value) => static::csvValue($value($record)), array_values($columns)), escape: '');
                    }
                    fclose($stream);
                }, $scope.'-'.now()->format('Y-m-d-His').'.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
            });
    }

    public static function csvValue(mixed $value): string
    {
        $value = (string) ($value ?? '');

        return preg_match('/^[\s]*[=+@-]/u', $value) || preg_match('/^[\t\r\n]/', $value) ? "'".$value : $value;
    }
}
