<?php

namespace App\Web;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Cookie;

/**
 * Company-user browser sessions, stored centrally on the control connection.
 *
 * The cookie carries a random secret; only its SHA-256 is stored. Each row is
 * bound to one company slug and one user, and to a fingerprint of the user's
 * password hash so that password changes end every other session. Licensing
 * administrator sessions (Filament, guard "control") are entirely separate.
 */
class BrowserSessions
{
    public const ATTRIBUTE = 'erp.browser_session';

    private function table()
    {
        return DB::connection('control')->table('company_user_sessions');
    }

    public static function cookieName(string $slug): string
    {
        return 'mzs_'.$slug;
    }

    public static function cookiePath(string $slug): string
    {
        return '/app/'.$slug;
    }

    public static function credentialHash(User $user): string
    {
        return hash_hmac('sha256', (string) $user->getAuthPassword(), (string) config('app.key'));
    }

    /** @return array{secret: string, csrf: string, expires_at: \Illuminate\Support\Carbon} */
    public function create(string $slug, User $user, Request $request): array
    {
        $secret = bin2hex(random_bytes(32));
        $csrf = bin2hex(random_bytes(32));
        $expires = now()->addMinutes(max(5, (int) config('erp.web.session_minutes')));
        $this->table()->insert([
            'id' => hash('sha256', $secret), 'company_key' => $slug, 'user_id' => $user->getKey(),
            'credential_hash' => self::credentialHash($user), 'csrf_token' => $csrf,
            'ip' => substr((string) $request->ip(), 0, 45), 'user_agent' => substr((string) $request->userAgent(), 0, 255),
            'last_seen_at' => now(), 'expires_at' => $expires, 'created_at' => now(), 'updated_at' => now(),
        ]);
        // Opportunistic cleanup keeps the table small without a dedicated job.
        if (random_int(1, 50) === 1) {
            $this->table()->where('expires_at', '<', now())->delete();
        }

        return ['secret' => $secret, 'csrf' => $csrf, 'expires_at' => $expires];
    }

    /**
     * Resolve the current request's session for the selected company. Returns
     * null for missing, expired, idle, cross-company or invalidated sessions.
     */
    public function resolve(Request $request): ?object
    {
        if ($request->attributes->has(self::ATTRIBUTE)) {
            return $request->attributes->get(self::ATTRIBUTE) ?: null;
        }
        $slug = (string) $request->attributes->get('erp.company_slug', '');
        $secret = (string) $request->cookies->get(self::cookieName($slug), '');
        $session = null;
        if ($slug !== '' && preg_match('/^[a-f0-9]{64}$/', $secret)) {
            $row = $this->table()->where('id', hash('sha256', $secret))->first();
            $idle = max(5, (int) config('erp.web.idle_minutes'));
            if ($row && ! hash_equals($row->company_key, $slug)) {
                // A session presented to another company is never reused there.
                $row = null;
            } elseif ($row && (now()->greaterThan($row->expires_at) || ($row->last_seen_at && now()->subMinutes($idle)->greaterThan($row->last_seen_at)))) {
                $this->table()->where('id', $row->id)->delete();
                $row = null;
            }
            if ($row) {
                $user = User::query()->find($row->user_id);
                if (! $user || ! $user->is_active || ! hash_equals($row->credential_hash, self::credentialHash($user))) {
                    $this->table()->where('id', $row->id)->delete();
                } else {
                    if (! $row->last_seen_at || now()->subMinute()->greaterThan($row->last_seen_at)) {
                        $this->table()->where('id', $row->id)->update(['last_seen_at' => now(), 'updated_at' => now()]);
                    }
                    $row->user = $user;
                    $session = $row;
                }
            }
        }
        $request->attributes->set(self::ATTRIBUTE, $session ?: false);

        return $session;
    }

    public function revoke(string $id): void
    {
        $this->table()->where('id', $id)->delete();
    }

    /** End every session of a company user, optionally keeping the current one. */
    public function revokeUser(string $slug, int $userId, ?string $except = null): int
    {
        if (! self::available()) {
            return 0;
        }

        return $this->table()->where('company_key', $slug)->where('user_id', $userId)
            ->when($except, fn ($query) => $query->where('id', '!=', $except))->delete();
    }

    public function rebind(string $id, User $user): void
    {
        $this->table()->where('id', $id)->update(['credential_hash' => self::credentialHash($user), 'updated_at' => now()]);
    }

    public function revokeCompany(string $slug): int
    {
        return self::available() ? $this->table()->where('company_key', $slug)->delete() : 0;
    }

    public static function available(): bool
    {
        try {
            return DB::connection('control')->getSchemaBuilder()->hasTable('company_user_sessions');
        } catch (\Throwable) {
            return false;
        }
    }

    public function cookie(Request $request, string $slug, ?string $secret, ?\DateTimeInterface $expires = null): Cookie
    {
        $secure = config('session.secure') ?? ($request->isSecure() || app()->isProduction());

        return Cookie::create(self::cookieName($slug), $secret ?? '', $secret ? $expires : 1, self::cookiePath($slug), null, (bool) $secure, true, false, Cookie::SAMESITE_STRICT);
    }

    /**
     * Company slug of the current request, from either prefix: the validated URL
     * (browser) or the registry-checked X-Company header (desktop server mode).
     */
    public static function companyOf(Request $request): ?string
    {
        $slug = $request->attributes->get('erp.company_slug');
        if ($slug) {
            return (string) $slug;
        }
        if (! config('licensing.control_enabled')) {
            return null;
        }

        return config('erp.multi_company') ? (strtolower((string) $request->header('X-Company')) ?: null) : 'default';
    }

    /** Company slug of the request currently authenticated through a browser session, if any. */
    public static function current(Request $request): ?object
    {
        $session = $request->attributes->get(self::ATTRIBUTE);

        return $session ?: null;
    }
}
