<?php

namespace Tests\Feature;

use App\Control\Models\ControlAdmin;
use App\Control\Models\DesktopRelease;
use App\Control\Resources\Pages\ManageDesktopReleases;
use App\Web\Http\LandingController;
use Filament\Actions\Testing\TestAction;
use Filament\Facades\Filament;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use Livewire\Livewire;
use Tests\TestCase;

/** /control → Desktop downloads: resumable chunked uploads, publishing, and the public landing page. */
class DesktopReleasesTest extends TestCase
{
    private string $dir;

    public function createApplication()
    {
        putenv('ERP_CONTROL_ENABLED=true');
        $_ENV['ERP_CONTROL_ENABLED'] = $_SERVER['ERP_CONTROL_ENABLED'] = 'true';

        return parent::createApplication();
    }

    protected function setUp(): void
    {
        parent::setUp();
        $this->dir = sys_get_temp_dir().'/manzoma-release-test-'.bin2hex(random_bytes(6));
        mkdir($this->dir.'/public', 0700, true);
        $this->app->usePublicPath($this->dir.'/public');
        config([
            'database.connections.control.database' => ':memory:', 'database.connections.control.driver' => 'sqlite',
            'licensing.control_enabled' => true, 'erp.web.enabled' => true,
            'erp.releases.uploads_path' => $this->dir.'/uploads', 'erp.releases.chunk_bytes' => 1024,
        ]);
        DB::purge('control');
        Artisan::call('migrate:fresh', ['--database' => 'control', '--path' => 'database/control', '--force' => true]);
        Auth::forgetGuards();
    }

