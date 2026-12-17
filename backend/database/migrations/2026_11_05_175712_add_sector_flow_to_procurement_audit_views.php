<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('CREATE INDEX IF NOT EXISTS idx_audit_pods_po_item ON public.po_delivery_schedules ("poItemId")');

        // One row per PR item: every sector that touches it, as names + id arrays
        DB::statement(<<<'SQL'
            CREATE OR REPLACE VIEW public.audit_procurement_sector_flow_view AS
            SELECT
                pri.id AS "prItemId",
                rq."requestFromSectors",
                rq."requestToSectors",
                dl."deliverySectors",
                dl."poSectors",
                gr."grnSectors",
                COALESCE(rq."requestFromSectorIds", '{}'::bigint[]) AS "requestFromSectorIds",
                COALESCE(rq."requestToSectorIds", '{}'::bigint[]) AS "requestToSectorIds",
                COALESCE(dl."deliverySectorIds", '{}'::bigint[]) AS "deliverySectorIds",
                COALESCE(gr."grnSectorIds", '{}'::bigint[]) AS "grnSectorIds",
                ARRAY(
                    SELECT DISTINCT sid
                    FROM UNNEST(
                        ARRAY[pr."sectorId"]::bigint[]
                        || COALESCE(rq."requestFromSectorIds", '{}'::bigint[])
                        || COALESCE(rq."requestToSectorIds", '{}'::bigint[])
                        || COALESCE(dl."deliverySectorIds", '{}'::bigint[])
                        || COALESCE(dl."poSectorIds", '{}'::bigint[])
                        || COALESCE(gr."grnSectorIds", '{}'::bigint[])
                    ) AS sid
                    WHERE sid IS NOT NULL
                ) AS "involvedSectorIds"
            FROM public.purchase_requisition_items pri
            JOIN public.purchase_requisitions pr
                ON pr.id = pri."prId" AND pr.deleted_at IS NULL

            LEFT JOIN LATERAL (
                SELECT
                    STRING_AGG(DISTINCT sf.name, ', ') AS "requestFromSectors",
                    STRING_AGG(DISTINCT st.name, ', ') AS "requestToSectors",
                    ARRAY_AGG(DISTINCT prq."sectorId"::bigint)
                        FILTER (WHERE prq."sectorId" IS NOT NULL) AS "requestFromSectorIds",
                    ARRAY_AGG(DISTINCT prq."toSectorId"::bigint)
                        FILTER (WHERE prq."toSectorId" IS NOT NULL) AS "requestToSectorIds"
                FROM public.product_request_items pqi
                JOIN public.product_requests prq
                    ON prq.id = pqi."requestId" AND prq.deleted_at IS NULL
                LEFT JOIN public.sectors sf ON sf.id = prq."sectorId"
                LEFT JOIN public.sectors st ON st.id = prq."toSectorId"
                WHERE pqi."prItemId" = pri.id OR pqi.id = pri."requestItemId"
            ) rq ON TRUE

            LEFT JOIN LATERAL (
                SELECT
                    STRING_AGG(DISTINCT dsec.name, ', ') AS "deliverySectors",
                    STRING_AGG(DISTINCT psec.name, ', ') AS "poSectors",
                    ARRAY_AGG(DISTINCT ds."sectorId"::bigint)
                        FILTER (WHERE ds."sectorId" IS NOT NULL) AS "deliverySectorIds",
                    ARRAY_AGG(DISTINCT po."sectorId"::bigint)
                        FILTER (WHERE po."sectorId" IS NOT NULL) AS "poSectorIds"
                FROM public.purchase_order_items poi
                JOIN public.purchase_orders po
                    ON po.id = poi."poId" AND po.deleted_at IS NULL
                   AND COALESCE(po.status, '') <> 'cancelled'
                LEFT JOIN public.po_delivery_schedules ds ON ds."poItemId" = poi.id
                LEFT JOIN public.sectors dsec ON dsec.id = ds."sectorId"
                LEFT JOIN public.sectors psec ON psec.id = po."sectorId"
                WHERE poi."prItemId" = pri.id
            ) dl ON TRUE

            LEFT JOIN LATERAL (
                SELECT
                    STRING_AGG(DISTINCT gsec.name, ', ') AS "grnSectors",
                    ARRAY_AGG(DISTINCT g."sectorId"::bigint)
                        FILTER (WHERE g."sectorId" IS NOT NULL) AS "grnSectorIds"
                FROM public.purchase_order_items poi
                JOIN public.grn_items gi ON gi."poItemId" = poi.id
                JOIN public.goods_receive_notes g
                    ON g.id = gi."grnId" AND g.deleted_at IS NULL
                LEFT JOIN public.sectors gsec ON gsec.id = g."sectorId"
                WHERE poi."prItemId" = pri.id
            ) gr ON TRUE
        SQL);

        // Trace tabs (trace / price / cycle_time)
        DB::statement(<<<'SQL'
            CREATE OR REPLACE VIEW public.audit_procurement_trace_sector_view AS
            SELECT
                t.*,
                sf."requestFromSectors", sf."requestToSectors", sf."deliverySectors",
                sf."poSectors", sf."grnSectors",
                sf."requestFromSectorIds", sf."requestToSectorIds",
                sf."deliverySectorIds", sf."grnSectorIds", sf."involvedSectorIds"
            FROM public.audit_procurement_trace_view t
            LEFT JOIN public.audit_procurement_sector_flow_view sf ON sf."prItemId" = t."prItemId"
        SQL);

        // Exceptions tab
        DB::statement(<<<'SQL'
            CREATE OR REPLACE VIEW public.audit_procurement_exception_sector_view AS
            SELECT
                e.*,
                sf."requestFromSectors", sf."requestToSectors", sf."deliverySectors",
                sf."poSectors", sf."grnSectors",
                sf."requestFromSectorIds", sf."requestToSectorIds",
                sf."deliverySectorIds", sf."grnSectorIds", sf."involvedSectorIds"
            FROM public.audit_procurement_exception_view e
            LEFT JOIN public.audit_procurement_sector_flow_view sf ON sf."prItemId" = e."prItemId"
        SQL);

        // Receiving & QC tab (gl."sectorName" is already the GRN sector)
        DB::statement(<<<'SQL'
            CREATE OR REPLACE VIEW public.audit_grn_line_sector_view AS
            SELECT
                gl.*,
                prs.name AS "prSectorName",
                rq."requestFromSectors",
                rq."requestToSectors",
                COALESCE(rq."requestFromSectorIds", '{}'::bigint[]) AS "requestFromSectorIds",
                COALESCE(rq."requestToSectorIds", '{}'::bigint[]) AS "requestToSectorIds",
                dl."deliverySectors"
            FROM public.audit_grn_line_view gl
            LEFT JOIN public.purchase_order_items poi ON poi.id = gl."poItemId"
            LEFT JOIN public.purchase_requisition_items pri ON pri.id = poi."prItemId"
            LEFT JOIN public.purchase_requisitions pr ON pr.id = pri."prId"
            LEFT JOIN public.sectors prs ON prs.id = pr."sectorId"
            LEFT JOIN LATERAL (
                SELECT
                    STRING_AGG(DISTINCT sf.name, ', ') AS "requestFromSectors",
                    STRING_AGG(DISTINCT st.name, ', ') AS "requestToSectors",
                    ARRAY_AGG(DISTINCT prq."sectorId"::bigint)
                        FILTER (WHERE prq."sectorId" IS NOT NULL) AS "requestFromSectorIds",
                    ARRAY_AGG(DISTINCT prq."toSectorId"::bigint)
                        FILTER (WHERE prq."toSectorId" IS NOT NULL) AS "requestToSectorIds"
                FROM public.product_request_items pqi
                JOIN public.product_requests prq
                    ON prq.id = pqi."requestId" AND prq.deleted_at IS NULL
                LEFT JOIN public.sectors sf ON sf.id = prq."sectorId"
                LEFT JOIN public.sectors st ON st.id = prq."toSectorId"
                WHERE pqi."prItemId" = pri.id OR pqi.id = pri."requestItemId"
            ) rq ON TRUE
            LEFT JOIN LATERAL (
                SELECT STRING_AGG(DISTINCT s.name, ', ') AS "deliverySectors"
                FROM public.po_delivery_schedules ds
                LEFT JOIN public.sectors s ON s.id = ds."sectorId"
                WHERE ds."poItemId" = gl."poItemId"
            ) dl ON TRUE
        SQL);
    }

    public function down(): void
    {
        DB::statement('DROP VIEW IF EXISTS public.audit_grn_line_sector_view');
        DB::statement('DROP VIEW IF EXISTS public.audit_procurement_exception_sector_view');
        DB::statement('DROP VIEW IF EXISTS public.audit_procurement_trace_sector_view');
        DB::statement('DROP VIEW IF EXISTS public.audit_procurement_sector_flow_view');
    }
};
