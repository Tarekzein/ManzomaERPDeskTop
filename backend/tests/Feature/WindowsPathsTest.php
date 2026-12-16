<?php

namespace Tests\Feature;

use Illuminate\Filesystem\Filesystem;
use Illuminate\Foundation\Application;
use PHPUnit\Framework\Attributes\RunInSeparateProcess;
use PHPUnit\Framework\TestCase;

/** A local company on Windows keeps its cache files on a drive ("C:\..."), never inside the install folder. */
class WindowsPathsTest extends TestCase
{
    #[RunInSeparateProcess]
    public function test_cache_files_on_a_windows_drive_are_not_looked_up_inside_the_install_folder(): void
    {
        $work = sys_get_temp_dir().'/erp-drive-'.bin2hex(random_bytes(4));
        mkdir($work);
        $before = getcwd();
        chdir($work); // "C:/..." is an ordinary relative folder here, so the bootstrap can create its folders.
        try {
            foreach (['C:/Users/Test/storage', 'd:/data/storage'] as $storage) {
                $packages = $storage.'/bootstrap/packages.php';
                foreach (['ERP_STORAGE_PATH' => $storage, 'APP_PACKAGES_CACHE' => $packages] as $key => $value) {
                    putenv($key.'='.$value);
                    $_ENV[$key] = $_SERVER[$key] = $value;
                }
                $app = require dirname(__DIR__, 2).'/bootstrap/app.php';
                $this->assertInstanceOf(Application::class, $app);
                $this->assertSame($packages, $app->getCachedPackagesPath());
            }
        } finally {
            chdir($before);
            (new Filesystem)->deleteDirectory($work);
        }
    }
}
