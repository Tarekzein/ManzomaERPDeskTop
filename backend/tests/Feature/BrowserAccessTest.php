<?php

namespace Tests\Feature;

use App\Control\Models\ControlAdmin;
use App\Control\Models\License;
use App\Control\Models\LicensedDevice;
use App\Control\Services\LicenseService;
use App\Models\User;
use App\Modules\Core\Services\InstallService;
use App\Modules\Core\Services\SettingsService;
use App\Support\CompanyRegistry;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

/**
 * Production browser access: /app/{slug}/api with company-bound central
 * sessions. Two SQLite company files stand in for server databases so that
 * identical user IDs exist in different companies.
 */
class BrowserAccessTest extends TestCase
{
    private string $dir;

    private string $previousDefault;

    private License $license;

    public function createApplication()
    {
        // The Filament licensing panel registers only when control is enabled at boot.
        putenv('ERP_CONTROL_ENABLED=true');
        $_ENV['ERP_CONTROL_ENABLED'] = $_SERVER['ERP_CONTROL_ENABLED'] = 'true';

        return parent::createApplication();
    }

    protected function setUp(): void
    {
        parent::setUp();
        $this->dir = sys_get_temp_dir().'/manzoma-browser-test-'.bin2hex(random_bytes(6));
        mkdir($this->dir, 0700);
        config([
            'database.connections.control.database' => ':memory:', 'database.connections.control.driver' => 'sqlite',
            'licensing.control_enabled' => true, 'licensing.enforce' => true, 'licensing.issuer' => 'https://erp.test',
            'erp.web.enabled' => true, 'erp.multi_company' => true, 'erp.company_db_prefix' => $this->dir.'/erp_',
            'erp.companies_registry' => $this->dir.'/companies.json',
        ]);
        DB::purge('control');
        Artisan::call('migrate:fresh', ['--database' => 'control', '--path' => 'database/control', '--force' => true]);
        $this->previousDefault = DB::getDefaultConnection();
        foreach (['alpha' => 'alpha-password', 'beta' => 'beta-password'] as $slug => $password) {
            $this->company($slug, $password);
        }
        $this->license = app(LicenseService::class)->save(['customer_name' => 'Browser test', 'mode' => 'hybrid', 'status' => 'active', 'max_companies' => 3, 'max_devices' => 1, 'expires_at' => now()->addYear()->toIso8601String()]);
        foreach (['alpha', 'beta'] as $slug) {
            $this->license->companies()->create(['mode' => 'online', 'company_key' => $slug, 'name' => ucfirst($slug), 'registered_at' => now()]);
        }
        Auth::forgetGuards();
    }

    protected function tearDown(): void
    {
        DB::purge('tenant');
        DB::purge('control');
        DB::setDefaultConnection($this->previousDefault);
        app(SettingsService::class)->flush();
        app(PermissionRegistrar::class)->forgetCachedPermissions();
        foreach (glob($this->dir.'/{,.}*', GLOB_BRACE) ?: [] as $file) {
            if (is_file($file)) {
                unlink($file);
            }
        }
        foreach (glob($this->dir.'/assets/*') ?: [] as $file) {
            unlink($file);
        }
        @rmdir($this->dir.'/assets');
        rmdir($this->dir);
        putenv('ERP_CONTROL_ENABLED');
        unset($_ENV['ERP_CONTROL_ENABLED'], $_SERVER['ERP_CONTROL_ENABLED']);
        parent::tearDown();
    }

    private function company(string $slug, string $password): void
    {
        $file = $this->dir.'/erp_'.$slug;
        touch($file);
        config(['database.connections.tenant' => array_replace(config('database.connections.sqlite'), ['database' => $file, 'url' => null]), 'database.default' => 'tenant']);
        DB::purge('tenant');
        app(SettingsService::class)->flush();
        app(PermissionRegistrar::class)->forgetCachedPermissions();
        Artisan::call('migrate', ['--database' => 'tenant', '--force' => true]);
        $owner = app(InstallService::class)->install(['company_name' => 'Company '.$slug, 'admin_username' => 'owner', 'admin_password' => $password, 'vat_rate' => 14]);
        $this->assertSame(1, $owner->id, 'Both companies need identical user IDs for this test.');
        Auth::setUser($owner);
        $technician = User::query()->create(['name' => 'Tech '.$slug, 'username' => 'tech', 'password' => 'tech-password', 'branch_id' => $owner->branch_id]);
        $technician->assignRole('technician');
        CompanyRegistry::put(['slug' => $slug, 'name' => 'Company '.$slug]);
    }

