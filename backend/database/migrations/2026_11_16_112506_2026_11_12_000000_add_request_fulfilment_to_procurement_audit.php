<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Request-centric audit spine: one row per product_request_item, showing HOW the
 * request was fulfilled:
 *   - Stock Transfer  (stock_transfer_items.requestItemId / stock_transfers.requestId)
 *   - Purchase        (PR item -> RFQ/Quotation -> PO -> GRN -> QC, via the trace view)
 *   - Direct Issue / Not Fulfilled / Cancelled
 * Requests fulfilled from stock never become PR items, so they cannot appear in the
 * PR-item based trace view.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::statement('CREATE INDEX IF NOT EXISTS idx_audit_sti_request_item ON public.stock_transfer_items ("requestItemId")');
        DB::statement('CREATE INDEX IF NOT EXISTS idx_audit_sti_transfer ON public.stock_transfer_items ("transferId")');
        DB::statement('CREATE INDEX IF NOT EXISTS idx_audit_st_request ON public.stock_transfers ("requestId")');

        DB::statement(<<<'SQL'
            CREATE OR REPLACE VIEW public.audit_request_fulfilment_view AS
            SELECT
                pqi.id AS "requestItemId",
                prq.id AS "requestId",
                prq."requestNo",
                prq."requestType",
                prq."companyId",
                prq."sectorId" AS "fromSectorId",
                fs.name AS "fromSectorName",
                prq."toSectorId",
                ts.name AS "toSectorName",
                prq.created_at::date AS "requestDate",
                prq.created_at AS "requestCreatedAt",
                prq."requiredDate" AS "requestRequiredDate",
                prq.priority AS "requestPriority",
                prq.status AS "requestStatus",
                pqi.status AS "itemStatus",
                pqi."fulfillmentSource",
                COALESCE(prq."isDirectIssue", false) AS "isDirectIssue",
                COALESCE(prq."isLinkedToPr", false) AS "isLinkedToPr",
                veh."vehicleNo",
                su.name AS "requestSubmittedByName",
                prq."submittedAt" AS "requestSubmittedAt",
                au.name AS "requestApprovedByName",
                prq."approvedAt" AS "requestApprovedAt",

                pqi."productId",
                p."productName",
                p."categoryId",
                p."categoryName",
                pqi."requestedQty",
                COALESCE(pqi."approvedQty", 0) AS "approvedQty",
                COALESCE(pqi."issuedQty", 0) AS "issuedQty",
                pqi."estimatedUnitPrice" AS "requestEstPrice",
                pqi."estimatedAmount" AS "requestEstAmount",

                -- Route: stock transfer
                COALESCE(tr."transferCount", 0) AS "transferCount",
                COALESCE(tr."activeTransferCount", 0) AS "activeTransferCount",
                tr."transferNos",
                tr."transferStatuses",
                tr."transferFromSectors",
                tr."transferToSectors",
                tr."transferDispatchedBy",
                tr."transferReceivedBy",
                COALESCE(tr."transferRequestedQty", 0) AS "transferRequestedQty",
                COALESCE(tr."transferDispatchedQty", 0) AS "transferDispatchedQty",
                COALESCE(tr."transferReceivedQty", 0) AS "transferReceivedQty",
                COALESCE(tr."transferValue", 0) AS "transferValue",
                tr."firstTransferDate",
                tr."firstDispatchedAt",
                tr."firstReceivedAt",

                -- Route: purchase (PR -> PO -> GRN)
                COALESCE(pu."prItemCount", 0) AS "prItemCount",
                pu."prNos",
                pu."prStatuses",
                pu."poNos",
                pu."poStatuses",
                pu."poVendors",
                pu."grnNos",
                COALESCE(pu."prQty", 0) AS "prQty",
                COALESCE(pu."poCount", 0) AS "poCount",
                COALESCE(pu."poQty", 0) AS "poQty",
                COALESCE(pu."grnReceivedQty", 0) AS "grnReceivedQty",
                COALESCE(pu."grnAcceptedQty", 0) AS "grnAcceptedQty",
                COALESCE(pu."poAmount", 0) AS "poAmount",
                COALESCE(pu."grnAmount", 0) AS "grnAmount",
                pu."firstPrCreatedAt",
                pu."firstPrApprovedAt",
                pu."firstPoDate",
                pu."firstGrnDate",

                -- Sector flow
                pf."deliverySectors",
                pf."grnSectors",
                NULLIF(CONCAT_WS(', ', tr."transferActiveToSectors", pf."grnSectors"), '') AS "deliveredToSectors",

                -- Outcome
                CASE
                    WHEN COALESCE(tr."activeTransferCount", 0) > 0 AND COALESCE(pu."prItemCount", 0) > 0 THEN 'Transfer + Purchase'
                    WHEN COALESCE(tr."activeTransferCount", 0) > 0 THEN 'Stock Transfer'
                    WHEN COALESCE(pu."prItemCount", 0) > 0 THEN 'Purchase'
                    WHEN COALESCE(prq."isDirectIssue", false)
                         OR COALESCE(pqi."issuedQty", 0) > 0
                         OR pqi."issueId" IS NOT NULL THEN 'Direct Issue'
                    WHEN COALESCE(prq.status, '') IN ('cancelled', 'rejected') THEN 'Cancelled / Rejected'
                    ELSE 'Not Fulfilled'
                END AS "fulfilmentRoute",
                -- covered = received by transfer + received by GRN (+ issued qty when it was a direct issue)
                COALESCE(tr."transferReceivedQty", 0) + COALESCE(pu."grnReceivedQty", 0)
                    + CASE WHEN COALESCE(tr."activeTransferCount", 0) = 0 AND COALESCE(pu."prItemCount", 0) = 0
                           THEN COALESCE(pqi."issuedQty", 0) ELSE 0 END AS "coveredQty",
                pqi."requestedQty" - (
                    COALESCE(tr."transferReceivedQty", 0) + COALESCE(pu."grnReceivedQty", 0)
                    + CASE WHEN COALESCE(tr."activeTransferCount", 0) = 0 AND COALESCE(pu."prItemCount", 0) = 0
                           THEN COALESCE(pqi."issuedQty", 0) ELSE 0 END
                ) AS "gapQty",
                COALESCE(tr."transferDispatchedQty", 0) - COALESCE(tr."transferReceivedQty", 0) AS "transferInTransitQty",
                ROUND(EXTRACT(EPOCH FROM (
                    LEAST(tr."firstReceivedAt", pu."firstGrnDate"::timestamp) - prq.created_at
                )) / 86400.0, 1) AS "daysRequestToReceipt",

                -- Arrays used only for sector filters (hidden from the API output)
                ARRAY_REMOVE(ARRAY[prq."sectorId"]::bigint[], NULL) AS "requestFromSectorIds",
                ARRAY_REMOVE(ARRAY[prq."toSectorId"]::bigint[], NULL) AS "requestToSectorIds",
                ARRAY(
                    SELECT DISTINCT sid
                    FROM UNNEST(
                        ARRAY[prq."sectorId", prq."toSectorId"]::bigint[]
                        || COALESCE(tr."sectorIds", '{}'::bigint[])
                        || COALESCE(pf."sectorIds", '{}'::bigint[])
                    ) AS sid
                    WHERE sid IS NOT NULL
                ) AS "involvedSectorIds"

            FROM public.product_request_items pqi
            JOIN public.product_requests prq
                ON prq.id = pqi."requestId" AND prq.deleted_at IS NULL
            LEFT JOIN public.sectors fs ON fs.id = prq."sectorId"
            LEFT JOIN public.sectors ts ON ts.id = prq."toSectorId"
            LEFT JOIN public.users su ON su.id = prq."submittedBy"
            LEFT JOIN public.users au ON au.id = prq."approvedBy"
            LEFT JOIN public.vehicles veh ON veh.id = prq."vehicleId"
            LEFT JOIN public.products_view p ON p.id = pqi."productId"

            -- PR items created from this request item (either link direction)
            LEFT JOIN LATERAL (
                SELECT ARRAY(
                    SELECT pri.id FROM public.purchase_requisition_items pri
                    WHERE pri."requestItemId" = pqi.id
                    UNION
                    SELECT pqi."prItemId" WHERE pqi."prItemId" IS NOT NULL
                ) AS "prItemIds"
            ) lk ON TRUE

            LEFT JOIN LATERAL (
                SELECT
                    COUNT(DISTINCT st.id) AS "transferCount",
                    COUNT(DISTINCT st.id) FILTER (WHERE COALESCE(st.status, '') <> 'cancelled') AS "activeTransferCount",
                    STRING_AGG(DISTINCT st."transferNo", ', ') AS "transferNos",
                    STRING_AGG(DISTINCT st.status, ', ') AS "transferStatuses",
                    STRING_AGG(DISTINCT tfs.name, ', ') AS "transferFromSectors",
                    STRING_AGG(DISTINCT tts.name, ', ') AS "transferToSectors",
                    STRING_AGG(DISTINCT tts.name, ', ') FILTER (WHERE COALESCE(st.status, '') <> 'cancelled') AS "transferActiveToSectors",
                    STRING_AGG(DISTINCT du.name, ', ') AS "transferDispatchedBy",
                    STRING_AGG(DISTINCT ru.name, ', ') AS "transferReceivedBy",
                    SUM(sti."requestedQty") FILTER (WHERE COALESCE(st.status, '') <> 'cancelled') AS "transferRequestedQty",
                    SUM(sti."dispatchedQty") FILTER (WHERE COALESCE(st.status, '') <> 'cancelled') AS "transferDispatchedQty",
                    SUM(sti."receivedQty") FILTER (WHERE COALESCE(st.status, '') <> 'cancelled') AS "transferReceivedQty",
                    SUM(sti."totalCost") FILTER (WHERE COALESCE(st.status, '') <> 'cancelled') AS "transferValue",
                    MIN(st."transferDate") AS "firstTransferDate",
                    MIN(st."dispatchedAt") AS "firstDispatchedAt",
                    MIN(st."receivedAt") AS "firstReceivedAt",
                    ARRAY_REMOVE(
                        ARRAY_AGG(DISTINCT st."fromSectorId"::bigint) || ARRAY_AGG(DISTINCT st."toSectorId"::bigint),
                        NULL
                    ) AS "sectorIds"
                FROM public.stock_transfer_items sti
                JOIN public.stock_transfers st
                    ON st.id = sti."transferId" AND st.deleted_at IS NULL
                LEFT JOIN public.sectors tfs ON tfs.id = st."fromSectorId"
                LEFT JOIN public.sectors tts ON tts.id = st."toSectorId"
                LEFT JOIN public.users du ON du.id = st."dispatchedBy"
                LEFT JOIN public.users ru ON ru.id = st."receivedBy"
                WHERE sti."requestItemId" = pqi.id
                   OR (sti."requestItemId" IS NULL
                       AND st."requestId" = pqi."requestId"
                       AND sti."productId" = pqi."productId")
            ) tr ON TRUE

            LEFT JOIN LATERAL (
                SELECT
                    COUNT(*) AS "prItemCount",
                    STRING_AGG(DISTINCT t."prNo", ', ') AS "prNos",
                    STRING_AGG(DISTINCT t."prStatus", ', ') AS "prStatuses",
                    STRING_AGG(DISTINCT t."poNos", ', ') AS "poNos",
                    STRING_AGG(DISTINCT t."poStatuses", ', ') AS "poStatuses",
                    STRING_AGG(DISTINCT t."poVendors", ', ') AS "poVendors",
                    STRING_AGG(DISTINCT t."grnNos", ', ') AS "grnNos",
                    SUM(t."prQty") AS "prQty",
                    SUM(t."poCount") AS "poCount",
                    SUM(t."poQty") AS "poQty",
                    SUM(t."grnReceivedQty") AS "grnReceivedQty",
                    SUM(t."grnAcceptedQty") AS "grnAcceptedQty",
                    SUM(t."poAmount") AS "poAmount",
                    SUM(t."grnAmount") AS "grnAmount",
                    MIN(t."prCreatedAt") AS "firstPrCreatedAt",
                    MIN(t."prApprovedAt") AS "firstPrApprovedAt",
                    MIN(t."firstPoDate") AS "firstPoDate",
                    MIN(t."firstGrnDate") AS "firstGrnDate"
                FROM public.audit_procurement_trace_view t
                WHERE t."prItemId" = ANY(lk."prItemIds")
            ) pu ON TRUE

            LEFT JOIN LATERAL (
                SELECT
                    STRING_AGG(DISTINCT sf."deliverySectors", ', ') AS "deliverySectors",
                    STRING_AGG(DISTINCT sf."grnSectors", ', ') AS "grnSectors",
                    ARRAY_AGG(DISTINCT sid) FILTER (WHERE sid IS NOT NULL) AS "sectorIds"
                FROM public.audit_procurement_sector_flow_view sf
                LEFT JOIN LATERAL UNNEST(sf."involvedSectorIds") AS sid ON TRUE
                WHERE sf."prItemId" = ANY(lk."prItemIds")
            ) pf ON TRUE
        SQL);
    }

    public function down(): void
    {
        DB::statement('DROP VIEW IF EXISTS public.audit_request_fulfilment_view');
    }
};
