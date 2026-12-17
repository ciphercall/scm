<?php

namespace App\Services;

use App\Models\DocumentPrintRecord;
use App\Models\GoodsReceiveNote;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

class DocumentPrintService
{
    private const PREVIEW_CACHE_DAYS = 30;

    private const DOCUMENT_PERMISSION_MAP = [
        'account_class_summary_report' => 'accClass.print',
        'account_group_summary_report' => 'accGroup.print',
        'account_ledger_name_summary_report' => 'accLedgerName.print',
        'account_sub_group_summary_report' => 'accSubGroup.print',
        'brand_summary_report' => 'brand.print',
        'category_summary_report' => 'category.print',
        'child_category_summary_report' => 'childCategory.print',
        'bank_list_summary_report' => 'bankList.print',
        'bank_ledger_summary_report' => 'bankLedger.print',
        'bank_transfer_summary_report' => 'btInfo.print',
        'company_summary_report' => 'company.print',
        'cycle_count_summary_report' => 'cycle_count.print',
        'department_summary_report' => 'department.print',
        'designation_summary_report' => 'designation.print',
        'emp_sales_group_summary_report' => 'empSalesGroup.print',
        'log_activity_summary_report' => 'logActivity.print',
        'payment_payable_summary_report' => 'ppInfo.print',
        'payable_queue_summary_report' => 'payable_queue.print',
        'payment_type_summary_report' => 'paymentType.print',
        'permissions_summary_report' => 'permissions.print',
        'payment_receive_summary_report' => 'prInfo.print',
        'payment_receive_report_summary_report' => 'prReport.print',
        'roles_summary_report' => 'roles.print',
        'journal_entry_summary_report' => 'jEntry.print',
        'chart_of_head_ledger_summary_report' => 'chartLedger.print',
        'bom_summary_report' => 'bom.print',
        'current_stock_summary_report' => 'stock.print',
        'dealer_summary_report' => 'dealer.print',
        'disposal_summary_report' => 'disposal.print',
        'grn' => 'grn.print',
        'grn_summary_report' => 'grn.print',
        'material_return_summary_report' => 'material_return.print',
        'product_summary_report' => 'product.print',
        'product_request_summary_report' => 'product_request.print',
        'production_output_summary_report' => 'production_output.print',
        'purchase_order_summary_report' => 'purchase_order.print',
        'purchase_requisition_summary_report' => 'purchase_requisition.print',
        'putaway_summary_report' => 'putaway.print',
        'qc_inspection_summary_report' => 'qc_inspection.print',
        'qc_failed_item_summary_report' => 'qc_inspection.print',
        'quantity_type_summary_report' => 'quantityType.print',
        'quarantine_summary_report' => 'quarantine.print',
        'quotation_summary_report' => 'quotation.print',
        'manual_quotation_summary_report' => 'quotation.print',
        'repair_order_summary_report' => 'repair_order.print',
        'rfq_summary_report' => 'rfq.print',
        'scrap_sale_summary_report' => 'scrap_sale.print',
        'sector_summary_report' => 'sector.print',
        'stock_issue_summary_report' => 'stock_issue.print',
        'stock_alerts_summary_report' => 'stock.print',
        'stock_ledger_summary_report' => 'stock.print',
        'stock_insights_summary_report' => 'stock.print',
        'stock_insights_all_stock_report' => 'stock.print',
        'stock_reservations_summary_report' => 'stock.print',
        'stock_transfer_summary_report' => 'stock_transfer.print',
        'stock_receive_summary_report' => 'stock_receive.print',
        'sub_category_summary_report' => 'subCategory.print',
        'supplier_invoice_summary_report' => 'supplier_invoice.print',
        'unit_summary_report' => 'unit.print',
        'user_activity_summary_report' => 'userActivity.print',
        'user_summary_report' => 'user.print',
        'vendor_return_summary_report' => 'vendor_return.print',
        'vendor_summary_report' => 'vendor.print',
        'warranty_claim_summary_report' => 'warranty_claim.print',
        'warranty_summary_report' => 'warranty.print',
        'wastage_summary_report' => 'wastage.print',
        'work_order_summary_report' => 'work_order.print',
        'zone_summary_report' => 'zone.print',

        // Financial Audit tabbed reports
        'financial_audit_ap_aging_report' => 'scm_report.print',
        'financial_audit_workflow_approvals_report' => 'scm_report.print',
        'financial_audit_invoice_payments_report' => 'scm_report.print',
        'financial_audit_purchase_cost_report' => 'scm_report.print',
        'financial_audit_three_way_match_report' => 'scm_report.print',
        'financial_audit_debit_credit_notes_report' => 'scm_report.print',
        'financial_audit_spending_analysis_report' => 'scm_report.print',

        // Production reports
        'production_bom_cost_report' => 'scm_report.print',
        'production_work_orders_report' => 'scm_report.print',
        'production_output_variance_report' => 'scm_report.print',
        'production_consumption_efficiency_report' => 'scm_report.print',
        'production_actual_cost_report' => 'scm_report.print',
        'production_control_report' => 'scm_report.print',
        // Production reports (tabbed report page)
        'production_register_report' => 'scm_report.print',
        'production_material_consumption_report' => 'scm_report.print',
        'production_material_batches_report' => 'scm_report.print',
        'production_extra_material_report' => 'scm_report.print',
        'production_labour_cost_report' => 'scm_report.print',
        'production_cost_analysis_report' => 'scm_report.print',
        'production_yield_loss_report' => 'scm_report.print',
        'production_exceptions_report' => 'scm_report.print',

        // Procurement audit reports (tabbed report page)
        'procurement_audit_requests_report' => 'scm_report.print',
        'procurement_audit_trace_report' => 'scm_report.print',
        'procurement_audit_price_report' => 'scm_report.print',
        'procurement_audit_cycle_time_report' => 'scm_report.print',
        'procurement_audit_receiving_qc_report' => 'scm_report.print',
        'procurement_audit_exceptions_report' => 'scm_report.print',

        // Vendor performance reports
        'vendor_scorecard_report' => 'scm_report.print',
        'vendor_monthly_kpi_report' => 'scm_report.print',
        'vendor_contract_compliance_report' => 'scm_report.print',
        'vendor_comparison_report' => 'scm_report.print',
        'vendor_delivery_performance_report' => 'scm_report.print',
        'vendor_response_analysis_report' => 'scm_report.print',
        'vendor_rfq_summary_report' => 'scm_report.print',

        // Inventory reports
        'inventory_stock_accuracy_report' => 'scm_report.print',
        'inventory_stock_aging_report' => 'scm_report.print',
        'inventory_abc_analysis_report' => 'scm_report.print',
        'inventory_vendor_performance_report' => 'scm_report.print',
        'inventory_transfers_report' => 'scm_report.print',
        'inventory_turnover_report' => 'scm_report.print',
        'inventory_expiry_reorder_report' => 'scm_report.print',
        'inventory_issue_return_report' => 'scm_report.print',
        'inventory_valuation_report' => 'scm_report.print',
        'inventory_quarantine_report' => 'scm_report.print',

        // Inventory Audit & Movement reports
        'inventory_audit_overview_report' => 'scm_report.print',
        'inventory_audit_movement_report' => 'scm_report.print',
        'inventory_audit_usage_report' => 'scm_report.print',
        'inventory_audit_purchase_report' => 'scm_report.print',
        'inventory_audit_stock_level_report' => 'scm_report.print',
        'inventory_audit_stock_value_report' => 'scm_report.print',
        'inventory_audit_aging_report' => 'scm_report.print',
        'inventory_audit_expiry_report' => 'scm_report.print',
        'inventory_audit_transfer_report' => 'scm_report.print',
        'inventory_audit_custody_report' => 'scm_report.print',
        'inventory_audit_quarantine_report' => 'scm_report.print',
        'inventory_audit_classification_report' => 'scm_report.print',
        'inventory_audit_exceptions_report' => 'scm_report.print',

        // Purchase order reports (tracking + purchase analysis)
        'purchase_report_po_detail' => 'scm_report.print',
        'purchase_report_po_summary' => 'scm_report.print',
        'purchase_report_po_delivery' => 'scm_report.print',
        'purchase_report_po_invoice' => 'scm_report.print',
        'purchase_report_po_exceptions' => 'scm_report.print',
        'purchase_report_by_product' => 'scm_report.print',
        'purchase_report_vendor_product' => 'scm_report.print',
        'purchase_report_history' => 'scm_report.print',
        'purchase_report_by_vendor' => 'scm_report.print',
        'purchase_report_by_sector' => 'scm_report.print',
        'purchase_report_by_company' => 'scm_report.print',
        'supplier_invoice_report_detail' => 'scm_report.print',
        'supplier_invoice_report_payment' => 'scm_report.print',
        'supplier_invoice_report_payable' => 'scm_report.print',
        'supplier_invoice_report_aging' => 'scm_report.print',
        'supplier_invoice_report_vendor_payable' => 'scm_report.print',
        'supplier_invoice_report_vendor_ledger' => 'scm_report.print',
    ];

