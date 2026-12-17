<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Sector;
use App\Services\Integration\TransportVehicleClient;
use App\Services\Integration\TransportVehicleEnsureService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class TransportVehicleController extends Controller
{
    public function __construct(
        private readonly TransportVehicleClient $client,
        private readonly TransportVehicleEnsureService $ensureService
    ) {
    }

    public function activeList(): JsonResponse
    {
        $rows = $this->client->getActiveList();

        $data = array_map(static function (array $row) {
            $id = (int) ($row['id'] ?? 0);
            $plate = (string) ($row['numberPlate'] ?? $row['tVehicleNo'] ?? '');
            $vehicleNo = (string) ($row['tVehicleNo'] ?? $plate);

            return [
                'id' => $id,
                'tVehicleNo' => $vehicleNo,
                'numberPlate' => $plate,
                'purchaseDate' => $row['purchaseDate'] ?? null,
                'label' => trim($id . ' — ' . ($plate !== '' ? $plate : $vehicleNo)),
            ];
        }, $rows);

        return response()->json([
            'success' => true,
            'data' => $data,
        ]);
    }

    public function maintenanceHistory(int $externalId): JsonResponse
    {
        $payload = $this->client->getMaintenanceHistory($externalId);

        return response()->json([
            'success' => true,
            'message' => $payload['message'] ?? null,
            'vehicleId' => $payload['vehicleId'] ?? $externalId,
            'total' => $payload['total'] ?? null,
            'data' => $payload['data'] ?? ['maintenanceInfo' => []],
        ]);
    }

    public function ensure(Request $request): JsonResponse
    {
        $data = $request->validate([
            'externalTransportId' => 'required|integer|min:1',
            'sectorId' => 'required|integer|exists:sectors,id',
            'tVehicleNo' => 'nullable|string|max:150',
            'numberPlate' => 'nullable|string|max:150',
            'purchaseDate' => 'nullable|date',
        ]);

        $sector = Sector::query()->findOrFail((int) $data['sectorId']);
        $companyId = (int) ($sector->companyId ?? 0);
        if ($companyId <= 0) {
            throw ValidationException::withMessages([
                'sectorId' => ['The selected sector is not linked to a company.'],
            ]);
        }

        $transport = $this->ensureService->resolveTransportPayload(
            (int) $data['externalTransportId'],
            [
                'id' => (int) $data['externalTransportId'],
                'tVehicleNo' => $data['tVehicleNo'] ?? null,
                'numberPlate' => $data['numberPlate'] ?? null,
                'purchaseDate' => $data['purchaseDate'] ?? null,
            ]
        );

        $result = $this->ensureService->ensure(
            $companyId,
            $transport,
            (int) $data['sectorId']
        );

        $assignments = $result['custodyAssignments']->map(function ($row) {
            return [
                'id' => $row->id,
                'productId' => $row->productId,
                'productName' => $row->product?->productName,
                'sku' => $row->product?->productId,
                'stockId' => $row->stockId,
                'sectorId' => $row->sectorId,
                'batchNo' => $row->batchNo,
                'lotNo' => $row->lotNo,
                'serialNo' => $row->serialNo,
                'unitCost' => (float) $row->unitCost,
                'stockCondition' => $row->stockCondition,
                'assignedQty' => (float) $row->assignedQty,
                'returnedQty' => (float) $row->returnedQty,
                'balanceQty' => $row->balanceQty(),
                'status' => $row->status,
                'uomId' => $row->product?->unitId,
            ];
        })->values();

        return response()->json([
            'success' => true,
            'data' => [
                'vehicle' => $result['vehicle'],
                'hasOpenCustody' => $result['hasOpenCustody'],
                'custodyAssignments' => $assignments,
                'transport' => [
                    'id' => (int) ($transport['id'] ?? $data['externalTransportId']),
                    'tVehicleNo' => $transport['tVehicleNo'] ?? null,
                    'numberPlate' => $transport['numberPlate'] ?? null,
                    'purchaseDate' => $transport['purchaseDate'] ?? null,
                ],
            ],
        ]);
    }
}