    private function login(string $slug, string $username = 'owner', ?string $password = null): array
    {
        $response = $this->postJson("/app/$slug/api/browser/login", ['username' => $username, 'password' => $password ?? $slug.'-password'], ['X-Requested-With' => 'XMLHttpRequest'])->assertOk();
        $cookie = $response->getCookie('mzs_'.$slug, false);
        $this->assertNotNull($cookie);

        return ['cookie' => $cookie->getValue(), 'csrf' => $response->json('csrf'), 'response' => $response];
    }

    private function as(string $slug, array $session, ?string $cookieSlug = null): static
    {
        Auth::forgetGuards();

        return $this->withCredentials()->withUnencryptedCookie('mzs_'.($cookieSlug ?? $slug), $session['cookie']);
    }

    private function api(string $method, string $slug, string $path, array $session, array $body = [], array $headers = []): TestResponse
    {
        $headers += ['X-CSRF-Token' => $session['csrf']];

        return $this->as($slug, $session)->json($method, "/app/$slug/api/$path", $body, $headers);
    }

    public function test_browser_access_is_disabled_until_the_release_flag_is_enabled(): void
    {
        config(['erp.web.enabled' => false]);
        $this->getJson('/app/alpha/api/browser/bootstrap')->assertNotFound()->assertJsonPath('code', 'web_disabled');
        $this->get('/app/alpha')->assertNotFound();
    }

    public function test_bootstrap_shows_minimal_branding_and_no_tenant_directory(): void
    {
        $this->getJson('/app/alpha/api/browser/bootstrap')->assertOk()->assertJsonPath('company.slug', 'alpha')->assertJsonPath('company.name', 'Company alpha')->assertJsonMissingPath('companies');
        $unknown = $this->getJson('/app/gamma/api/browser/bootstrap')->assertNotFound()->json();
        $invalid = $this->getJson('/app/Bad-Slug!/api/browser/bootstrap')->assertNotFound();
        $this->assertSame('company_unknown', $unknown['code']);
        $this->getJson('/app/alpha/api/browser/bootstrap', ['X-Company' => 'beta'])->assertStatus(400)->assertJsonPath('code', 'company_conflict');
    }

    public function test_login_issues_a_company_scoped_http_only_cookie_without_a_bearer_token(): void
    {
        $session = $this->login('alpha');
        $cookie = $session['response']->getCookie('mzs_alpha', false);
        $this->assertSame('/app/alpha', $cookie->getPath());
        $this->assertTrue($cookie->isHttpOnly());
        $this->assertSame('strict', strtolower((string) $cookie->getSameSite()));
        $session['response']->assertJsonMissingPath('token')->assertJsonPath('user.username', 'owner');
        $this->assertSame(1, DB::connection('control')->table('company_user_sessions')->where('company_key', 'alpha')->count());
        $this->assertNotSame($session['cookie'], DB::connection('control')->table('company_user_sessions')->value('id'), 'Only the hash of the cookie is stored.');
        $this->api('GET', 'alpha', 'auth/me', $session)->assertOk()->assertJsonPath('user.username', 'owner');
        $this->as('alpha', $session)->getJson('/app/alpha/api/browser/session')->assertOk()->assertJsonPath('authenticated', true)->assertJsonPath('csrf', $session['csrf']);
    }

