<?php

namespace App\Control\Http;

use App\Control\Services\CompanyMigrationService;
use App\Control\Services\DeviceProof;
use Illuminate\Http\Request;

/**
 * Signed-device endpoints for moving an offline company online. Only the main
 * computer that owns the company may use them; every operation stays bound to
 * the original company, device and license.
 */
class CompanyMigrationController
{
    public function __construct(private readonly CompanyMigrationService $service, private readonly DeviceProof $proof) {}

    private function device(Request $request)
    {
        abort_unless(config('licensing.control_enabled'), 404);

        return $this->proof->verify($request, false, allowOffline: true);
    }

    /** Preflight (dry_run) and idempotent operation creation. */
    public function store(Request $request)
    {
        $device = $this->device($request);
        $data = $request->validate([
            'operation_id' => 'required|uuid', 'company_id' => 'required|uuid', 'company_name' => 'required|string|max:120',
            'estimated_bytes' => 'required|integer|min:0', 'migrations' => 'present|array|max:2000', 'migrations.*' => 'string|max:200', 'dry_run' => 'sometimes|boolean',
        ]);
        $result = $this->service->preflight($device, $data, ! $request->boolean('dry_run'));

        return response()->json($result, $result['ok'] ? 200 : 422);
    }

    public function show(Request $request, string $operation)
    {
        return response()->json(['operation' => $this->service->status($this->service->find($this->device($request), $operation))]);
    }

    public function freeze(Request $request, string $operation)
    {
        return response()->json(['operation' => $this->service->status($this->service->freeze($this->service->find($this->device($request), $operation)))]);
    }

    public function archive(Request $request, string $operation)
    {
        $migration = $this->service->find($this->device($request), $operation);
        $data = $request->validate(['bytes' => 'required|integer|min:1', 'sha256' => 'required|string|size:64']);

        return response()->json(['operation' => $this->service->status($this->service->declareArchive($migration, (int) $data['bytes'], strtolower($data['sha256'])))]);
    }

    public function chunk(Request $request, string $operation, int $index)
    {
        $migration = $this->service->find($this->device($request), $operation);
        $body = $request->getContent();
        abort_if(strlen($body) > (int) config('erp.conversion.chunk_bytes'), 413, 'Chunk too large.');
        $migration = $this->service->storeChunk($migration, $index, $body, (string) $request->header('X-Chunk-Sha256'));

        return response()->json(['received' => count($migration->received_chunks ?? []), 'chunkCount' => $migration->chunk_count]);
    }

    public function import(Request $request, string $operation)
    {
        return response()->json(['operation' => $this->service->status($this->service->startImport($this->service->find($this->device($request), $operation)))]);
    }

    public function commit(Request $request, string $operation)
    {
        $device = $this->device($request);

        return response()->json($this->service->commit($this->service->find($device, $operation), $device));
    }

    public function cancel(Request $request, string $operation)
    {
        return response()->json(['operation' => $this->service->status($this->service->cancel($this->service->find($this->device($request), $operation)))]);
    }
}
