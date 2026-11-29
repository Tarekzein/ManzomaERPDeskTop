<?php

namespace App\Control\Http;

use App\Control\Models\DesktopRelease;
use App\Control\Services\DesktopReleaseService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Resumable chunked installer uploads used by the /control "Upload desktop version" page. */
class DesktopReleaseUploadController
{
    public function __construct(private DesktopReleaseService $releases) {}

    public function start(Request $request): JsonResponse
    {
        $this->authorize($request);
        $release = $this->releases->start($request->only(['platform', 'version', 'file_name', 'size', 'notes', 'publish']), $request->user('control')->id);

        return response()->json($this->state($release), 201);
    }

    public function status(Request $request, DesktopRelease $release): JsonResponse
    {
        $this->authorize($request);

        return response()->json($this->state($release));
    }

    public function chunk(Request $request, DesktopRelease $release): JsonResponse
    {
        $this->authorize($request);
        $offset = filter_var($request->header('X-Upload-Offset'), FILTER_VALIDATE_INT, ['options' => ['min_range' => 0]]);
        abort_if($offset === false, 422, __('control.release_offset_mismatch'));
        $release = $this->releases->append($release, $offset, $request->getContent(true));

        return response()->json($this->state($release));
    }

    public function complete(Request $request, DesktopRelease $release): JsonResponse
    {
        $this->authorize($request);
        $release = $this->releases->complete($release);

        return response()->json($this->state($release));
    }

    public function cancel(Request $request, DesktopRelease $release): JsonResponse
    {
        $this->authorize($request);
        abort_unless($release->status === 'uploading', 409, __('control.release_already_complete'));
        $this->releases->delete($release);

        return response()->json(['ok' => true]);
    }

    private function authorize(Request $request): void
    {
        abort_unless(config('licensing.control_enabled'), 404);
        $admin = $request->user('control');
        abort_unless($admin && $admin->active, 403);
    }

    private function state(DesktopRelease $release): array
    {
        return [
            'id' => $release->id, 'status' => $release->status, 'platform' => $release->platform, 'version' => $release->version,
            'file_name' => $release->file_name, 'size' => $release->size, 'received' => $release->received_bytes,
            'chunk_bytes' => (int) config('erp.releases.chunk_bytes'), 'sha256' => $release->sha256, 'url' => $release->url(),
        ];
    }
}