    public function test_cross_site_login_and_wrong_credentials_are_rejected(): void
    {
        $this->postJson('/app/alpha/api/browser/login', ['username' => 'owner', 'password' => 'alpha-password'])->assertForbidden()->assertJsonPath('code', 'cross_site');
        $this->postJson('/app/alpha/api/browser/login', ['username' => 'owner', 'password' => 'alpha-password'], ['X-Requested-With' => 'XMLHttpRequest', 'Origin' => 'https://evil.example'])->assertForbidden();
        $this->postJson('/app/alpha/api/browser/login', ['username' => 'owner', 'password' => 'beta-password'], ['X-Requested-With' => 'XMLHttpRequest'])->assertStatus(422)->assertJsonPath('code', 'invalid_credentials');
    }

    public function test_identical_user_ids_in_two_companies_never_share_a_session(): void
    {
        $alpha = $this->login('alpha');
        $beta = $this->login('beta');
        $this->assertSame('Company alpha', $this->api('GET', 'alpha', 'lookups', $alpha)->assertOk()->json('settings')['company.name']);
        $this->assertSame('Company beta', $this->api('GET', 'beta', 'lookups', $beta)->assertOk()->json('settings')['company.name']);
        // The alpha secret presented under the beta cookie name is rejected, not reused.
        $this->as('beta', $alpha)->getJson('/app/beta/api/auth/me')->assertUnauthorized();
        // A cookie for one company is not sent to (or honored by) another company's path.
        $this->as('beta', $alpha, 'alpha')->getJson('/app/beta/api/auth/me')->assertUnauthorized();
        $this->postJson('/app/beta/api/browser/login', ['username' => 'owner', 'password' => 'alpha-password'], ['X-Requested-With' => 'XMLHttpRequest'])->assertStatus(422);
    }

    public function test_state_changing_requests_need_the_session_csrf_token_and_same_origin(): void
    {
        $session = $this->login('alpha');
        $this->as('alpha', $session)->putJson('/app/alpha/api/auth/profile', ['name' => 'Changed'])->assertStatus(419)->assertJsonPath('code', 'csrf_mismatch');
        $this->api('PUT', 'alpha', 'auth/profile', $session, ['name' => 'Changed'], ['X-CSRF-Token' => str_repeat('0', 64)])->assertStatus(419);
        $this->api('PUT', 'alpha', 'auth/profile', $session, ['name' => 'Changed'], ['Origin' => 'https://evil.example'])->assertForbidden()->assertJsonPath('code', 'cross_site');
        $this->api('PUT', 'alpha', 'auth/profile', $session, ['name' => 'Changed'])->assertOk()->assertJsonPath('user.name', 'Changed');
    }

    public function test_logout_password_change_disabling_and_expiry_end_sessions(): void
    {
        $first = $this->login('alpha');
        $second = $this->login('alpha');
        $this->api('PUT', 'alpha', 'auth/password', $first, ['current_password' => 'alpha-password', 'password' => 'next-password', 'password_confirmation' => 'next-password'])->assertOk();
        $this->api('GET', 'alpha', 'auth/me', $first)->assertOk();
        $this->api('GET', 'alpha', 'auth/me', $second)->assertUnauthorized();

        $this->api('POST', 'alpha', 'browser/logout', $first)->assertOk();
        $this->api('GET', 'alpha', 'auth/me', $first)->assertUnauthorized();

        $tech = $this->login('alpha', 'tech', 'tech-password');
        $owner = $this->login('alpha', 'owner', 'next-password');
        $techId = $this->api('GET', 'alpha', 'auth/me', $tech)->json('user.id');
        $this->api('PUT', 'alpha', "users/$techId", $owner, ['name' => 'Tech alpha', 'username' => 'tech', 'is_active' => false, 'roles' => ['technician']])->assertOk();
        $this->assertSame(0, DB::connection('control')->table('company_user_sessions')->where('user_id', $techId)->count());
        $this->api('GET', 'alpha', 'auth/me', $tech)->assertUnauthorized();

        DB::connection('control')->table('company_user_sessions')->update(['last_seen_at' => now()->subMinutes((int) config('erp.web.idle_minutes') + 1)]);
        $this->api('GET', 'alpha', 'auth/me', $owner)->assertUnauthorized();
    }

