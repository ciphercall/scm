<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\ProcurementAuditReportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ProcurementAuditReportController extends Controller
{
    public function __construct(private ProcurementAuditReportService $service) {}

    public function index(Request $request, string $tab): JsonResponse
    {
        abort_unless(array_key_exists($tab, ProcurementAuditReportService::TABS), 404);

        $f     = $this->validated($request);
        $scope = $this->sectorScope($request);

        $result = $this->service->report($tab, $f, $scope);

        return response()->json([
            'success' => true,
            'data'    => [
                'rows'    => $result['rows'],
                'summary' => $this->service->summary($f, $scope), // drop if the form doesn't use it
                'filters' => $f,
            ],
        ]);
    }

    public function trail(int $prId): JsonResponse
    {
        $data = $this->service->trail($prId);
        if (!$data) {
            return response()->json(['success' => false, 'message' => 'Purchase requisition not found'], 404);
        }
        return response()->json(['success' => true, 'data' => $data]);
    }

    private function validated(Request $request): array
    {
        return $request->validate([
            'companyId'           => ['nullable', 'integer'],
            'sectorId'            => ['nullable', 'integer'],
            'requestFromSectorId' => ['nullable', 'integer'],
            'requestToSectorId'   => ['nullable', 'integer'],
            'deliverySectorId'    => ['nullable', 'integer'],
            'grnSectorId'         => ['nullable', 'integer'],
            'prId'                => ['nullable', 'integer'],
            'categoryId'          => ['nullable', 'integer'],
            'prNo'                => ['nullable', 'string', 'max:50'],
            'requestNo'           => ['nullable', 'string', 'max:50'],
            'poNo'                => ['nullable', 'string', 'max:50'],
            'grnNo'               => ['nullable', 'string', 'max:50'],
            'vendor'              => ['nullable', 'string', 'max:100'],
            'transferNo'          => ['nullable', 'string', 'max:50'],
            'fulfilmentRoute'     => ['nullable', 'string', 'max:40'],
            'product'             => ['nullable', 'string', 'max:100'],
            'productIds'          => ['nullable', 'string', 'max:5000'],
            'status'              => ['nullable', 'string', 'max:50'],
            'severity'            => ['nullable', Rule::in(['high', 'medium', 'low'])],
            'exceptionCode'       => ['nullable', 'string', 'max:60'],
            'exceptionOnly'       => ['nullable', 'boolean'],
            'dateFrom'            => ['nullable', 'date'],
            'dateTo'              => ['nullable', 'date', 'after_or_equal:dateFrom'],
            'per_page'            => ['nullable', 'integer', 'min:1', 'max:5000'],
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