    public function createForGrn(GoodsReceiveNote $grn, ?int $printedById = null): DocumentPrintRecord
    {
        $grn->loadMissing([
            'items.product',
            'purchaseOrder',
            'vendor',
            'company',
            'sector',
            'receivedByUser',
            'verifiedByUser',
        ]);

        $verificationCode = $this->generateVerificationCode('grn');
        $snapshot = $this->buildGrnSnapshot($grn);

        return DocumentPrintRecord::query()->create([
            'documentType' => 'grn',
            'documentLabel' => 'Goods Receipt Note',
            'documentId' => $grn->id,
            'documentNumber' => $grn->grnNo,
            'companyId' => $grn->companyId,
            'verificationCode' => $verificationCode,
            'barcodeValue' => $verificationCode,
            'barcodeFormat' => 'code128',
            'printedById' => $printedById,
            'printedAt' => now(),
            'snapshot' => $snapshot,
            'meta' => [
                'source' => 'grn',
                'futureExtensionReady' => true,
            ],
        ])->load('printedBy');
    }

    public function createForGrnSummaryReport(array $grnIds, ?int $printedById = null): DocumentPrintRecord
    {
        $orderedIds = collect($grnIds)
            ->map(fn ($id) => (int) $id)
            ->filter(fn ($id) => $id > 0)
            ->unique()
            ->values()
            ->all();

        $grns = GoodsReceiveNote::query()
            ->with([
                'purchaseOrder',
                'vendor',
                'company',
                'sector',
            ])
            ->whereIn('id', $orderedIds)
            ->get()
            ->sortBy(fn (GoodsReceiveNote $grn) => array_search($grn->id, $orderedIds, true))
            ->values();

        $verificationCode = $this->generateVerificationCode('grs');

        $record = DocumentPrintRecord::query()->create([
            'documentType' => 'grn_summary_report',
            'documentLabel' => 'Goods Receipt Note Summary Report',
            'documentId' => 0,
            'documentNumber' => $this->generateDocumentNumber('GRN-SUMMARY'),
            'companyId' => $this->resolveCompanyId($grns),
            'verificationCode' => $verificationCode,
            'barcodeValue' => $verificationCode,
            'barcodeFormat' => 'code128',
            'printedById' => $printedById,
            'printedAt' => now(),
            'snapshot' => $this->buildGrnSummarySnapshot($grns),
            'meta' => [
                'source' => 'grn_summary_report',
                'grnIds' => $orderedIds,
                'grnCount' => count($orderedIds),
                'futureExtensionReady' => true,
            ],
        ]);

        $record->forceFill([
            'documentId' => $record->id,
        ])->save();

        return $record->load('printedBy');
    }

