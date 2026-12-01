<?php

use App\Control\Http\ControlSetupController;
use App\Control\Http\DesktopReleaseUploadController;
use App\Web\Http\LandingController;
use Illuminate\Support\Facades\Route;
use Livewire\Mechanisms\HandleRequests\EndpointResolver;

// Public landing page: desktop downloads and browser sign-in for online companies.
Route::get('/', [LandingController::class, 'index'])->name('landing');
Route::get('/open', [LandingController::class, 'open'])->middleware('throttle:60,1')->name('landing.open');
Route::get('/download/{platform}', [LandingController::class, 'download'])->middleware('throttle:60,1')->name('landing.download');
Route::get('/downloads/latest.json', [LandingController::class, 'latest'])->middleware('throttle:120,1')->name('landing.latest');

Route::get('/control/setup', [ControlSetupController::class, 'show'])->name('control.setup');
Route::post('/control/setup', [ControlSetupController::class, 'store'])->middleware('throttle:5,1')->name('control.setup.store');

// Livewire's endpoint only accepts POST. A tab opened or restored on it returns to the dashboard instead of a 405 page.
if (config('licensing.control_enabled')) {
    Route::get(EndpointResolver::updatePath(), fn () => redirect('/control', 302, ['Cache-Control' => 'no-store']))->name('control.livewire-recovery');
}

// Resumable installer uploads for /control → Desktop downloads (licensing operators only).
Route::prefix('control-api/desktop-releases')->middleware(['auth:control', 'throttle:1200,1'])->group(function () {
    Route::post('/', [DesktopReleaseUploadController::class, 'start']);
    Route::get('{release}', [DesktopReleaseUploadController::class, 'status']);
    Route::post('{release}/chunk', [DesktopReleaseUploadController::class, 'chunk']);
    Route::post('{release}/complete', [DesktopReleaseUploadController::class, 'complete']);
    Route::delete('{release}', [DesktopReleaseUploadController::class, 'cancel']);
});
