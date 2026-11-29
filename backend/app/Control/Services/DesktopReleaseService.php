<?php

namespace App\Control\Services;

use App\Control\Models\DesktopRelease;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpKernel\Exception\HttpException;

/**
 * Desktop installer uploads for the public download page.
 *
 * An upload is a row in `uploading` state plus a private part file. Chunks are
 * appended strictly at the current end of that file, so an interrupted upload
 * resumes from the size the server reports. Completing it checks the size,
 * records the SHA-256 and moves the file into public/downloads, where the web
 * server streams it directly (with range requests) instead of through PHP.
 */
class DesktopReleaseService
{
    public function platforms(): array
    {
        return array_keys(config('erp.releases.platforms'));
    }

    public function start(array $data, ?int $adminId = null): DesktopRelease
    {
        $data['file_name'] = $this->cleanFileName((string) ($data['file_name'] ?? ''));
        $platform = (string) ($data['platform'] ?? '');
        $extensions = config("erp.releases.platforms.$platform.extensions", []);
        $valid = Validator::make($data, [
            'platform' => ['required', Rule::in($this->platforms())],
            'version' => ['required', 'string', 'max:40', 'regex:/^[0-9A-Za-z][0-9A-Za-z.+_-]*$/'],
            'file_name' => ['required', 'string', 'max:180', function ($attribute, $value, $fail) use ($extensions) {
                if (! in_array(strtolower(pathinfo((string) $value, PATHINFO_EXTENSION)), $extensions, true)) {
                    $fail(__('control.release_bad_extension', ['types' => implode(', ', array_map(fn ($e) => '.'.$e, $extensions))]));
                }
            }],
            'size' => ['required', 'integer', 'min:1', 'max:'.(int) config('erp.releases.max_bytes')],
            'notes' => ['nullable', 'string', 'max:2000'],
            'publish' => ['nullable', 'boolean'],
        ], [], [
            'platform' => __('control.release_platform'), 'version' => __('control.release_version'),
            'file_name' => __('control.release_file'), 'size' => __('control.release_size'), 'notes' => __('control.release_notes'),
        ])->validate();

        $this->ensureFolder($this->uploadsPath());
        $release = DesktopRelease::create([
            'platform' => $valid['platform'], 'version' => $valid['version'], 'notes' => $valid['notes'] ?? null,
            'status' => 'uploading', 'auto_publish' => (bool) ($valid['publish'] ?? true),
            'file_name' => $valid['file_name'], 'size' => (int) $valid['size'], 'received_bytes' => 0, 'uploaded_by' => $adminId,
        ]);
        if (file_put_contents($this->partPath($release), '') === false) {
            $release->delete();
            abort(500, __('control.release_storage_failed'));
        }

        return $release;
    }

    /**
     * Append one chunk that starts at $offset. A mismatching offset is answered with 409 and the
     * received size, so the client continues from there instead of corrupting the file.
     *
     * @param  resource  $input
     */
    public function append(DesktopRelease $release, int $offset, $input): DesktopRelease
    {
        $this->assertUploading($release);
        $part = $this->partPath($release);
        $handle = @fopen($part, 'c+b');
        abort_unless($handle, 409, __('control.release_upload_missing'));
        try {
            abort_unless(flock($handle, LOCK_EX | LOCK_NB), 409, __('control.release_upload_busy'));
            $received = fstat($handle)['size'];
            if ($offset !== $received) {
                throw new HttpException(409, __('control.release_offset_mismatch'), null, ['X-Upload-Offset' => (string) $received]);
            }
            $remaining = $release->size - $received;
            $limit = min($remaining, (int) config('erp.releases.chunk_bytes')) + 1;
            fseek($handle, $received);
            $written = stream_copy_to_stream($input, $handle, $limit);
            if ($written === false || $written > $remaining || $written > (int) config('erp.releases.chunk_bytes')) {
                ftruncate($handle, $received);
                abort(422, __('control.release_chunk_too_large'));
            }
            fflush($handle);
            $release->forceFill(['received_bytes' => $received + $written])->save();
        } finally {
            flock($handle, LOCK_UN);
            fclose($handle);
        }

        return $release;
    }

