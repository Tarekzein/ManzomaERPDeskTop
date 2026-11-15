<?php

namespace App\Web\Http;

use Illuminate\Http\Request;

/** Serves the compiled browser application for /app and /app/{companySlug}/... */
class WebAppController
{
    public function __invoke(Request $request)
    {
        abort_unless(config('erp.web.enabled'), 404);
        if (app()->isProduction() && ! $request->isSecure()) {
            return redirect()->secure($request->getRequestUri(), 301);
        }
        $index = rtrim((string) config('erp.web.assets_path'), '/').'/index.html';
        if (! is_file($index)) {
            return response(__('The browser application has not been built on this server. Run the web build and deploy its assets.'), 503)->header('Content-Type', 'text/plain; charset=utf-8');
        }

        return response((string) file_get_contents($index), 200, [
            'Content-Type' => 'text/html; charset=utf-8',
            'Cache-Control' => 'no-store',
            'X-Frame-Options' => 'DENY',
            'X-Content-Type-Options' => 'nosniff',
            'Referrer-Policy' => 'same-origin',
            'Content-Security-Policy' => "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-src 'self' blob: data:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
        ]);
    }
}
