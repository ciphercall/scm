<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\SupplierInvoiceReportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SupplierInvoiceReportController extends Controller
{
    public function __construct(private SupplierInvoiceReportService $service) {}

    public function index(Request $request, string $tab): JsonResponse
    {
        abort_unless(array_key_exists($tab, SupplierInvoiceReportService::TABS), 404);

        $f      = $this->validated($request);
        $result = $this->service->report($tab, $f, $this->sectorScope($request));

        return response()->json([
            'success' => true,
            'data'    => [
                'rows'    => $result['rows'],
                'summary' => (object) [],
                'filters' => $f,
            ],
        ]);
    }

    public function options(Request $request, string $field): JsonResponse
    {
        abort_unless(array_key_exists($field, SupplierInvoiceReportService::OPTION_SOURCES), 404);

        return response()->json([
            'success' => true,
            'data'    => $this->service->options($field, $this->sectorScope($request)),
        ]);
    }

    private function validated(Request $request): array
    {
        return $request->validate([
            'companyId'     => ['nullable', 'integer'],
            'sectorId'      => ['nullable', 'integer'],
            'invoiceNo'     => ['nullable', 'string', 'max:50'],
            'poNo'          => ['nullable', 'string', 'max:50'],
            'grnNo'         => ['nullable', 'string', 'max:50'],
            'vendor'        => ['nullable', 'string', 'max:100'],
            'status'        => ['nullable', 'string', 'max:50'],
            'paymentState'  => ['nullable', 'string', 'max:30'],
            'dueState'      => ['nullable', 'string', 'max:30'],
            'dateFrom'      => ['nullable', 'date'],
            'dateTo'        => ['nullable', 'date', 'after_or_equal:dateFrom'],
            'per_page'      => ['nullable', 'integer', 'min:1', 'max:5000'],
        ]);
    }

    /** null = unrestricted. */
    private function sectorScope(Request $request): ?array
    {
        $user = $request->user();
        return ($user && method_exists($user, 'resolveAccessibleSectorIds'))
            ? $user->resolveAccessibleSectorIds()
            : null;
    }
}