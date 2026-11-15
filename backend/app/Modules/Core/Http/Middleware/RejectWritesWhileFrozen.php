<?php

namespace App\Modules\Core\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * While a local company is being moved online the desktop restarts its
 * backend with ERP_COMPANY_FROZEN=1 (from a marker stored outside the company
 * database, so it survives restarts). Reads keep working; every ordinary
 * write — from this computer or from LAN staff — is refused so the uploaded
 * snapshot stays the latest data.
 */
class RejectWritesWhileFrozen
{
    /** Signing in and unlocking stay possible so the administrator can follow the move. */
    private const ALLOWED = ['api/auth/login', 'api/auth/logout', 'api/auth/verify-password'];

    public function handle(Request $request, Closure $next): Response
    {
        if (! config('erp.frozen') || in_array($request->method(), ['GET', 'HEAD', 'OPTIONS'], true) || in_array(trim($request->path(), '/'), self::ALLOWED, true) || $request->is('api/backups')) {
            return $next($request);
        }

        return response()->json([
            'message' => __('This company is being moved online. Changes are paused until the move finishes or is cancelled on the main computer.'),
            'code' => 'company_frozen',
        ], 423);
    }
}