    public function createFromSnapshot(array $payload, ?int $printedById = null): DocumentPrintRecord
    {
        $documentType = $this->normalizeDocumentType($payload['documentType'] ?? '');
        $snapshot = $this->normalizeSnapshot($payload['snapshot'] ?? []);
        $verificationCode = $this->generateVerificationCode($documentType);

        $record = DocumentPrintRecord::query()->create([
            'documentType' => $documentType,
            'documentLabel' => $payload['documentLabel'] ?? Str::headline(str_replace('_', ' ', $documentType)),
            'documentId' => 0,
            'documentNumber' => $this->generateDocumentNumber($this->normalizeDocumentNumberPrefix($payload['documentNumberPrefix'] ?? $documentType)),
            'companyId' => $payload['companyId'] ?? $this->resolveCompanyIdFromRows($snapshot['rows'] ?? []),
            'verificationCode' => $verificationCode,
            'barcodeValue' => $verificationCode,
            'barcodeFormat' => 'code128',
            'printedById' => $printedById,
            'printedAt' => now(),
            'snapshot' => $snapshot,
            'meta' => array_merge([
                'source' => $documentType,
                'futureExtensionReady' => true,
            ], (array) ($payload['meta'] ?? [])),
        ]);

        $record->forceFill([
            'documentId' => $record->id,
        ])->save();

        return $record->load('printedBy');
    }

