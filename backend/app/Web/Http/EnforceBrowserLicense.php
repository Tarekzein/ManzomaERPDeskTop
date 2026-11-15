<?php

namespace App\Web\Http;

use App\Control\Models\LicensedCompany;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Browser path of license enforcement: the URL company must hold an active,
 * unexpired license that permits online use. Browsers never consume desktop
 * device slots and never present device proofs; nothing about the client
 * (headers, user agent) can grant access.
 */
class EnforceBrowserLicense
{
    public function handle(Request $request, Closure $next): Response
    {
        if (! config('licensing.enforce')) {
            return $next($request);
        }
        $slug = (string) $request->attributes->get('erp.company_slug');
        if (! self::eligible($slug)) {
            return response()->json([
                'message' => __('This company is not licensed for online use. Contact your license administrator.'),
                'code' => 'company_not_licensed',
            ], 403);
        }

        return $next($request);
    }

    public static function eligible(string $slug): bool
    {
        if (! config('licensing.control_enabled') || $slug === '') {
            return false;
        }
        $company = LicensedCompany::query()->with('license')->where('mode', 'online')->where('company_key', $slug)->first();
        $license = $company?->license;
        if (! $company || ! $company->registered_at || ! $license || $license->status !== 'active' || $license->expires_at->isPast() || ! in_array($license->mode, ['online', 'hybrid'], true)) {
            return false;
        }

        // Defense in depth: an unfinished conversion never exposes its destination.
        return ! DB::connection('control')->table('company_migrations')->where('destination_slug', $slug)->where('state', '!=', 'committed')->whereNotIn('state', ['cancelled', 'failed'])->exists();
    }
}
