<?php

namespace App\Web\Http;

use App\Web\BrowserSessions;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

/**
 * Authenticates browser requests with the company-bound central session and
 * the dedicated "company" guard. State-changing requests also need the
 * session's CSRF token and a same-origin Origin header when one is sent.
 */
class AuthenticateBrowserSession
{
    public const SAFE = ['GET', 'HEAD', 'OPTIONS'];

    public function __construct(private readonly BrowserSessions $sessions) {}

    public function handle(Request $request, Closure $next): Response
    {
        $session = $this->sessions->resolve($request);
        if (! $session) {
            return response()->json(['message' => __('erp.unauthenticated'), 'code' => 'unauthenticated'], 401)
                ->withCookie($this->sessions->cookie($request, (string) $request->attributes->get('erp.company_slug'), null));
        }
        if ($failure = self::verifyWrite($request, $session->csrf_token)) {
            return $failure;
        }
        // A fresh guard per request; never reuse a user resolved for another company.
        Auth::forgetGuards();
        Auth::shouldUse('company');

        return $next($request);
    }

    public static function verifyWrite(Request $request, ?string $csrf): ?Response
    {
        if (in_array($request->method(), self::SAFE, true)) {
            return null;
        }
        if (! self::sameOrigin($request)) {
            return response()->json(['message' => __('Cross-site requests are not allowed.'), 'code' => 'cross_site'], 403);
        }
        if ($csrf !== null && ! hash_equals($csrf, (string) $request->header('X-CSRF-Token', ''))) {
            return response()->json(['message' => __('Your session security token expired. Reload the page and try again.'), 'code' => 'csrf_mismatch'], 419);
        }

        return null;
    }

    public static function sameOrigin(Request $request): bool
    {
        $origin = (string) $request->headers->get('Origin', '');
        if ($origin === '') {
            // Browsers send Origin on cross-site writes; without it fall back to Referer when present.
            $referer = (string) $request->headers->get('Referer', '');
            if ($referer === '') {
                return true;
            }
            $origin = $referer;
        }
        $parts = parse_url($origin);
        if (! $parts || ! isset($parts['host'])) {
            return false;
        }
        $port = $parts['port'] ?? (($parts['scheme'] ?? '') === 'https' ? 443 : 80);

        return strtolower($parts['scheme'] ?? '') === $request->getScheme() && strtolower($parts['host']) === strtolower($request->getHost()) && (int) $port === (int) $request->getPort();
    }
}
