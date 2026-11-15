<?php

namespace App\Web\Http;

use App\Models\User;
use App\Modules\Core\Services\AuditService;
use App\Modules\Core\Services\InstallService;
use App\Modules\Core\Services\SettingsService;
use App\Web\BrowserSessions;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;

/** Bootstrap, login, session status and logout for browser company users. */
class BrowserAuthController
{
    public function __construct(private readonly BrowserSessions $sessions) {}

    /** Minimal branding for the login page; never a tenant directory or business records. */
    public function bootstrap(Request $request, SettingsService $settings, InstallService $installer)
    {
        $slug = (string) $request->attributes->get('erp.company_slug');
        if (! $installer->isInstalled()) {
            return response()->json(['message' => __('erp.company_unknown'), 'code' => 'company_unknown'], 404);
        }

        return response()->json([
            'company' => [
                'slug' => $slug,
                'name' => $settings->get('company.name'),
                'name_en' => $settings->get('company.name_en'),
                'logo' => $settings->get('company.logo'),
                'currency' => $settings->currency(),
            ],
            'version' => config('erp.version'),
            'session' => ['idle_minutes' => (int) config('erp.web.idle_minutes')],
        ]);
    }

    public function login(Request $request, AuditService $audit)
    {
        if (! AuthenticateBrowserSession::sameOrigin($request) || $request->header('X-Requested-With') !== 'XMLHttpRequest') {
            return response()->json(['message' => __('Cross-site requests are not allowed.'), 'code' => 'cross_site'], 403);
        }
        $data = $request->validate([
            'username' => ['required', 'string', 'max:120'],
            'password' => ['required', 'string', 'max:200'],
        ]);
        $slug = (string) $request->attributes->get('erp.company_slug');
        $key = 'web-login:'.$slug.'|'.strtolower($data['username']).'|'.$request->ip();
        if (RateLimiter::tooManyAttempts($key, 8)) {
            return response()->json(['message' => __('erp.too_many_attempts', ['seconds' => RateLimiter::availableIn($key)]), 'code' => 'throttled'], 429);
        }
        $user = User::query()->where('username', $data['username'])->orWhere('email', $data['username'])->first();
        if (! $user || ! Hash::check($data['password'], $user->password)) {
            RateLimiter::hit($key, 300);

            return response()->json(['message' => __('erp.invalid_credentials'), 'code' => 'invalid_credentials'], 422);
        }
        if (! $user->is_active) {
            return response()->json(['message' => __('erp.user_inactive'), 'code' => 'user_inactive'], 403);
        }
        RateLimiter::clear($key);
        $session = $this->sessions->create($slug, $user, $request);
        $user->forceFill(['last_login_at' => now()])->saveQuietly();
        Auth::setUser($user);
        $audit->record('login', $user, 'browser');

        return response()->json(['user' => $user->profile(), 'csrf' => $session['csrf'], 'expires_at' => $session['expires_at']->toIso8601String()])
            ->withCookie($this->sessions->cookie($request, $slug, $session['secret'], $session['expires_at']))
            ->header('Cache-Control', 'no-store');
    }

    /** Current session for this tab's company. Unauthenticated is an ordinary answer. */
    public function session(Request $request)
    {
        $session = $this->sessions->resolve($request);
        if (! $session) {
            return response()->json(['authenticated' => false])->header('Cache-Control', 'no-store');
        }

        return response()->json(['authenticated' => true, 'user' => $session->user->profile(), 'csrf' => $session->csrf_token, 'expires_at' => (string) $session->expires_at])
            ->header('Cache-Control', 'no-store');
    }

    public function logout(Request $request, AuditService $audit)
    {
        $slug = (string) $request->attributes->get('erp.company_slug');
        $session = $this->sessions->resolve($request);
        if ($session) {
            if ($failure = AuthenticateBrowserSession::verifyWrite($request, $session->csrf_token)) {
                return $failure;
            }
            $this->sessions->revoke($session->id);
            Auth::setUser($session->user);
            $audit->record('logout', $session->user, 'browser');
        }

        return response()->json(['ok' => true])->withCookie($this->sessions->cookie($request, $slug, null));
    }
}