    public function cacheTransientPreview(array $payload, ?object $printedBy = null): array
    {
        $documentType = $this->normalizeDocumentType($payload['documentType'] ?? '');
        $snapshot = $this->normalizeSnapshot($payload['snapshot'] ?? []);
        $verificationCode = $this->normalizeCode($payload['verificationCode'] ?? $payload['documentNumber'] ?? '');
        $expiresAt = now()->addDays(self::PREVIEW_CACHE_DAYS);

        $previewRecord = [
            'id' => null,
            'documentType' => $documentType,
            'documentLabel' => $payload['documentLabel'] ?? Str::headline(str_replace('_', ' ', $documentType)),
            'documentId' => data_get($payload, 'meta.sourceRecordId') ?? data_get($snapshot, 'rows.0.id'),
            'documentNumber' => $payload['documentNumber'] ?? $verificationCode,
            'companyId' => $payload['companyId'] ?? $this->resolveCompanyIdFromRows($snapshot['rows'] ?? []),
            'verificationCode' => $verificationCode,
            'barcodeValue' => $verificationCode,
            'barcodeFormat' => 'code128',
            'printedAt' => now()->toIso8601String(),
            'printedById' => data_get($printedBy, 'id'),
            'printedByName' => data_get($printedBy, 'name'),
            'snapshot' => $snapshot,
            'meta' => array_merge([
                'source' => $documentType,
                'transient' => true,
                'futureExtensionReady' => true,
                'cacheExpiresAt' => $expiresAt->toIso8601String(),
            ], (array) ($payload['meta'] ?? [])),
        ];

        Cache::put($this->previewCacheKey($verificationCode), $previewRecord, $expiresAt);

        return $previewRecord;
    }

    public function findByCode(string $code): DocumentPrintRecord|array|null
    {
        $normalizedCode = $this->normalizeCode($code);

        $record = DocumentPrintRecord::query()
            ->with('printedBy')
            ->where('verificationCode', $normalizedCode)
            ->orWhere('barcodeValue', $normalizedCode)
            ->latest('printedAt')
            ->first();

        if ($record) {
            return $record;
        }

        return Cache::get($this->previewCacheKey($normalizedCode));
    }

    public function permissionForDocumentType(string $documentType): ?string
    {
        return self::DOCUMENT_PERMISSION_MAP[$this->normalizeDocumentType($documentType)] ?? null;
    }

    private function buildGrnSnapshot(GoodsReceiveNote $grn): array
    {
        return [
            'code' => $grn->grnNo,
            'status' => $grn->status,
            'poRef' => $grn->purchaseOrder?->poNo ?? $grn->purchaseOrder?->code,
            'vendorName' => $grn->vendor?->display_name
                ?? $grn->vendor?->legal_name
                ?? $grn->vendor?->vendor_code,
            'companyName' => $grn->company?->nameEn ?? $grn->company?->name,
            'sectorName' => $grn->sector?->name,
            'grnDate' => optional($grn->grnDate)->toDateString(),
            'receivedDate' => optional($grn->grnDate)->toDateString(),
            'note' => $grn->note,
            'requiresQc' => (bool) $grn->requiresQc,
            'directPutaway' => (bool) $grn->directPutaway,
            'totalItems' => (int) ($grn->totalItems ?? 0),
            'totalReceivedQty' => (float) ($grn->totalReceivedQty ?? 0),
            'totalAcceptedQty' => (float) ($grn->totalAcceptedQty ?? 0),
            'totalRejectedQty' => (float) ($grn->totalRejectedQty ?? 0),
            'totalPendingQcQty' => (float) ($grn->totalPendingQcQty ?? 0),
            'receivedByName' => $grn->receivedByUser?->name,
            'verifiedByName' => $grn->verifiedByUser?->name,
            'items' => $grn->items
                ->map(function ($item) {
                    return [
                        'id' => $item->id,
                        'productId' => $item->productId,
                        'productName' => $item->product?->productName
                            ?? $item->product?->name
                            ?? $item->product?->productCode,
                        'orderedQty' => (float) ($item->orderedQty ?? 0),
                        'receivedQty' => (float) ($item->receivedQty ?? 0),
                        'acceptedQty' => (float) ($item->acceptedQty ?? 0),
                        'rejectedQty' => (float) ($item->rejectedQty ?? 0),
                        'pendingQcQty' => (float) ($item->pendingQcQty ?? 0),
                        'batchNo' => $item->batchNo,
                        'expiryDate' => $item->expiryDate,
                        'uom' => $item->uom,
                        'remarks' => $item->remarks,
                        'status' => $item->status,
                    ];
                })
                ->values()
                ->all(),
        ];
    }

