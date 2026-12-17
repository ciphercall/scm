<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\UomGroupRequest;
use App\Http\Resources\UomGroupResource;
use App\Http\Resources\UomGroupUnitResource;
use App\Models\Product;
use App\Models\UomGroup;
use App\Models\UomGroupUnit;
use App\Models\Unit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class UomGroupController extends Controller
{
    public function selector(Request $request)
    {
        $companyId = $request->input('companyId');

        $groups = UomGroup::query()
            ->select('id', 'name', 'code', 'companyId', 'referenceUnitId', 'status')
            ->when($companyId !== null && $companyId !== '', function ($query) use ($companyId) {
                $query->where('companyId', $companyId);
            })
            ->orderBy('name')
            ->get();

        return response()->json([
            'message' => 'Success',
            'data' => $groups,
        ]);
    }

    // public function index()
    // {
    //     $groups = UomGroup::query()
    //         ->with(['referenceUnit', 'company', 'groupUnits.unit'])
    //         ->withCount('products')
    //         ->latest()
    //         ->get();

    //     return UomGroupResource::collection($groups);
    // }

    public function index()
{
    $groups = UomGroup::query()
        ->with(['referenceUnit', 'company', 'groupUnits.unit', 'products:id,uomGroupId,productName'])
        ->withCount('products')
        ->latest()
        ->get();

    return UomGroupResource::collection($groups);
}



    public function store(UomGroupRequest $request)
    {
        $group = DB::transaction(function () use ($request) {
            $group = UomGroup::create([
                'name' => $request->name,
                'code' => $request->code,
                'referenceUnitId' => $request->referenceUnitId,
                'companyId' => $request->companyId,
                'note' => $request->note,
                'status' => $request->status ?? 'active',
                'crBy' => auth()->id(),
            ]);

            // $this->syncUnits($group, $request->input('units', []));

            $this->syncUnits($group, $request->input('units', []), $request->input('calculationMode', 'auto'));

            return $group->load(['referenceUnit', 'company', 'groupUnits.unit'])->loadCount('products');
        });

        return response()->json([
            'message' => 'UOM group created successfully',
            'data' => new UomGroupResource($group),
        ], 201);
    }

    // public function show($id)
    // {
    //     $group = UomGroup::with(['referenceUnit', 'company', 'groupUnits.unit'])
    //         ->withCount('products')
    //         ->findOrFail($id);

    //     return new UomGroupResource($group);
    // }

    public function show($id)
    {
        $group = UomGroup::with(['referenceUnit', 'company', 'groupUnits.unit', 'products:id,uomGroupId,productName'])
            ->withCount('products')
            ->findOrFail($id);

        return new UomGroupResource($group);
    }

    public function update(UomGroupRequest $request, $id)
    {
        $group = UomGroup::findOrFail($id);

        $group = DB::transaction(function () use ($request, $group) {
            $group->update([
                'name' => $request->name,
                'code' => $request->code,
                'referenceUnitId' => $request->referenceUnitId,
                'companyId' => $request->companyId,
                'note' => $request->note,
                'status' => $request->status ?? $group->status,
            ]);

            if ($request->has('units')) {
                // $this->syncUnits($group, $request->input('units', []));

                $this->syncUnits($group, $request->input('units', []), $request->input('calculationMode', 'auto'));
            }

            return $group->load(['referenceUnit', 'company', 'groupUnits.unit'])->loadCount('products');
        });

        return response()->json([
            'message' => 'UOM group updated successfully',
            'data' => new UomGroupResource($group),
        ]);
    }

    public function destroy($id)
    {
        $group = UomGroup::findOrFail($id);

        if (Product::query()->where('uomGroupId', $group->id)->exists()) {
            return response()->json([
                'message' => 'Cannot delete this UOM group because products are linked to it.',
            ], 422);
        }

        $group->delete();

        return response()->json(['message' => 'UOM group deleted successfully']);
    }

    public function units($id)
    {
        $group = UomGroup::with(['groupUnits.unit'])->findOrFail($id);

        return UomGroupUnitResource::collection($group->groupUnits);
    }

//     private function syncUnits(UomGroup $group, array $units): void
//     {
//         $referenceUnitId = $group->referenceUnitId ? (int) $group->referenceUnitId : null;
//         $normalized = collect($units)
//             ->filter(fn ($row) => !empty($row['unitId']))
//             ->keyBy(fn ($row) => (int) $row['unitId']);

//         if ($referenceUnitId && !$normalized->has($referenceUnitId)) {
//             $normalized->put($referenceUnitId, [
//                 'unitId' => $referenceUnitId,
//                 'conversionFactorToReference' => 1,
//                 'isActive' => true,
//             ]);
//         }

//         UomGroupUnit::query()->where('uomGroupId', $group->id)->delete();

//         // foreach ($normalized as $row) {
//         //     $unitId = (int) $row['unitId'];
//         //     $factor = $referenceUnitId && $unitId === $referenceUnitId
//         //         ? 1
//         //         : ($row['conversionFactorToReference'] ?? 1);

//         //     UomGroupUnit::create([
//         //         'uomGroupId' => $group->id,
//         //         'unitId' => $unitId,
//         //         'conversionFactorToReference' => $factor,
//         //         'isActive' => $row['isActive'] ?? true,
//         //     ]);
//         // }

// $referenceUnit = Unit::find($referenceUnitId);

// foreach ($normalized as $row) {

//     $unitId = (int) $row['unitId'];
//     $unit = Unit::find($unitId);

//     $factor = 1;

//     if ($referenceUnit && $unit && $referenceUnit->qty > 0) {
//         $factor = $unit->qty / $referenceUnit->qty;
//     }

//     UomGroupUnit::create([
//         'uomGroupId' => $group->id,
//         'unitId' => $unitId,
//         'conversionFactorToReference' => $factor,
//         'isActive' => $row['isActive'] ?? true,
//     ]);
// }


//     }



private function syncUnits(UomGroup $group, array $units, string $mode = 'auto'): void
{
    $referenceUnitId = $group->referenceUnitId ? (int) $group->referenceUnitId : null;
    $normalized = collect($units)
        ->filter(fn ($row) => !empty($row['unitId']))
        ->keyBy(fn ($row) => (int) $row['unitId']);

    if ($referenceUnitId && !$normalized->has($referenceUnitId)) {
        $normalized->put($referenceUnitId, [
            'unitId' => $referenceUnitId,
            'conversionFactorToReference' => 1,
            'isActive' => true,
        ]);
    }

    UomGroupUnit::query()->where('uomGroupId', $group->id)->delete();

    $referenceUnit = Unit::find($referenceUnitId);

    foreach ($normalized as $row) {
        $unitId = (int) $row['unitId'];
        
        if ($referenceUnitId && $unitId === $referenceUnitId) {
            $factor = 1;
        } elseif ($mode === 'manual') {
            // Trust client-side manual entry factor
            $factor = (float) ($row['conversionFactorToReference'] ?? 1);
        } else {
            // Fallback to Auto-calculation logic using unit system capacities
            $unit = Unit::find($unitId);
            $factor = 1;
            if ($referenceUnit && $unit && $referenceUnit->qty > 0) {
                $factor = $unit->qty / $referenceUnit->qty;
            }
        }

        UomGroupUnit::create([
            'uomGroupId' => $group->id,
            'unitId' => $unitId,
            'conversionFactorToReference' => $factor,
            'isActive' => $row['isActive'] ?? true,
        ]);
    }
}

}
