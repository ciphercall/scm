<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\DocumentPrintRecordResource;
use App\Services\DocumentPrintService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DocumentPrintRecordController extends Controller
{
    public function __construct(private DocumentPrintService $documentPrintService)
    {
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'documentType' => ['required', 'string', 'max:120'],
            'documentLabel' => ['required', 'string', 'max:160'],
            'documentNumberPrefix' => ['required', 'string', 'max:40'],
            'companyId' => ['nullable', 'integer'],
            'snapshot' => ['required', 'array'],
            'snapshot.reportTitle' => ['nullable', 'string', 'max:200'],
            'snapshot.generatedDate' => ['nullable', 'string', 'max:40'],
            'snapshot.rowCount' => ['nullable', 'integer', 'min:1'],
            'snapshot.visibleColumnLabels' => ['nullable', 'array'],
            'snapshot.visibleColumnLabels.*' => ['string', 'max:120'],
            'snapshot.rows' => ['required', 'array', 'min:1'],
            'meta' => ['nullable', 'array'],
        ]);

        $this->ensurePrintPermission($request, $validated['documentType']);

        $printRecord = $this->documentPrintService->createFromSnapshot($validated, auth()->id());

        return response()->json([
            'message' => 'Document print verification code generated successfully.',
            'data' => new DocumentPrintRecordResource($printRecord),
        ], 201);
    }

    public function preview(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'documentType' => ['required', 'string', 'max:120'],
            'documentLabel' => ['required', 'string', 'max:160'],
            'documentNumber' => ['required', 'string', 'max:160'],
            'verificationCode' => ['nullable', 'string', 'max:160'],
            'companyId' => ['nullable', 'integer'],
            'snapshot' => ['required', 'array'],
            'snapshot.reportTitle' => ['nullable', 'string', 'max:200'],
            'snapshot.generatedDate' => ['nullable', 'string', 'max:40'],
            'snapshot.rowCount' => ['nullable', 'integer', 'min:1'],
            'snapshot.visibleColumnLabels' => ['nullable', 'array'],
            'snapshot.visibleColumnLabels.*' => ['string', 'max:120'],
            'snapshot.rows' => ['required', 'array', 'min:1'],
            'meta' => ['nullable', 'array'],
        ]);

        $this->ensurePrintPermission($request, $validated['documentType']);

        $previewRecord = $this->documentPrintService->cacheTransientPreview($validated, $request->user());

        return response()->json([
            'message' => 'Transient document preview code generated successfully.',
            'data' => new DocumentPrintRecordResource($previewRecord),
        ], 201);
    }

    private function ensurePrintPermission(Request $request, string $documentType): void
    {
        $permission = $this->documentPrintService->permissionForDocumentType($documentType);
        $user = $request->user() ?? auth()->user();

        abort_if(!$permission, 422, 'Unsupported document print type.');
        abort_if(!$user || !$user->hasRolePermission($permission), 403, 'Unauthorized action.');
    }
}