    private function buildGrnSummarySnapshot(Collection $grns): array
    {
        $firstRecord = $grns->first();

        return [
            'reportTitle' => 'Goods Received Note (GRN) Summary Report',
            'companyName' => $firstRecord?->company?->nameEn
                ?? $firstRecord?->company?->name
                ?? 'Supply Chain',
            'generatedDate' => now()->toDateString(),
            'rowCount' => $grns->count(),
            'rows' => $grns
                ->map(fn (GoodsReceiveNote $grn) => [
                    'id' => $grn->id,
                    'code' => $grn->grnNo,
                    'poRef' => $grn->purchaseOrder?->poNo ?? $grn->purchaseOrder?->code,
                    'vendorName' => $grn->vendor?->display_name
                        ?? $grn->vendor?->legal_name
                        ?? $grn->vendor?->vendor_code,
                    'receivedDate' => optional($grn->grnDate)->toDateString(),
                    'sectorName' => $grn->sector?->name,
                    'totalItems' => (int) ($grn->totalItems ?? 0),
                    'status' => $grn->status,
                ])
                ->values()
                ->all(),
        ];
    }

    private function generateVerificationCode(string $documentType): string
    {
        $prefix = Str::upper(Str::limit($documentType, 3, ''));

        do {
            $candidate = sprintf(
                'SCM-%s-%s-%s',
                $prefix,
                now()->format('Ymd'),
                Str::upper(Str::random(8))
            );
        } while (DocumentPrintRecord::query()->where('verificationCode', $candidate)->exists());

        return $candidate;
    }

    private function generateDocumentNumber(string $prefix): string
    {
        do {
            $candidate = sprintf(
                '%s-%s-%s',
                $prefix,
                now()->format('YmdHis'),
                Str::upper(Str::random(4))
            );
        } while (DocumentPrintRecord::query()->where('documentNumber', $candidate)->exists());

        return $candidate;
    }

    private function resolveCompanyId(Collection $grns): ?int
    {
        $companyIds = $grns
            ->pluck('companyId')
            ->filter(fn ($value) => !is_null($value))
            ->unique()
            ->values();

        return $companyIds->count() === 1 ? (int) $companyIds->first() : null;
    }

    private function resolveCompanyIdFromRows(array $rows): ?int
    {
        $companyIds = collect($rows)
            ->pluck('companyId')
            ->filter(fn ($value) => !is_null($value) && $value !== '')
            ->unique()
            ->values();

        return $companyIds->count() === 1 ? (int) $companyIds->first() : null;
    }

    private function normalizeCode(string $code): string
    {
        return Str::upper(trim($code));
    }

    private function normalizeDocumentType(string $documentType): string
    {
        return Str::lower(trim($documentType));
    }

    private function normalizeSnapshot(array $snapshot): array
    {
        $rows = collect($snapshot['rows'] ?? [])
            ->map(fn ($row) => (array) $row)
            ->values()
            ->all();

        return array_merge($snapshot, [
            'generatedDate' => $snapshot['generatedDate'] ?? now()->toDateString(),
            'rowCount' => count($rows),
            'rows' => $rows,
        ]);
    }

    private function normalizeDocumentNumberPrefix(string $prefix): string
    {
        $sanitized = preg_replace('/[^A-Za-z0-9-]+/', '-', trim($prefix)) ?: 'SCM-DOC';

        return Str::upper(trim($sanitized, '-'));
    }

    private function previewCacheKey(string $code): string
    {
        return 'document-preview:' . $this->normalizeCode($code);
    }
}