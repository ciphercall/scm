<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\DocumentPrintRecordResource;
use App\Services\DocumentPrintService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DocumentVerificationController extends Controller
{
    public function __construct(private DocumentPrintService $documentPrintService)
    {
    }

    public function show(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'code' => ['required', 'string', 'max:120'],
        ]);

        $record = $this->documentPrintService->findByCode($validated['code']);

        if (!$record) {
            return response()->json([
                'verified' => false,
                'message' => 'Document is fake',
                'requestedCode' => strtoupper(trim($validated['code'])),
            ]);
        }

        return response()->json([
            'verified' => true,
            'message' => 'The document is verified',
            'data' => new DocumentPrintRecordResource($record),
        ]);
    }
}