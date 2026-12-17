<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\User;
use App\Models\Vehicle;
use App\Services\VehicleSyncService;
use App\Traits\SectorFilter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;

class VehicleController extends Controller
{
    use SectorFilter;

    public function selector(Request $request): JsonResponse
    {
        $query = Vehicle::query()
            ->select('id', 'companyId', 'vehicleNo', 'registrationNo', 'driverName', 'status', 'sectorId')
            ->when($request->companyId, fn ($q) => $q->where('companyId', $request->companyId))
            ->when($request->status, fn ($q) => $q->where('status', $request->status))
            ->when($request->search, function ($q) use ($request) {
                $s = $request->search;
                $q->where(function ($w) use ($s) {
                    $w->where('vehicleNo', 'ilike', "%{$s}%")
                        ->orWhere('registrationNo', 'ilike', "%{$s}%")
                        ->orWhere('driverName', 'ilike', "%{$s}%");
                });
            })
            ->orderBy('vehicleNo')
            ->limit(500);

        $this->applyEffectiveSectorIds(
            $query,
            $this->resolveEffectiveSectorIdsFromRequest($request),
            'sectorId'
        );

        return response()->json([
            'message' => 'Success',
            'data' => $query->get(),
        ]);
    }

    public function index(Request $request): JsonResponse
    {
        $query = Vehicle::query()
            ->with(['sector:id,name'])
            ->when($request->companyId, fn ($q) => $q->where('companyId', $request->companyId))
            ->when($request->status, fn ($q) => $q->where('status', $request->status))
            ->when($request->search, function ($q) use ($request) {
                $s = $request->search;
                $q->where(function ($w) use ($s) {
                    $w->where('vehicleNo', 'ilike', "%{$s}%")
                        ->orWhere('registrationNo', 'ilike', "%{$s}%")
                        ->orWhere('driverName', 'ilike', "%{$s}%");
                });
            })
            ->orderBy('vehicleNo');

        $this->applyEffectiveSectorIds(
            $query,
            $this->resolveEffectiveSectorIdsFromRequest($request),
            'sectorId'
        );

        return response()->json([
            'success' => true,
            'data' => $query->paginate($request->input('per_page', 25)),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'companyId' => 'required|exists:companies,id',
            'vehicleNo' => 'required|string|max:100',
            'vehicleType' => 'nullable|string|max:100',
            'make' => 'nullable|string|max:100',
            'model' => 'nullable|string|max:100',
            'registrationNo' => 'nullable|string|max:100',
            'driverName' => 'nullable|string|max:150',
            'driverPhone' => 'nullable|string|max:50',
            'status' => 'nullable|in:active,inactive',
            'sectorId' => 'nullable|exists:sectors,id',
        ]);

        if (! empty($data['sectorId'])) {
            $this->assertManagedSector($data['sectorId']);
        }

        $vehicle = Vehicle::query()->create($data);

        return response()->json(['success' => true, 'data' => $vehicle], 201);
    }

    public function show(Vehicle $vehicle): JsonResponse
    {
        if ($vehicle->sectorId) {
            $this->assertManagedSector($vehicle->sectorId);
        }

        return response()->json([
            'success' => true,
            'data' => $vehicle->load('sector'),
        ]);
    }

    public function update(Request $request, Vehicle $vehicle): JsonResponse
    {
        if ($vehicle->sectorId) {
            $this->assertManagedSector($vehicle->sectorId);
        }

        $data = $request->validate([
            'vehicleNo' => 'sometimes|string|max:100',
            'vehicleType' => 'nullable|string|max:100',
            'make' => 'nullable|string|max:100',
            'model' => 'nullable|string|max:100',
            'registrationNo' => 'nullable|string|max:100',
            'driverName' => 'nullable|string|max:150',
            'driverPhone' => 'nullable|string|max:50',
            'status' => 'nullable|in:active,inactive',
            'sectorId' => 'nullable|exists:sectors,id',
        ]);

        if (array_key_exists('sectorId', $data) && $data['sectorId']) {
            $this->assertManagedSector($data['sectorId']);
        }

        $vehicle->update($data);

        return response()->json(['success' => true, 'data' => $vehicle->fresh()]);
    }

    public function syncTransport(Request $request, VehicleSyncService $syncService): JsonResponse
    {
        $request->validate([
            'companyId' => ['nullable', 'integer', 'exists:companies,id'],
        ]);

        try {
            $result = $syncService->syncFromTransport(
                $request->filled('companyId') ? (int) $request->input('companyId') : null,
                $request->user()
            );

            return response()->json([
                'message' => $result['message'],
                'data' => $result,
            ], 200);
        } catch (ValidationException $e) {
            throw $e;
        } catch (\Throwable $e) {
            Log::error('Vehicle sync failed', [
                'error' => $e->getMessage(),
                'companyId' => $request->input('companyId'),
            ]);

            return response()->json([
                'message' => 'Vehicle sync failed. ' . $e->getMessage(),
            ], 502);
        }
    }

    /**
     * Companies the authenticated user may pick for vehicle sync.
     */
    public function syncCompanies(Request $request, VehicleSyncService $syncService): JsonResponse
    {
        $companies = $syncService->syncableCompanies($request->user())
            ->map(fn ($company) => [
                'id' => (int) $company->id,
                'nameEn' => $company->nameEn,
                'nameBn' => $company->nameBn,
                'label' => $company->nameEn ?: ($company->nameBn ?: (string) $company->id),
                'status' => $company->status,
            ])
            ->values();

        return response()->json([
            'success' => true,
            'data' => $companies,
        ]);
    }

    /**
     * Remember the company the user picked for vehicle sync.
     */
    public function setSyncCompany(Request $request, VehicleSyncService $syncService): JsonResponse
    {
        $data = $request->validate([
            'companyId' => ['required', 'integer', 'exists:companies,id'],
        ]);

        $companyId = (int) $data['companyId'];

        /** @var User|null $user */
        $user = $request->user();

        if ($user === null) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        $syncService->setDefaultCompany($user, $companyId);

        $company = Company::query()->find($companyId);
        $label = $company?->nameEn ?: ($company?->nameBn ?: (string) $companyId);

        return response()->json([
            'success' => true,
            'data' => [
                'defaultCompanyId' => $companyId,
                'company' => [
                    'id' => $companyId,
                    'label' => $label,
                ],
            ],
        ]);
    }
}