    protected function tearDown(): void
    {
        DB::purge('control');
        $items = new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator($this->dir, \FilesystemIterator::SKIP_DOTS), \RecursiveIteratorIterator::CHILD_FIRST);
        foreach ($items as $item) {
            $item->isDir() ? rmdir($item->getPathname()) : unlink($item->getPathname());
        }
        rmdir($this->dir);
        putenv('ERP_CONTROL_ENABLED');
        unset($_ENV['ERP_CONTROL_ENABLED'], $_SERVER['ERP_CONTROL_ENABLED']);
        parent::tearDown();
    }

    private function operator(): ControlAdmin
    {
        $operator = ControlAdmin::firstOrCreate(['email' => 'operator@example.test'], ['name' => 'Operator', 'password' => 'test-only-long-password']);
        $this->actingAs($operator, 'control');

        return $operator;
    }

    private function chunk(string $id, int $offset, string $bytes): TestResponse
    {
        return $this->call('POST', "/control-api/desktop-releases/$id/chunk", [], [], [], [
            'CONTENT_TYPE' => 'application/octet-stream', 'HTTP_ACCEPT' => 'application/json', 'HTTP_X_UPLOAD_OFFSET' => (string) $offset,
        ], $bytes);
    }

    private function upload(string $platform, string $name, string $version, string $content, bool $publish = true): DesktopRelease
    {
        $id = $this->postJson('/control-api/desktop-releases', ['platform' => $platform, 'version' => $version, 'file_name' => $name, 'size' => strlen($content), 'publish' => $publish])
            ->assertCreated()->json('id');
        foreach (str_split($content, 1024) as $i => $part) {
            $this->chunk($id, $i * 1024, $part)->assertOk();
        }
        $this->postJson("/control-api/desktop-releases/$id/complete")->assertOk();

        return DesktopRelease::findOrFail($id);
    }

    public function test_uploads_require_a_licensing_operator(): void
    {
        $this->postJson('/control-api/desktop-releases', ['platform' => 'windows', 'version' => '1.0.0', 'file_name' => 'a.exe', 'size' => 10])->assertUnauthorized();
        $this->assertSame(0, DesktopRelease::count());
    }

    public function test_chunked_upload_resumes_at_the_server_offset_and_publishes_a_verified_file(): void
    {
        $this->operator();
        $content = random_bytes(2500);
        $id = $this->postJson('/control-api/desktop-releases', ['platform' => 'mac_arm64', 'version' => '1.2.0', 'file_name' => '../XO Arcade-1.2.0-arm64.dmg', 'size' => 2500, 'notes' => 'Fixes'])
            ->assertCreated()->assertJsonPath('received', 0)->assertJsonPath('chunk_bytes', 1024)->json('id');

        $this->chunk($id, 0, substr($content, 0, 1024))->assertOk()->assertJsonPath('received', 1024);
        // A retried or out-of-order chunk is refused with the server position instead of corrupting the file.
        $this->chunk($id, 0, substr($content, 0, 1024))->assertStatus(409)->assertHeader('X-Upload-Offset', '1024');
        $this->chunk($id, 2048, substr($content, 2048))->assertStatus(409);
        $this->getJson("/control-api/desktop-releases/$id")->assertOk()->assertJsonPath('received', 1024)->assertJsonPath('status', 'uploading');
        // Completing early or sending a chunk bigger than allowed is rejected.
        $this->postJson("/control-api/desktop-releases/$id/complete")->assertUnprocessable();
        $this->chunk($id, 1024, random_bytes(1025))->assertUnprocessable();

        $this->chunk($id, 1024, substr($content, 1024, 1024))->assertOk()->assertJsonPath('received', 2048);
        $this->chunk($id, 2048, substr($content, 2048))->assertOk()->assertJsonPath('received', 2500);
        $done = $this->postJson("/control-api/desktop-releases/$id/complete")->assertOk()->assertJsonPath('status', 'published')->json();

        $release = DesktopRelease::findOrFail($id);
        $this->assertSame(hash('sha256', $content), $done['sha256']);
        $this->assertSame('XO-Arcade-1.2.0-arm64.dmg', $release->file_name);
        $this->assertStringStartsWith('downloads/', $release->path);
        $this->assertSame($content, file_get_contents(public_path($release->path)));
        $this->assertFileExists(public_path('downloads/.htaccess'));
        $this->assertFileDoesNotExist($this->dir.'/uploads/'.$id.'.part');
        $this->postJson("/control-api/desktop-releases/$id/complete")->assertStatus(409);
    }

    public function test_platform_file_types_and_size_are_validated(): void
    {
        $this->operator();
        $this->postJson('/control-api/desktop-releases', ['platform' => 'windows', 'version' => '1.0.0', 'file_name' => 'setup.php', 'size' => 10])->assertJsonValidationErrors('file_name');
        $this->postJson('/control-api/desktop-releases', ['platform' => 'mac_x64', 'version' => '1.0.0', 'file_name' => 'setup.exe', 'size' => 10])->assertJsonValidationErrors('file_name');
        $this->postJson('/control-api/desktop-releases', ['platform' => 'linux', 'version' => '1.0.0', 'file_name' => 'a.AppImage', 'size' => 10])->assertJsonValidationErrors('platform');
        $this->postJson('/control-api/desktop-releases', ['platform' => 'windows', 'version' => '../1', 'file_name' => 'a.exe', 'size' => 10])->assertJsonValidationErrors('version');
        $this->postJson('/control-api/desktop-releases', ['platform' => 'windows', 'version' => '1.0.0', 'file_name' => 'a.exe', 'size' => config('erp.releases.max_bytes') + 1])->assertJsonValidationErrors('size');
        $this->assertSame(0, DesktopRelease::count());
    }

    public function test_opening_the_livewire_endpoint_as_a_page_returns_to_the_dashboard(): void
    {
        $path = \Livewire\Mechanisms\HandleRequests\EndpointResolver::updatePath();
        $this->get($path)->assertRedirect('/control');
        $this->assertSame($path, app(\Livewire\Mechanisms\HandleRequests\HandleRequests::class)->getUpdateUri());
    }

    public function test_landing_page_renders_every_label_in_both_languages(): void
    {
        foreach (['ar' => 'rtl', 'en' => 'ltr'] as $locale => $dir) {
            $this->get('/?lang='.$locale)->assertOk()->assertSee('dir="'.$dir.'"', false)->assertSee(__('landing.flow_title', [], $locale))
                ->assertSee('id="download"', false)->assertSee('id="signin"', false)->assertDontSee('landing.');
        }
        $this->assertSame(array_keys(require lang_path('ar/landing.php')), array_keys(require lang_path('en/landing.php')));
    }

    public function test_landing_offers_the_newest_published_installer_per_platform_and_counts_downloads(): void
    {
        $this->get('/')->assertOk()->assertSee(__('landing.not_available', [], 'ar'))->assertSee('/open', false);

        $this->operator();
        $old = $this->upload('windows', 'XO-Arcade-Setup-1.0.0.exe', '1.0.0', random_bytes(1500));
        $this->travel(1)->minutes();
        $new = $this->upload('windows', 'XO-Arcade-Setup-1.1.0.exe', '1.1.0', random_bytes(1200));
        $hidden = $this->upload('mac_x64', 'XO-Arcade-1.1.0-x64.dmg', '1.1.0', random_bytes(100), publish: false);
        $this->assertSame('hidden', $hidden->status);
        Auth::forgetGuards();

        $this->get('/?lang=en')->assertOk()->assertSee('Version 1.1.0')->assertDontSee('Version 1.0.0')->assertSee('/download/windows', false)
            ->assertDontSee('/download/mac_x64', false)->assertCookie('mz_lang');
        $this->get('/download/windows')->assertRedirect($new->url());
        $this->assertSame(1, $new->fresh()->downloads);
        $this->get('/download/mac_x64')->assertNotFound();
        $this->get('/download/linux')->assertNotFound();
        $this->getJson('/downloads/latest.json')->assertOk()->assertJsonPath('releases.windows.version', '1.1.0')->assertJsonPath('releases.mac_x64', null)
            ->assertJsonPath('releases.windows.sha256', $new->sha256);

        // Hiding the newest offers the previous one; deleting removes the file.
        $this->operator();
        Filament::setCurrentPanel(Filament::getPanel('control'));
        Livewire::test(ManageDesktopReleases::class)->assertCanSeeTableRecords([$old, $new, $hidden])
            ->callAction(TestAction::make('hide')->table($new))->assertHasNoActionErrors();
        $this->getJson('/downloads/latest.json')->assertJsonPath('releases.windows.version', '1.0.0');
        $file = public_path($new->path);
        Livewire::test(ManageDesktopReleases::class)->callAction(TestAction::make('delete')->table($new))->assertHasNoActionErrors();
        $this->assertFileDoesNotExist($file);
        $this->assertNull(DesktopRelease::find($new->id));
        $this->get('/control/desktop-releases/upload')->assertOk()->assertSee('mz-release-upload', false);
    }

    public function test_company_entry_accepts_codes_and_links_only(): void
    {
        $this->assertSame('company_ab12', LandingController::companySlug(' Company_AB12 '));
        $this->assertSame('demo_filters', LandingController::companySlug('https://erpdesk.example.com/app/demo_filters/sales'));
        $this->assertSame('demo_filters', LandingController::companySlug('/app/demo_filters'));
        $this->assertNull(LandingController::companySlug('../etc'));
        $this->assertNull(LandingController::companySlug(''));
        $this->get('/open?company=demo_filters')->assertRedirect('/app/demo_filters');
        $this->get('/open?company=%3Cscript%3E')->assertRedirect('/#signin');
        config(['erp.web.enabled' => false]);
        $this->get('/open?company=demo_filters')->assertNotFound();
        $this->get('/')->assertOk()->assertDontSee('id="company-form"', false);
    }
}
