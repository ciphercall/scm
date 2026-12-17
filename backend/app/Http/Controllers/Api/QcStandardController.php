<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\QcInspection;
use App\Models\QcStandard;
use App\Models\QcWarningLog;
use App\Services\QcStandardService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class QcStandardController extends Controller
{
    public function __construct(private QcStandardService $qcStandardService)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $standards = QcStandard::query()
            ->with(['details', 'product', 'category', 'vendor'])
            ->when($request->filled('companyId'), fn ($query) => $query->where('companyId', $request->companyId))
            ->latest()
            ->get();

        return response()->json(['success' => true, 'data' => $standards]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'standardCode' => 'nullable|string|unique:qc_standards,standardCode',
            'standardName' => 'required|string',
            'companyId' => 'required|exists:companies,id',
            'productId' => 'nullable|exists:products,id',
            'categoryId' => 'nullable|exists:categories,id',
            'vendorId' => 'nullable|exists:vendors,id',
            'isActive' => 'nullable|boolean',
            'description' => 'nullable|string',
            'details' => 'required|array|min:1',
            'details.*.parameterId' => 'nullable|exists:qc_parameters,id',
            'details.*.parameterName' => 'required|string',
            'details.*.unit' => 'nullable|string',
            'details.*.targetValue' => 'nullable|string',
            'details.*.minValue' => 'nullable|string',
            'details.*.maxValue' => 'nullable|string',
            'details.*.toleranceValue' => 'nullable|string',
            'details.*.isMandatory' => 'nullable|boolean',
        ]);

        $details = $data['details'];
        unset($data['details']);

        $standard = QcStandard::query()->create([
            ...$data,
            'standardCode' => $data['standardCode'] ?? strtoupper('QCS-' . now()->format('YmdHis')),
            'createdBy' => auth()->id(),
        ]);

        $standard->details()->createMany($details);

        return response()->json([
            'success' => true,
            'message' => 'QC standard created successfully.',
            'data' => $standard->load(['details', 'product', 'vendor']),
        ], 201);
    }

    public function update(Request $request, QcStandard $qcStandard): JsonResponse
    {
        $data = $request->validate([
            'standardName' => 'sometimes|string',
            'productId' => 'nullable|exists:products,id',
            'categoryId' => 'nullable|exists:categories,id',
            'vendorId' => 'nullable|exists:vendors,id',
            'isActive' => 'nullable|boolean',
            'description' => 'nullable|string',
            'details' => 'nullable|array|min:1',
            'details.*.parameterId' => 'nullable|exists:qc_parameters,id',
            'details.*.parameterName' => 'required_with:details|string',
            'details.*.unit' => 'nullable|string',
            'details.*.targetValue' => 'nullable|string',
            'details.*.minValue' => 'nullable|string',
            'details.*.maxValue' => 'nullable|string',
            'details.*.toleranceValue' => 'nullable|string',
            'details.*.isMandatory' => 'nullable|boolean',
        ]);

        $details = $data['details'] ?? null;
        unset($data['details']);

        $qcStandard->update($data);

        if ($details !== null) {
            $qcStandard->details()->delete();
            $qcStandard->details()->createMany($details);
        }

        return response()->json([
            'success' => true,
            'message' => 'QC standard updated successfully.',
            'data' => $qcStandard->fresh(['details', 'product', 'vendor']),
        ]);
    }

    public function warnings(QcInspection $qcInspection): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => $qcInspection->warningLogs()->with(['inspectionDetail', 'standardDetail', 'resolver'])->latest()->get(),
        ]);
    }

    public function resolveWarning(Request $request, QcWarningLog $qcWarningLog): JsonResponse
    {
        $data = $request->validate([
            'resolutionStatus' => 'required|in:accepted_with_note,overridden,rejected,escalated',
            'resolutionNote' => 'required|string',
        ]);

        $warning = $this->qcStandardService->resolveWarning($qcWarningLog, $data, auth()->id());

        return response()->json([
            'success' => true,
            'message' => 'QC warning resolved successfully.',
            'data' => $warning,
        ]);
    }
}