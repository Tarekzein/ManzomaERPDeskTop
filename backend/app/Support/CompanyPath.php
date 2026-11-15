<?php

namespace App\Support;

use Illuminate\Http\Request;

/**
 * Company APIs are reachable under two prefixes that share controllers:
 *   /api/...                       desktop (token + signed device proof)
 *   /app/{companySlug}/api/...     browser (company-bound session)
 */
class CompanyPath
{
    public const BROWSER_PATTERN = '~^app/([a-z0-9_]{2,40})/api(?:/(.*))?$~';

    public static function isApi(Request $request): bool
    {
        return $request->is('api/*') || self::isBrowserApi($request);
    }

    public static function isBrowserApi(Request $request): bool
    {
        return (bool) preg_match(self::BROWSER_PATTERN, trim($request->path(), '/'));
    }

    /** The path relative to the company API root, always starting with "api/". */
    public static function api(Request $request): string
    {
        $path = trim($request->path(), '/');
        if (preg_match(self::BROWSER_PATTERN, $path, $match)) {
            return rtrim('api/'.($match[2] ?? ''), '/');
        }

        return $path;
    }
}
