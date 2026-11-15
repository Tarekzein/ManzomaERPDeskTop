<?php

use App\Control\Http\CompanyMigrationController;
use App\Control\Http\LicenseController;
use App\Modules\Core\Http\Controllers\AuthController;
use App\Modules\Core\Http\Controllers\SystemController;
use Illuminate\Support\Facades\Route;

Route::post('licensing/activate', [LicenseController::class, 'activate'])->middleware('throttle:10,1');
Route::post('licensing/refresh', [LicenseController::class, 'refresh'])->middleware('throttle:60,1');
Route::post('licensing/offline-companies/reserve', [LicenseController::class, 'reserveOffline'])->middleware('throttle:30,1');
Route::post('licensing/offline-companies/confirm', [LicenseController::class, 'confirmOffline'])->middleware('throttle:60,1');
Route::post('licensing/companies', [LicenseController::class, 'registerCompany'])->middleware('throttle:10,1');
Route::post('licensing/company-assignment', [LicenseController::class, 'assignCompany'])->middleware('throttle:30,1');

// Offline-to-online conversion (signed main-device requests; operation UUID is the idempotency key).
Route::prefix('licensing/company-migrations')->group(function () {
    Route::post('/', [CompanyMigrationController::class, 'store'])->middleware('throttle:20,1');
    Route::get('{operation}', [CompanyMigrationController::class, 'show'])->whereUuid('operation')->middleware('throttle:120,1');
    Route::post('{operation}/freeze', [CompanyMigrationController::class, 'freeze'])->whereUuid('operation');
    Route::post('{operation}/archive', [CompanyMigrationController::class, 'archive'])->whereUuid('operation');
    Route::put('{operation}/chunks/{index}', [CompanyMigrationController::class, 'chunk'])->whereUuid('operation')->whereNumber('index')->middleware('throttle:600,1');
    Route::post('{operation}/import', [CompanyMigrationController::class, 'import'])->whereUuid('operation');
    Route::post('{operation}/commit', [CompanyMigrationController::class, 'commit'])->whereUuid('operation');
    Route::post('{operation}/cancel', [CompanyMigrationController::class, 'cancel'])->whereUuid('operation');
});

// ── Public ─────────────────────────────────────────────────────────────
Route::get('system/ping', [SystemController::class, 'ping']);
Route::get('system/info', [SystemController::class, 'info']);
Route::get('system/companies', [SystemController::class, 'companies']);
Route::post('auth/login', [AuthController::class, 'login']);

Route::middleware('auth:sanctum')->group(base_path('routes/company.php'));
