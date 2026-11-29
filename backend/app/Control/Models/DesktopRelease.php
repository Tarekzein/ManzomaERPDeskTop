<?php

namespace App\Control\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;

/** One uploaded desktop installer (Windows or macOS) offered on the public download page. */
class DesktopRelease extends ControlModel
{
    use HasUuids;

    public const PLATFORMS = ['windows', 'mac_arm64', 'mac_x64'];

    protected function casts(): array
    {
        return [
            'size' => 'integer', 'received_bytes' => 'integer', 'downloads' => 'integer',
            'auto_publish' => 'boolean', 'published_at' => 'immutable_datetime',
        ];
    }

    public function url(): ?string
    {
        return $this->path ? asset(implode('/', array_map('rawurlencode', explode('/', $this->path)))) : null;
    }

    public static function formatBytes(int $bytes): string
    {
        $units = ['B', 'KB', 'MB', 'GB'];
        $size = (float) $bytes;
        $unit = 0;
        while ($size >= 1024 && $unit < count($units) - 1) {
            $size /= 1024;
            $unit++;
        }

        return ($unit === 0 ? (string) $bytes : number_format($size, $size >= 100 ? 0 : 1)).' '.$units[$unit];
    }
}
