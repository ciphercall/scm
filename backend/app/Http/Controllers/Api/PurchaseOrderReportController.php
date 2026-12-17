<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\PurchaseOrderReportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PurchaseOrderReportController extends Controller
{
    public function __construct(private PurchaseOrderReportService $service) {}

    public function index(Request $request, string $tab): JsonResponse
    {
        abort_unless(array_key_exists($tab, PurchaseOrderReportService::TABS), 404);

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
        abort_unless(array_key_exists($field, PurchaseOrderReportService::OPTION_SOURCES), 404);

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
            'categoryId'    => ['nullable', 'integer'],
            'poNo'          => ['nullable', 'string', 'max:50'],
            'prNo'          => ['nullable', 'string', 'max:50'],
            'requestNo'     => ['nullable', 'string', 'max:50'],
            'grnNo'         => ['nullable', 'string', 'max:50'],
            'invoiceNo'     => ['nullable', 'string', 'max:50'],
            'vendor'        => ['nullable', 'string', 'max:100'],
            'productIds'    => ['nullable', 'string', 'max:5000'],
            'status'        => ['nullable', 'string', 'max:50'],
            'purchaseType'  => ['nullable', 'string', 'max:30'],
            'deliveryState' => ['nullable', 'string', 'max:40'],
            'severity'      => ['nullable', Rule::in(['high', 'medium', 'low'])],
            'exceptionCode' => ['nullable', 'string', 'max:60'],
            'poStage'       => ['nullable', 'string', 'max:40'],
            'concern'       => ['nullable', 'string', 'max:100'],
            'rankBy'        => ['nullable', Rule::in(['amount', 'qty', 'orders'])],
            'dateFrom'      => ['nullable', 'date'],
            'dateTo'        => ['nullable', 'date', 'after_or_equal:dateFrom'],
            'per_page'      => ['nullable', 'integer', 'min:1', 'max:5000'],
        ]);
    }

    /** Hook into your existing sector scoping; null = unrestricted. */
    private function sectorScope(Request $request): ?array
    {
        $user = $request->user();
        return ($user && method_exists($user, 'resolveAccessibleSectorIds'))
            ? $user->resolveAccessibleSectorIds()
            : null;
    }
}

