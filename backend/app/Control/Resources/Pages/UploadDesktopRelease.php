<?php

namespace App\Control\Resources\Pages;

use App\Control\Models\DesktopRelease;
use App\Control\Resources\DesktopReleaseResource;
use Filament\Resources\Pages\Page;

/** Chunked, resumable installer upload (large DMG/EXE files pass request-size limits of proxies). */
class UploadDesktopRelease extends Page
{
    protected static string $resource = DesktopReleaseResource::class;

    protected string $view = 'control.desktop-release-upload';

    public function getTitle(): string
    {
        return __('control.release_upload');
    }

    protected function getViewData(): array
    {
        return [
            'platforms' => collect(DesktopRelease::PLATFORMS)->mapWithKeys(fn ($p) => [$p => [
                'label' => DesktopReleaseResource::platformLabel($p),
                'extensions' => config("erp.releases.platforms.$p.extensions", []),
            ]])->all(),
            'endpoint' => url('/control-api/desktop-releases'),
            'listUrl' => DesktopReleaseResource::getUrl('index'),
            'maxBytes' => (int) config('erp.releases.max_bytes'),
            'messages' => ['chooseFile' => __('control.release_choose_file'), 'needFile' => __('control.release_need_file'),
                'needPlatform' => __('control.release_need_platform'), 'needVersion' => __('control.release_need_version'),
                'badType' => __('control.release_bad_type'), 'tooLarge' => __('control.release_too_large'),
                'preparing' => __('control.release_preparing'), 'resuming' => __('control.release_resuming'),
                'uploading' => __('control.release_uploading'), 'verifying' => __('control.release_verifying'),
                'retrying' => __('control.release_retrying'), 'paused' => __('control.release_paused'),
                'expired' => __('control.release_session_expired'), 'done' => __('control.release_done'),
                'doneHidden' => __('control.release_done_hidden'), 'cancelled' => __('control.release_cancelled'),
                'leave' => __('control.release_leave'), 'resume' => __('control.release_resume'), 'start' => __('control.release_start'),
            ],
        ];
    }
}