    public function complete(DesktopRelease $release): DesktopRelease
    {
        $this->assertUploading($release);
        $part = $this->partPath($release);
        clearstatcache(true, $part);
        abort_unless(is_file($part) && filesize($part) === $release->size, 422, __('control.release_incomplete'));

        $folder = trim((string) config('erp.releases.public_dir'), '/');
        $this->ensureFolder(public_path($folder));
        $this->protectDownloads(public_path($folder));
        $relative = $folder.'/'.substr(str_replace('-', '', $release->id), 0, 12).'/'.$release->file_name;
        $target = public_path($relative);
        $this->ensureFolder(dirname($target));
        $sha256 = hash_file('sha256', $part);
        if (! @rename($part, $target)) {
            // Different filesystems: copy, then remove the part file.
            abort_unless(@copy($part, $target), 500, __('control.release_storage_failed'));
            @unlink($part);
        }
        @chmod($target, 0644);

        $publish = $release->auto_publish;
        $release->forceFill([
            'status' => $publish ? 'published' : 'hidden', 'path' => $relative, 'sha256' => $sha256,
            'received_bytes' => $release->size, 'published_at' => $publish ? now() : null,
        ])->save();

        return $release;
    }

    public function publish(DesktopRelease $release): void
    {
        abort_if($release->status === 'uploading', 409, __('control.release_incomplete'));
        $release->forceFill(['status' => 'published', 'published_at' => $release->published_at ?? now()])->save();
    }

    public function hide(DesktopRelease $release): void
    {
        abort_if($release->status === 'uploading', 409, __('control.release_incomplete'));
        $release->forceFill(['status' => 'hidden'])->save();
    }

    public function delete(DesktopRelease $release): void
    {
        @unlink($this->partPath($release));
        if ($release->path) {
            $file = public_path($release->path);
            @unlink($file);
            $folder = dirname($file);
            if (is_dir($folder) && count(scandir($folder)) === 2) {
                @rmdir($folder);
            }
        }
        $release->delete();
    }

    /** @return array<string, DesktopRelease|null> newest published installer per platform */
    public function latest(): array
    {
        $latest = array_fill_keys($this->platforms(), null);
        if (! config('licensing.control_enabled')) {
            return $latest;
        }
        try {
            $releases = DesktopRelease::query()->where('status', 'published')->orderByDesc('published_at')->orderByDesc('created_at')->get();
        } catch (QueryException) {
            return $latest; // Control database not migrated yet: the page still renders.
        }
        foreach ($releases as $release) {
            if (array_key_exists($release->platform, $latest) && ! $latest[$release->platform]) {
                $latest[$release->platform] = $release;
            }
        }

        return $latest;
    }

    /** Remove uploads abandoned for more than a day. */
    public function prune(): int
    {
        $count = 0;
        foreach (DesktopRelease::query()->where('status', 'uploading')->where('updated_at', '<', now()->subDay())->get() as $release) {
            $this->delete($release);
            $count++;
        }

        return $count;
    }

    public function partPath(DesktopRelease $release): string
    {
        return $this->uploadsPath().DIRECTORY_SEPARATOR.$release->id.'.part';
    }

    private function uploadsPath(): string
    {
        return rtrim((string) config('erp.releases.uploads_path'), '/\\');
    }

    private function assertUploading(DesktopRelease $release): void
    {
        abort_unless($release->status === 'uploading', 409, __('control.release_already_complete'));
    }

    private function cleanFileName(string $name): string
    {
        $name = basename(str_replace('\\', '/', $name));
        $name = preg_replace('/[^A-Za-z0-9._+-]+/', '-', $name) ?? '';
        $name = trim(preg_replace('/-{2,}/', '-', $name) ?? '', '.-');

        return mb_substr($name, -180);
    }

    private function ensureFolder(string $folder): void
    {
        if (! is_dir($folder) && ! @mkdir($folder, 0755, true) && ! is_dir($folder)) {
            abort(500, __('control.release_storage_failed'));
        }
    }

    /** Installers are downloads only: no listings and no script execution inside the folder. */
    private function protectDownloads(string $folder): void
    {
        $file = $folder.DIRECTORY_SEPARATOR.'.htaccess';
        if (is_file($file)) {
            return;
        }
        file_put_contents($file, implode("\n", [
            'Options -Indexes -ExecCGI',
            'RemoveHandler .php .phtml .phar .cgi .pl',
            'RemoveType .php .phtml .phar',
            '<IfModule mod_php.c>',
            '    php_flag engine off',
            '</IfModule>',
            '<IfModule mod_headers.c>',
            '    Header set X-Content-Type-Options "nosniff"',
            '    <FilesMatch "\.(exe|msi|dmg|pkg|zip)$">',
            '        Header set Content-Disposition "attachment"',
            '    </FilesMatch>',
            '</IfModule>',
            '',
        ]));
    }
}
