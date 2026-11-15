<?php

namespace App\Web\Http;

use App\Modules\Core\Http\Middleware\SelectCompany;
use App\Support\CompanyRegistry;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Browser requests carry the company in the validated URL (/app/{slug}/api).
 * The slug must exist in the central registry and be committed; a conflicting
 * X-Company header is rejected rather than trusted.
 */
class ResolveBrowserCompany
{
    public function handle(Request $request, Closure $next): Response
    {
        if (! config('erp.web.enabled')) {
            return response()->json(['message' => __('Browser access is not enabled on this server.'), 'code' => 'web_disabled'], 404);
        }
        if (app()->isProduction() && ! $request->isSecure()) {
            return response()->json(['message' => __('Open the company website over HTTPS.'), 'code' => 'https_required'], 403);
        }
        $route = $request->route();
        $slug = strtolower((string) $route?->parameter('companySlug', ''));
        // Controllers receive only their own parameters, exactly as under /api.
        $route?->forgetParameter('companySlug');

        if (! preg_match('/^[a-z0-9_]{2,40}$/', $slug)) {
            return $this->unknown();
        }
        $header = (string) $request->header('X-Company', '');
        if ($header !== '' && strtolower($header) !== $slug) {
            return response()->json(['message' => __('The request names a different company than the website address.'), 'code' => 'company_conflict'], 400);
        }

        if (config('erp.multi_company')) {
            $entry = CompanyRegistry::entry($slug);
            if (! $entry) {
                return $this->unknown();
            }
            if (($entry['status'] ?? 'active') !== 'active') {
                return response()->json(['message' => __('This company is being moved online. Try again when the move is complete.'), 'code' => 'company_migrating'], 503);
            }
            SelectCompany::enter($slug);
        } elseif ($slug !== 'default') {
            return $this->unknown();
        }
        $request->attributes->set('erp.company_slug', $slug);

        return $next($request);
    }

    private function unknown(): Response
    {
        // The same answer for every unknown or invalid company: no tenant directory.
        return response()->json(['message' => __('erp.company_unknown'), 'code' => 'company_unknown'], 404);
    }
}
