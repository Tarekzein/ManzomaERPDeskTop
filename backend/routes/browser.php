<?php

/*
| Browser company API: /app/{companySlug}/api/...
|
| The group middleware resolves the company from the URL and the central
| registry and checks its online license before anything else runs.
*/

use App\Modules\Core\Http\Middleware\DynamicRecords;
use App\Web\Http\AuthenticateBrowserSession;
use App\Web\Http\BrowserAuthController;
use Illuminate\Routing\Middleware\SubstituteBindings;
use Illuminate\Support\Facades\Route;

Route::get('browser/bootstrap', [BrowserAuthController::class, 'bootstrap']);
Route::post('browser/login', [BrowserAuthController::class, 'login'])->middleware('throttle:browser-login');
Route::get('browser/session', [BrowserAuthController::class, 'session']);
Route::post('browser/logout', [BrowserAuthController::class, 'logout']);

Route::middleware([AuthenticateBrowserSession::class, SubstituteBindings::class, DynamicRecords::class])
    ->group(base_path('routes/company.php'));
