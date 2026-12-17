<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement("DROP VIEW IF EXISTS inventory_quarantine_disposition_view");

        DB::statement("
            CREATE VIEW inventory_quarantine_disposition_view AS
            SELECT
                -- 1. BASE QUARANTINE ENTRY & ITEM DETAILS
                qe.id AS \"quarantineEntryId\",
                qe.\"entryNo\" AS \"quarantineEntryNo\",
                qe.\"companyId\",
                c.\"nameEn\" AS \"companyName\",
                qe.\"sectorId\",
                qe.\"quarantineSectorId\",
                qe.\"entryDate\" AS \"quarantineDate\",
                qe.source AS \"quarantineSource\",
                qe.\"sourceType\",
                qe.\"sourceId\",
                qe.\"sourceReference\" AS \"quarantineSourceRef\",
                qe.reason AS \"quarantineReason\",
                qe.status AS \"quarantineStatus\",
                qe.\"reviewedBy\" AS \"quarantineReviewedBy\",
                qe.\"reviewedAt\" AS \"quarantineReviewedAt\",

                qi.id AS \"quarantineItemId\",
                qi.\"stockId\" AS \"quarantineStockId\",
                qi.condition AS \"quarantineCondition\",
                qi.decision AS \"quarantineDecision\",
                qi.\"decisionQty\" AS \"quarantineDecisionQty\",
                qi.\"decisionRemarks\" AS \"quarantineDecisionRemarks\",
                qi.\"decidedBy\" AS \"quarantineDecidedBy\",
                qi.\"decidedAt\" AS \"quarantineDecidedAt\",

                -- Product Information
                p.id AS \"productId\",
                p.\"productId\" AS \"productCode\",
                p.\"productName\",
                p.\"categoryId\",
                p.\"categoryName\",
                p.\"subCategoryId\",
                p.\"subCategoryName\",
                p.\"childCategoryId\",
                p.\"childCategoryName\",
                p.\"brandId\",
                p.\"brandName\",
                p.\"unitName\" AS \"productUnit\",

                -- Item Batch & Serial Tracking
                COALESCE(qi.\"batchNo\", wi.\"batchNo\", roi.\"batchNo\", ssi.\"batchNo\", vri.\"batchNo\", warr.\"batchNo\") AS \"batchNo\",
                COALESCE(qi.\"lotNo\", wi.\"lotNo\", vri.\"lotNo\", wci.\"lotNo\") AS \"lotNo\",
                COALESCE(qi.\"serialNo\", roi.\"serialNo\", vri.\"serialNo\", warr.\"serialNo\", wci.\"serialNo\") AS \"serialNo\",
                COALESCE(qi.\"expiryDate\", wi.\"expiryDate\") AS \"expiryDate\",

                -- Quantities & Costs
                qi.quantity AS \"quarantineQty\",
                qi.\"unitCost\" AS \"quarantineUnitCost\",
                qi.\"totalCost\" AS \"quarantineTotalCost\",

                -- Quarantine Returns
                qri.id AS \"quarantineReturnItemId\",
                qri.\"returnQty\" AS \"quarantineReturnQty\",
                qri.\"returnSectorId\" AS \"quarantineReturnSectorId\",
                qri.\"returnDestination\" AS \"quarantineReturnDestination\",
                qri.\"stockCondition\" AS \"quarantineReturnStockCondition\",
                qri.\"returnedBy\" AS \"quarantineReturnedBy\",
                qri.\"returnedAt\" AS \"quarantineReturnedAt\",

                -- 2. REPAIR ORDERS & RETURNS
                ro.id AS \"repairOrderId\",
                ro.\"repairNo\",
                ro.\"repairDate\",
                ro.\"repairType\",
                ro.\"repairVendorId\",
                ro.status AS \"repairStatus\",
                ro.\"estimatedCost\" AS \"repairEstCost\",
                ro.\"actualCost\" AS \"repairActualCost\",
                ro.\"approvedBy\" AS \"repairApprovedBy\",
                ro.\"completedBy\" AS \"repairCompletedBy\",

                roi.id AS \"repairOrderItemId\",
                roi.quantity AS \"repairQty\",
                roi.\"repairOutcome\",
                roi.\"repairedQty\",
                roi.\"failedQty\",
                roi.\"estimatedRepairCost\",
                roi.\"actualRepairCost\",
                roi.\"repairNotes\",

                rri.id AS \"repairReturnItemId\",
                rri.\"returnQty\" AS \"repairReturnQty\",
                rri.\"returnSectorId\" AS \"repairReturnSectorId\",
                rri.\"returnDestination\" AS \"repairReturnDestination\",
                rri.\"stockCondition\" AS \"repairReturnStockCondition\",

                -- 3. WASTAGE DETAILS & RETURNS
                w.id AS \"wastageId\",
                w.\"wastageNo\",
                w.\"wastageDate\",
                w.\"wastageType\",
                w.reason AS \"wastageReason\",
                w.\"referenceType\" AS \"wastageRefType\",
                w.\"referenceId\" AS \"wastageRefId\",
                w.\"responsibleUserId\" AS \"wastageResponsibleUser\",
                w.\"departmentId\" AS \"wastageDepartmentId\",
                w.status AS \"wastageStatus\",

                wi.id AS \"wastageItemId\",
                wi.quantity AS \"wastageQty\",
                wi.\"unitCost\" AS \"wastageUnitCost\",
                wi.\"totalCost\" AS \"wastageTotalCost\",
                wi.condition AS \"wastageCondition\",

                wri.id AS \"wastageReturnItemId\",
                wri.\"returnQty\" AS \"wastageReturnQty\",
                wri.\"returnSectorId\" AS \"wastageReturnSectorId\",
                wri.\"stockCondition\" AS \"wastageReturnStockCondition\",

                -- 4. DISPOSALS & CERTIFICATES
                d.id AS \"disposalId\",
                d.\"disposalNo\",
                d.\"disposalDate\",
                d.\"disposalMethod\",
                d.\"disposedTo\",
                d.\"disposedToContact\",
                d.\"invoiceNo\" AS \"disposalInvoiceNo\",
                d.status AS \"disposalStatus\",

                di.id AS \"disposalItemId\",
                di.quantity AS \"disposalQty\",
                di.\"bookValue\" AS \"disposalBookValue\",
                di.\"recoveryValue\" AS \"disposalRecoveryValue\",

                dc.id AS \"disposalCertificateId\",
                dc.\"certificateNo\" AS \"disposalCertNo\",
                dc.\"certificateDate\" AS \"disposalCertDate\",
                dc.\"witnessName\" AS \"disposalWitnessName\",
                dc.\"witnessDesignation\" AS \"disposalWitnessDesignation\",

                -- 5. SCRAP SALES
                ss.id AS \"scrapSaleId\",
                ss.\"saleNo\" AS \"scrapSaleNo\",
                ss.\"buyerId\" AS \"scrapBuyerId\",
                ss.\"buyerName\" AS \"scrapBuyerName\",
                ss.\"buyerContact\" AS \"scrapBuyerContact\",
                ss.\"saleDate\" AS \"scrapSaleDate\",
                ss.\"paymentStatus\" AS \"scrapPaymentStatus\",
                ss.status AS \"scrapSaleStatus\",
                ss.\"totalAmount\" AS \"scrapTotalAmount\",
                ss.\"receivedAmount\" AS \"scrapReceivedAmount\",

                ssi.id AS \"scrapSaleItemId\",
                ssi.quantity AS \"scrapSaleQty\",
                ssi.\"unitPrice\" AS \"scrapUnitPrice\",
                ssi.\"totalAmount\" AS \"scrapItemTotalAmount\",

                -- 6. VENDOR RETURNS (Linked via QC Inspection ID)
                vr.id AS \"vendorReturnId\",
                vr.\"returnNo\" AS \"vendorReturnNo\",
                vr.\"vendorId\",
                vr.\"poId\" AS \"vendorReturnPoId\",
                vr.\"grnId\" AS \"vendorReturnGrnId\",
                vr.\"qcInspectionId\",
                vr.\"returnDate\" AS \"vendorReturnDate\",
                vr.\"returnReason\" AS \"vendorReturnReason\",
                vr.status AS \"vendorReturnStatus\",
                vr.\"expectedResolution\" AS \"vendorExpectedResolution\",
                vr.\"actualResolution\" AS \"vendorActualResolution\",
                vr.\"shipmentMethod\",
                vr.\"trackingNo\" AS \"vendorReturnTrackingNo\",

                vri.id AS \"vendorReturnItemId\",
                vri.quantity AS \"vendorReturnQty\",
                vri.\"unitPrice\" AS \"vendorReturnUnitPrice\",
                vri.\"totalValue\" AS \"vendorReturnTotalValue\",
                vri.\"defectDescription\" AS \"vendorDefectDescription\",
                vri.status AS \"vendorReturnItemStatus\",

                -- 7. WARRANTIES, CLAIMS, REPLACEMENTS & RETURNS
                warr.id AS \"warrantyId\",
                warr.\"purchaseDate\" AS \"warrantyPurchaseDate\",
                warr.\"warrantyStartDate\",
                warr.\"warrantyEndDate\",
                warr.\"warrantyMonths\",
                warr.\"warrantyType\",
                warr.status AS \"warrantyStatus\",

                wc.id AS \"warrantyClaimId\",
                wc.\"claimNo\" AS \"warrantyClaimNo\",
                wc.\"claimDate\" AS \"warrantyClaimDate\",
                wc.\"issueTitle\" AS \"warrantyIssueTitle\",
                wc.\"claimType\" AS \"warrantyClaimType\",
                wc.status AS \"warrantyClaimStatus\",
                wc.\"vendorTicketNo\",
                wc.\"claimAmount\" AS \"warrantyClaimAmount\",
                wc.\"approvedAmount\" AS \"warrantyApprovedAmount\",
                wc.resolution AS \"warrantyClaimResolution\",

                wci.id AS \"warrantyClaimItemId\",
                wci.qty AS \"warrantyClaimQty\",

                wcri.id AS \"warrantyClaimReturnItemId\",
                wcri.\"returnQty\" AS \"warrantyClaimReturnQty\",
                wcri.\"returnSectorId\" AS \"warrantyClaimReturnSectorId\",
                wcri.\"returnDestination\" AS \"warrantyClaimReturnDestination\",

                wr.id AS \"warrantyReplacementId\",
                wr.\"replacementNo\" AS \"warrantyReplacementNo\",
                wr.\"replacementProductId\",
                wr.\"replacementSerialNo\",
                wr.\"replacementBatchNo\",
                wr.\"replacementDate\" AS \"warrantyReplacementDate\",
                wr.status AS \"warrantyReplacementStatus\"

            FROM quarantine_entries qe
            JOIN quarantine_items qi ON qi.\"quarantineEntryId\" = qe.id
            LEFT JOIN products_view p ON p.id = qi.\"productId\"
            LEFT JOIN companies c ON c.id = qe.\"companyId\"
            LEFT JOIN quarantine_return_items qri ON qri.\"quarantineItemId\" = qi.id
            LEFT JOIN repair_order_items roi ON roi.\"quarantineItemId\" = qi.id
            LEFT JOIN repair_orders ro ON ro.id = roi.\"repairOrderId\"
            LEFT JOIN repair_return_items rri ON rri.\"repairOrderItemId\" = roi.id
            LEFT JOIN vendor_returns vr ON vr.\"qcInspectionId\" = qe.\"sourceId\"
            LEFT JOIN vendor_return_items vri ON vri.\"returnId\" = vr.id AND vri.\"productId\" = qi.\"productId\"
            LEFT JOIN scrap_sales ss ON ss.\"quarantineEntryId\" = qe.id
            LEFT JOIN scrap_sale_items ssi ON ssi.\"scrapSaleId\" = ss.id AND ssi.\"productId\" = qi.\"productId\"
            LEFT JOIN wastages w ON (w.\"referenceType\" = 'quarantine' AND w.\"referenceId\" = qe.id)
            LEFT JOIN wastage_items wi ON wi.\"wastageId\" = w.id AND wi.\"productId\" = qi.\"productId\"
            LEFT JOIN wastage_return_items wri ON wri.\"wastageItemId\" = wi.id
            LEFT JOIN disposals d ON d.\"wastageId\" = w.id
            LEFT JOIN disposal_items di ON di.\"disposalId\" = d.id AND di.\"productId\" = qi.\"productId\"
            LEFT JOIN disposal_certificates dc ON dc.\"disposalId\" = d.id
            LEFT JOIN warranty_claim_items wci ON wci.\"productId\" = qi.\"productId\" AND wci.\"stockId\" = qi.\"stockId\"
            LEFT JOIN warranty_claims wc ON wc.id = wci.\"warrantyClaimId\"
            LEFT JOIN warranties warr ON warr.id = wc.\"warrantyId\"
            LEFT JOIN warranty_claim_return_items wcri ON wcri.\"warrantyClaimItemId\" = wci.id
            LEFT JOIN warranty_replacements wr ON wr.\"warrantyClaimId\" = wc.id
            WHERE qe.deleted_at IS NULL
        ");
    }

    public function down(): void
    {
        DB::statement("DROP VIEW IF EXISTS inventory_quarantine_disposition_view");
    }
};