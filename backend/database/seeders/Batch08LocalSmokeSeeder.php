<?php

namespace Database\Seeders;

use App\Models\Company;
use App\Models\GoodsReceiveNote;
use App\Models\GrnItem;
use App\Models\Putaway;
use App\Models\Product;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderItem;
use App\Models\QcInspection;
use App\Models\Sector;
use App\Models\Stock;
use App\Models\StockLedger;
use App\Models\SupplierInvoice;
use App\Models\User;
use App\Models\Vendor;
use App\Services\SupplierInvoiceService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class Batch08LocalSmokeSeeder extends Seeder
{
    private const VENDOR_CODE = 'VND-B08-LOCAL-001';
    private const VENDOR_PHONE = '01700000008';
    private const DRIVER_PHONE = '01700000009';
    private const PO_NO = 'PO-B08-LOCAL-001';
    private const DELIVERY_NOTE_NO = 'DLN-B08-001';
    private const VENDOR_INVOICE_NO = 'VIN-B08-001';

    public function run(): void
    {
        DB::transaction(function (): void {
            $company = Company::query()->orderBy('id')->first();
            $user = User::query()->where('email', 'admin@demo.local')->first()
                ?? User::query()->orderBy('id')->first();

            if (!$company || !$user) {
                throw new RuntimeException('Batch08LocalSmokeSeeder requires at least one company and one user.');
            }

            $vendor = Vendor::query()->updateOrCreate(
                ['vendor_code' => self::VENDOR_CODE],
                [
                    'company_id' => $company->id,
                    'legal_name' => 'Batch 08 Local Vendor Ltd.',
                    'display_name' => 'Batch 08 Local Vendor',
                    'phone' => self::VENDOR_PHONE,
                    'email' => 'batch08.local.vendor@example.test',
                    'vendor_category' => 'Local',
                    'vendor_type' => 'supplier',
                    'status' => 'active',
                    'payment_term_days' => 30,
                    'credit_limit' => 0,
                    'default_currency' => 'BDT',
                    'approval_status' => 'approved',
                    'risk_level' => 'low',
                    'search_text' => 'Batch 08 Local Vendor',
                ]
            );

            $sector = Sector::query()->updateOrCreate(
                [
                    'companyId' => $company->id,
                    'name' => 'Batch 08 Seed Sector',
                ],
                [
                    'status' => 'approved',
                    'isSalesPoint' => 0,
                    'isFarm' => 0,
                ]
            );

            $product = Product::query()->updateOrCreate(
                [
                    'companyId' => $company->id,
                    'productName' => 'Batch 08 Test Product',
                ],
                [
                    'productType' => 'material',
                    'basePrice' => 1250,
                    'crBy' => (string) $user->id,
                    'appBy' => (string) $user->id,
                    'status' => 'approved',
                ]
            );

            $purchaseOrder = PurchaseOrder::query()->updateOrCreate(
                ['poNo' => self::PO_NO],
                [
                    'vendorId' => $vendor->id,
                    'companyId' => $company->id,
                    'sectorId' => $sector->id,
                    'poDate' => now()->toDateString(),
                    'expectedDeliveryDate' => now()->addDays(7)->toDateString(),
                    'validUntil' => now()->addDays(14)->toDateString(),
                    'subtotal' => 0,
                    'taxAmount' => 0,
                    'discountAmount' => 0,
                    'discountPercent' => 0,
                    'freightCharges' => 0,
                    'otherCharges' => 0,
                    'grandTotal' => 0,
                    'currency' => 'BDT',
                    'exchangeRate' => 1,
                    'paymentTerms' => 'Net 30',
                    'paymentTermDays' => 30,
                    'deliveryTerms' => 'Local delivery',
                    'deliveryAddress' => 'Batch 08 Seed Receiving Dock',
                    'billingAddress' => 'Batch 08 Seed Accounts Desk',
                    'note' => 'Batch 08 local smoke seed',
                    'internalNote' => 'Batch 08 local smoke seed',
                    'status' => 'partially_received',
                    'createdBy' => $user->id,
                ]
            );

            $purchaseOrderItem = PurchaseOrderItem::query()->updateOrCreate(
                [
                    'poId' => $purchaseOrder->id,
                    'productId' => $product->id,
                ],
                [
                    'quantity' => 10,
                    'receivedQty' => 5,
                    'acceptedQty' => 5,
                    'rejectedQty' => 0,
                    'invoicedQty' => 0,
                    'pendingQty' => 5,
                    'uom' => 'pcs',
                    'unitPrice' => 1250,
                    'discount' => 0,
                    'discountPercent' => 0,
                    'amount' => 12500,
                    'taxRate' => 0,
                    'taxAmount' => 0,
                    'totalAmount' => 12500,
                    'remarks' => 'Batch 08 local smoke seed',
                    'status' => 'partially_received',
                ]
            );
            $purchaseOrderItem->calculateAmount();

            $grn = GoodsReceiveNote::query()->firstOrCreate(
                [
                    'poId' => $purchaseOrder->id,
                    'deliveryNoteNo' => self::DELIVERY_NOTE_NO,
                ],
                [
                    'grnNo' => GoodsReceiveNote::generateGrnNo(),
                    'vendorId' => $vendor->id,
                    'companyId' => $company->id,
                    'sectorId' => $sector->id,
                    'grnDate' => now()->toDateString(),
                    'deliveryDate' => now()->toDateString(),
                    'vehicleNo' => 'DHAKA-METRO-001',
                    'driverName' => 'Batch 08 Driver',
                    'driverPhone' => self::DRIVER_PHONE,
                    'receivingRemarks' => 'Batch 08 local smoke seed',
                    'totalItems' => 0,
                    'totalReceivedQty' => 0,
                    'totalAcceptedQty' => 0,
                    'totalRejectedQty' => 0,
                    'totalPendingQcQty' => 0,
                    'status' => 'received',
                    'requiresQc' => false,
                    'directPutaway' => false,
                    'note' => 'Batch 08 local smoke seed',
                    'createdBy' => $user->id,
                    'receivedBy' => $user->id,
                ]
            );

            GrnItem::query()->updateOrCreate(
                [
                    'grnId' => $grn->id,
                    'poItemId' => $purchaseOrderItem->id,
                ],
                [
                    'productId' => $product->id,
                    'orderedQty' => 10,
                    'previouslyReceivedQty' => 0,
                    'receivedQty' => 5,
                    'acceptedQty' => 5,
                    'rejectedQty' => 0,
                    'pendingQcQty' => 0,
                    'uom' => 'pcs',
                    'unitPrice' => 1250,
                    'totalAmount' => 6250,
                    'remarks' => 'Batch 08 local smoke seed',
                    'status' => 'received',
                ]
            );

            $this->resetWorkflowState($grn, $product, $sector);

            $grn->refresh();
            $grn->load('items');
            $grn->calculateTotals();

            $purchaseOrder->load('items');
            $purchaseOrder->update([
                'receivedPercentage' => $purchaseOrder->getReceivedPercentage(),
                'status' => 'partially_received',
            ]);
            $purchaseOrder->calculateTotals();

            $invoice = SupplierInvoice::query()
                ->where('grnId', $grn->id)
                ->where('vendorInvoiceNo', self::VENDOR_INVOICE_NO)
                ->first();

            if (!$invoice) {
                $invoice = app(SupplierInvoiceService::class)->createFromGrn(
                    $grn->fresh()->load('items'),
                    [
                        'vendorInvoiceNo' => self::VENDOR_INVOICE_NO,
                        'invoiceDate' => now()->toDateString(),
                        'dueDate' => now()->addDays(30)->toDateString(),
                        'createdBy' => $user->id,
                    ]
                );
            }

            $this->resetWorkflowState($grn->fresh(), $product, $sector);
            $grn->refresh();

            $this->command?->info(sprintf(
                'Batch 08 smoke data ready: vendor=%d sector=%d product=%d po=%d grn=%d invoice=%d',
                $vendor->id,
                $sector->id,
                $product->id,
                $purchaseOrder->id,
                $grn->id,
                $invoice->id
            ));
        });
    }

    private function resetWorkflowState(GoodsReceiveNote $grn, Product $product, Sector $sector): void
    {
        $putaways = Putaway::withTrashed()->where('grnId', $grn->id)->get();
        $putawayIds = $putaways->pluck('id')->all();
        $putawayNos = $putaways->pluck('putawayNo')->filter()->all();

        if (!empty($putawayIds)) {
            DB::table('putaway_items')->whereIn('putawayId', $putawayIds)->delete();
            Putaway::withTrashed()->whereIn('id', $putawayIds)->forceDelete();
        }

        $inspectionIds = QcInspection::withTrashed()->where('grnId', $grn->id)->pluck('id')->all();
        if (!empty($inspectionIds)) {
            DB::table('qc_warning_logs')->whereIn('inspectionId', $inspectionIds)->delete();
            DB::table('qc_inspection_details')->whereIn('inspectionId', $inspectionIds)->delete();
            QcInspection::withTrashed()->whereIn('id', $inspectionIds)->forceDelete();
        }

        if (!empty($putawayNos)) {
            StockLedger::query()->whereIn('referenceNo', $putawayNos)->delete();
        }

        Stock::query()
            ->where('companyId', $grn->companyId)
            ->where('sectorId', $sector->id)
            ->where('productId', $product->id)
            ->delete();

        GrnItem::query()->where('grnId', $grn->id)->update([
            'status' => 'received',
            'acceptedQty' => 5,
            'rejectedQty' => 0,
            'pendingQcQty' => 0,
        ]);

        $grn->update([
            'status' => 'received',
            'totalAcceptedQty' => 5,
            'totalRejectedQty' => 0,
            'totalPendingQcQty' => 0,
        ]);
    }
}