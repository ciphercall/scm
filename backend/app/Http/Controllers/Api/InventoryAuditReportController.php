<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Traits\SectorFilter;
use App\Services\Reports\InventoryAuditReportService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Carbon\Carbon;

class InventoryAuditReportController extends Controller
{
    use SectorFilter;
    public function __invoke(
        Request $request,
        string $tab,
        InventoryAuditReportService $service
    ) {
        abort_unless(
            in_array(
                $tab,
                InventoryAuditReportService::TABS,
                true
            ),
            404
        );

        

        $filters = $request->validate([
            'companyId' => [
                'nullable',
                'integer',
                'min:1',
                'exists:companies,id'
            ],

            'sectorId' => [
            'nullable',
            'integer',
            'min:1',
            $request->filled('companyId')
                ? Rule::exists('sectors', 'id')->where('companyId', $request->input('companyId'))
                : Rule::exists('sectors', 'id'),
        ],

            'categoryId' => [
                'nullable', 'integer', 'min:1'
            ],

            'subCategoryId' => [
                'nullable', 'integer', 'min:1'
            ],

            'productId' => [
                'nullable', 'integer', 'min:1'
            ],

            'unitId' => [
                'nullable', 'integer', 'min:1'
            ],

            'group' => [
                'nullable',
                Rule::in([
                    'all',
                    'consumables',
                    'assets',
                    'raw'
                ])
            ],

            'fromDate' => [
                'required',
                'date_format:Y-m-d'
            ],

            'toDate' => [
                'required',
                'date_format:Y-m-d',
                'after_or_equal:fromDate',
                'before_or_equal:today'
            ],

            'status' => [
                'nullable', 'string', 'max:40'
            ],

            'expiryDays' => [
                'nullable', 'integer', 'in:30,60,90'
            ],

            'rankBy' => [
                'nullable', 'in:value,frequency,quantity'
            ],

            'usageFilter' => ['nullable', Rule::in(['used', 'unused'])],

            'activityFilter' => ['nullable', Rule::in([
                'idle_in_period','active','dead_candidate','expired',
                'expiring','review_history','no_warehouse_stock',
            ])],
        ]);

        $fromDate = Carbon::parse(
            $filters['fromDate']
        );

        $toDate = Carbon::parse(
            $filters['toDate']
        );

        abort_if(
            $fromDate->diffInDays($toDate) > 366,
            422,
            'Select a period of at most 367 days.'
        );

        $user = $request->user();
        if ($tab === 'stock_value') {
            // Match StockLedgerController's authenticated company/sector scope.
            if (is_numeric($user?->companyId)) {
                $filters['companyId'] = (int) $user->companyId;
                $request->merge(['companyId' => $filters['companyId']]);
            }
            $filters['effectiveSectorIds'] = $this->resolveEffectiveSectorIdsFromRequest($request);
        }
        $canSeePrice = (bool) ($user?->isSuperAdmin || $user?->isAdmin || $user?->can('scm_report.price'));
        $data = $service->generate($tab, $filters, $canSeePrice);
        $data['canSeePrice'] = $canSeePrice;

        return response()->json([
            'success' => true,
            'message' => 'Inventory audit report generated successfully.',
            'data'    => $data,
        ]);
    }
}