<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\GoodsReceiveNote;
use App\Models\PurchaseOrder;
use App\Models\QcInspection;
use App\Models\Vendor;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class PublicVendorWorkflowController extends Controller
{
    /**
     * Public, no-auth, vendor-wise workflow view.
     *
     * For each vendor, returns three buckets — poDetails / qcDetails / grnDetails —
     * built as a funnel (a PO only ever lands in ONE bucket, its furthest stage):
     *
     *   1. grnDetails -> PO's GRN status is completed/received, and the PO
     *      (or its GRN, for chunked GRNs) has no supplier invoice yet.
     *   2. qcDetails  -> PO's QC status is pending/completed, PO not already
     *      covered by a GRN-stage record above, and not invoiced.
     *   3. poDetails  -> PO status is approved, PO not already covered by a
     *      GRN- or QC-stage record above, and not invoiced.
     *
     * Adjust the status strings below (`completed`, `received`, `pending`,
     * `approved`) if your actual enum values differ.
     */
    private const CORS_HEADERS = [
        'Access-Control-Allow-Origin' => '*',
        'Access-Control-Allow-Methods' => 'GET, OPTIONS',
        'Access-Control-Allow-Headers' => 'Content-Type, Accept, X-Requested-With',
    ];

    public function index(Request $request): JsonResponse|Response
    {
        if ($request->getMethod() === 'OPTIONS') {
            return response(null, 204)->withHeaders(self::CORS_HEADERS);
        }

        $vendorQuery = Vendor::query()->where('status', 'active');

        if ($request->filled('vendorId')) {
            $vendorQuery->where('id', (int) $request->input('vendorId'));
        }

        if ($request->filled('companyId')) {
            $vendorQuery->where('company_id', (int) $request->input('companyId'));
        }

        $vendors = $vendorQuery
            ->select(['id', 'company_id', 'vendor_code', 'legal_name', 'display_name', 'phone', 'email'])
            ->orderBy('vendor_code')
            ->get();

        $vendorIds = $vendors->pluck('id')->all();

        if (empty($vendorIds)) {
            return response()->json(['message' => 'Success!', 'data' => []])->withHeaders(self::CORS_HEADERS);
        }

        /* ================= GRN bucket (furthest stage, checked first) ================= */

        $grns = GoodsReceiveNote::query()
            ->select([
                'id', 'grnNo', 'poId', 'vendorId', 'companyId', 'sectorId', 'grnDate',
                'totalItems', 'totalReceivedQty', 'totalAcceptedQty', 'totalRejectedQty',
                'totalPendingQcQty', 'status', 'requiresQc', 'created_at',
            ])
            ->whereIn('vendorId', $vendorIds)
            ->whereIn('status', ['completed', 'received'])
            ->whereDoesntHave('supplierInvoices')
            ->whereDoesntHave('supplierInvoicesViaPivot')
            ->whereDoesntHave('purchaseOrder.supplierInvoices')
            ->with([
                'purchaseOrder:id,poNo,status,poDate,expectedDeliveryDate,grandTotal,currency,vendorId',
                'sector:id,name',
                'company:id,nameEn,nameBn',
                'items.product:id,productId,productName',
                'items.unit:id,name',
            ])
            ->orderByDesc('grnDate')
            ->get();

        $grnPoIds = $grns->pluck('poId')->unique()->filter()->all();

        /* ================= QC bucket ================= */

        $qcInspections = QcInspection::query()
            ->select([
                'id', 'inspectionNo', 'poId', 'poItemId', 'grnId', 'grnItemId', 'productId',
                'companyId', 'sectorId', 'receivedQty', 'passedQty', 'failedQty', 'pendingQty',
                'inspectedQty', 'batchNo', 'lotNo', 'status', 'result', 'inspectedAt', 'approvedAt', 'created_at',
            ])
            ->whereIn('status', ['pending', 'completed'])
            ->whereHas('purchaseOrder', fn ($q) => $q->whereIn('vendorId', $vendorIds))
            ->when(!empty($grnPoIds), fn ($q) => $q->whereNotIn('poId', $grnPoIds))
            ->whereDoesntHave('purchaseOrder.supplierInvoices')
            ->with([
                'purchaseOrder:id,poNo,status,poDate,expectedDeliveryDate,grandTotal,currency,vendorId',
                'product:id,productId,productName',
                'unit:id,name',
            ])
            ->orderByDesc('created_at')
            ->get();

        $qcPoIds = $qcInspections->pluck('poId')->unique()->filter()->all();

        /* ================= PO bucket ================= */

        $excludedPoIds = array_values(array_unique(array_merge($grnPoIds, $qcPoIds)));

        $purchaseOrders = PurchaseOrder::query()
            ->select([
                'id', 'poNo', 'vendorId', 'companyId', 'sectorId', 'status', 'poDate',
                'expectedDeliveryDate', 'grandTotal', 'currency', 'approvedAt', 'created_at',
            ])
            ->whereIn('vendorId', $vendorIds)
            ->where('status', 'approved')
            ->when(!empty($excludedPoIds), fn ($q) => $q->whereNotIn('id', $excludedPoIds))
            ->whereDoesntHave('supplierInvoices')
            ->with([
                'sector:id,name',
                'company:id,nameEn,nameBn',
                'items.product:id,productId,productName',
                'items.unit:id,name',
            ])
            ->orderByDesc('approvedAt')
            ->get();

        /* ================= Group by vendor & assemble ================= */

        $grnByVendor = $grns->groupBy('vendorId');
        $qcByVendor = $qcInspections->groupBy(fn ($qc) => $qc->purchaseOrder?->vendorId);
        $poByVendor = $purchaseOrders->groupBy('vendorId');

        $data = $vendors->map(function (Vendor $vendor) use ($grnByVendor, $qcByVendor, $poByVendor) {
            $poDetails = ($poByVendor->get($vendor->id) ?? collect())->values();
            $qcDetails = ($qcByVendor->get($vendor->id) ?? collect())->values();
            $grnDetails = ($grnByVendor->get($vendor->id) ?? collect())->values();

            return [
                'vendor' => [
                    'id' => $vendor->id,
                    'vendorCode' => $vendor->vendor_code,
                    'displayName' => $vendor->display_name,
                    'legalName' => $vendor->legal_name,
                    'phone' => $vendor->phone,
                    'email' => $vendor->email,
                ],
                'poCount' => $poDetails->count(),
                'qcCount' => $qcDetails->count(),
                'grnCount' => $grnDetails->count(),
                'poDetails' => $poDetails,
                'qcDetails' => $qcDetails,
                'grnDetails' => $grnDetails,
            ];
        })
            // Drop vendors with nothing pending in any bucket
            ->filter(fn ($row) => $row['poCount'] + $row['qcCount'] + $row['grnCount'] > 0)
            ->values();

        return response()->json(['message' => 'Success!', 'data' => $data])
            ->withHeaders(self::CORS_HEADERS);
    }
}