    public function test_roles_restrict_the_browser_exactly_like_the_desktop(): void
    {
        $tech = $this->login('alpha', 'tech', 'tech-password');
        $this->api('GET', 'alpha', 'backups', $tech)->assertForbidden();
        $this->api('GET', 'alpha', 'audit-logs', $tech)->assertForbidden();
        $this->api('PUT', 'alpha', 'settings', $tech, ['company.name' => 'Hijacked'])->assertForbidden();
        $this->api('GET', 'alpha', 'auth/me', $tech)->assertOk()->assertJsonPath('user.is_admin', false);
        $owner = $this->login('alpha');
        $this->api('GET', 'alpha', 'backups', $owner)->assertOk();
    }

    public function test_browser_access_follows_the_company_license_without_consuming_devices(): void
    {
        $session = $this->login('alpha');
        $this->assertSame(0, LicensedDevice::count(), 'Browser sign-in never activates or consumes a device.');
        foreach ([['status' => 'suspended'], ['status' => 'revoked'], ['expires_at' => now()->subDay()]] as $change) {
            DB::connection('control')->table('licenses')->update($change + ['status' => 'active', 'expires_at' => now()->addYear()]);
            $this->api('GET', 'alpha', 'auth/me', $session)->assertForbidden()->assertJsonPath('code', 'company_not_licensed');
            $this->getJson('/app/alpha/api/browser/bootstrap')->assertForbidden();
        }
        DB::connection('control')->table('licenses')->update(['status' => 'active', 'expires_at' => now()->addYear(), 'mode' => 'offline']);
        $this->api('GET', 'alpha', 'auth/me', $session)->assertForbidden();
        DB::connection('control')->table('licenses')->update(['mode' => 'online']);
        $this->api('GET', 'alpha', 'auth/me', $session)->assertOk();
        DB::connection('control')->table('licensed_companies')->where('company_key', 'alpha')->delete();
        $this->api('GET', 'alpha', 'auth/me', $session)->assertForbidden();
    }

    public function test_desktop_api_still_requires_device_proof_and_ignores_browser_sessions(): void
    {
        $session = $this->login('alpha');
        Auth::forgetGuards();
        $this->withCredentials()->withUnencryptedCookie('mzs_alpha', $session['cookie'])
            ->getJson('/api/auth/me', ['X-Company' => 'alpha', 'User-Agent' => 'Mozilla/5.0 (Macintosh) Safari/605.1.15', 'X-CSRF-Token' => $session['csrf']])
            ->assertForbidden();
    }

    public function test_company_and_licensing_administrator_sessions_are_isolated(): void
    {
        $operator = ControlAdmin::create(['name' => 'Operator', 'email' => 'operator@example.test', 'password' => 'operator-password']);
        $this->actingAs($operator, 'control')->getJson('/app/alpha/api/auth/me')->assertUnauthorized();
        Auth::forgetGuards();
        $session = $this->login('alpha');
        Auth::forgetGuards();
        $this->withUnencryptedCookie('mzs_alpha', $session['cookie'])->get('/control')->assertRedirect();
    }

    public function test_unfinished_conversion_destinations_are_not_accessible(): void
    {
        CompanyRegistry::put(['slug' => 'alpha', 'name' => 'Company alpha', 'status' => 'migrating', 'migration' => 'f3ae472c-1063-4f7a-98e8-806006f56666']);
        $this->getJson('/app/alpha/api/browser/bootstrap')->assertStatus(503)->assertJsonPath('code', 'company_migrating');
    }

    public function test_spa_fallback_never_captures_api_requests(): void
    {
        mkdir($this->dir.'/assets');
        file_put_contents($this->dir.'/assets/index.html', '<!doctype html><title>Manzoma</title>');
        config(['erp.web.assets_path' => $this->dir.'/assets']);
        $page = $this->get('/app/alpha/sales/invoices')->assertOk();
        $this->assertStringContainsString('Manzoma', $page->getContent());
        $this->assertStringContainsString("frame-ancestors 'none'", $page->headers->get('Content-Security-Policy'));
        $this->get('/app')->assertOk();
        $this->getJson('/app/alpha/api/not-a-route')->assertNotFound()->assertHeader('Content-Type', 'application/json');
    }
}
