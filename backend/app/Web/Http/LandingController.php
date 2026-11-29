<?php

namespace App\Web\Http;

use App\Control\Models\DesktopRelease;
use App\Control\Services\DesktopReleaseService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cookie;

/** Public landing page: desktop downloads and the browser sign-in entry for online companies. */
class LandingController
{
    public function __construct(private DesktopReleaseService $releases) {}

    public function index(Request $request)
    {
        $locale = $this->locale($request);
        app()->setLocale($locale);
        $response = response()->view('landing', [
            'locale' => $locale,
            'releases' => $this->releases->latest(),
            'webEnabled' => (bool) config('erp.web.enabled'),
            'error' => $request->session()->get('landing.error'),
        ])->header('Cache-Control', 'no-cache, private')
            ->header('X-Frame-Options', 'DENY')
            ->header('X-Content-Type-Options', 'nosniff')
            ->header('Referrer-Policy', 'same-origin');
        if (in_array($request->query('lang'), ['ar', 'en'], true)) {
            $response->withCookie(Cookie::make('mz_lang', $locale, 60 * 24 * 365, '/', null, $request->isSecure(), true, false, 'Lax'));
        }

        return $response;
    }

    /** No-JavaScript fallback for the company code form: accepts a code or a full company link. */
    public function open(Request $request)
    {
        abort_unless(config('erp.web.enabled'), 404);
        $slug = self::companySlug((string) $request->query('company', ''));
        if (! $slug) {
            return redirect('/#signin')->with('landing.error', true);
        }

        return redirect('/app/'.$slug);
    }

    public function download(string $platform)
    {
        abort_unless(in_array($platform, DesktopRelease::PLATFORMS, true), 404);
        $release = $this->releases->latest()[$platform] ?? null;
        abort_unless($release && $release->path && is_file(public_path($release->path)), 404);
        DesktopRelease::query()->whereKey($release->id)->increment('downloads');

        return redirect()->away($release->url(), 302, ['Cache-Control' => 'no-store']);
    }

    /** Latest published installer per platform, for scripts and future update checks. */
    public function latest()
    {
        $data = [];
        foreach ($this->releases->latest() as $platform => $release) {
            $data[$platform] = $release ? [
                'version' => $release->version, 'file_name' => $release->file_name, 'size' => $release->size,
                'sha256' => $release->sha256, 'published_at' => $release->published_at?->toIso8601String(),
                'url' => url('/download/'.$platform), 'notes' => $release->notes,
            ] : null;
        }

        return response()->json(['releases' => $data])->header('Cache-Control', 'no-cache');
    }

    public static function companySlug(string $raw): ?string
    {
        $value = trim($raw);
        if ($value === '') {
            return null;
        }
        if (preg_match('~^https?://~i', $value)) {
            $value = (string) parse_url($value, PHP_URL_PATH);
        }
        if (preg_match('~^/?app/([a-z0-9_]{2,40})(?:/|$)~i', $value, $match)) {
            $value = $match[1];
        }
        $value = strtolower($value);

        return preg_match('/^[a-z0-9_]{2,40}$/', $value) ? $value : null;
    }

    private function locale(Request $request): string
    {
        $selected = $request->query('lang') ?? $request->cookie('mz_lang');
        if (in_array($selected, ['ar', 'en'], true)) {
            return $selected;
        }

        return config('app.locale') === 'en' ? 'en' : 'ar';
    }
}
