<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;


return new class extends Migration
{
    public function up(): void
    {
        $this->issueAuthorization();
        $this->custodyReconciliation();
        $this->returnInspection();
        $this->consumptionMovement();
        $this->auditException();
    }

    private function issueAuthorization(): void
    {
        DB::statement(<<<SQL
            CREATE OR REPLACE VIEW material_issue_authorization_view AS
            SELECT
                mii."id"              AS "issueItemId",
                mi."id"                AS "issueId",
                mi."issueNo",
                mi."issueDate",
                mi."companyId",
                mi."sectorId",
                mi."departmentId",
                mi."projectId",
                mi."issueType",
                mi."issueTypeId",
                mi."purpose",
                mi."status",

                CASE
                    WHEN mi."employeeId" IS NOT NULL THEN 'employee'
                    WHEN mi."vehicleId" IS NOT NULL THEN 'vehicle'
                    WHEN mi."flockId" IS NOT NULL THEN 'flock'
                    WHEN mi."projectId" IS NOT NULL THEN 'project'
                    WHEN mi."departmentId" IS NOT NULL THEN 'department'
                    ELSE 'department'
                END AS "custodyType",

                COALESCE(
                    NULLIF(TRIM(CONCAT(emp."first_name", ' ', emp."last_name")), ''),
                    veh."vehicleNo",
                    flk."flockName",
                    proj."projectName",
                    dept."name"
                ) AS "holder",

                mii."productId",
                p."productName",
                mii."uomId",
                u."name"                AS "uom",

                mii."requestedQty",
                mii."approvedQty",
                mii."issuedQty",
                COALESCE(ret."returnedQty", 0) AS "returnedQty",
                (mii."issuedQty" - COALESCE(ret."returnedQty", 0)) AS "outstandingQty",

                mii."unitCost",
                (mii."issuedQty" * mii."unitCost") AS "issueValue",

                mi."requestedBy",
                reqU."name"             AS "requestedByName",
                mi."approvedBy",
                appU."name"             AS "approvedByName",
                mi."issuedBy",
                issU."name"             AS "issuedByName",
                mi."approvedAt",
                mi."issuedAt",

                mi."created_at",
                mi."deleted_at"
            FROM material_issue_items mii
            INNER JOIN material_issues mi ON mi."id" = mii."issueId"
            LEFT JOIN products p ON p."id" = mii."productId"
            LEFT JOIN units u ON u."id" = mii."uomId"
            LEFT JOIN employees emp ON emp."id" = mi."employeeId"
            LEFT JOIN vehicles veh ON veh."id" = mi."vehicleId"
            LEFT JOIN flock_info flk ON flk."id" = mi."flockId"
            LEFT JOIN projects proj ON proj."id" = mi."projectId"
            LEFT JOIN departments dept ON dept."id" = mi."departmentId"
            LEFT JOIN users reqU ON reqU."id" = mi."requestedBy"
            LEFT JOIN users appU ON appU."id" = mi."approvedBy"
            LEFT JOIN users issU ON issU."id" = mi."issuedBy"
            LEFT JOIN (
                SELECT mri."issueItemId", SUM(mri."returnedQty") AS "returnedQty"
                FROM material_return_items mri
                GROUP BY mri."issueItemId"
            ) ret ON ret."issueItemId" = mii."id"
            WHERE mi."deleted_at" IS NULL
        SQL);
    }

    private function custodyReconciliation(): void
    {
        DB::statement(<<<SQL
            CREATE OR REPLACE VIEW material_custody_reconciliation_view AS
            SELECT
                mii."id"              AS "issueItemId",
                mi."id"                AS "issueId",
                mi."issueNo",
                mi."issueDate",
                mi."companyId",
                mi."sectorId",
                mi."departmentId",
                mi."projectId",
                mi."status"            AS "issueStatus",

                CASE
                    WHEN mi."employeeId" IS NOT NULL THEN 'employee'
                    WHEN mi."vehicleId" IS NOT NULL THEN 'vehicle'
                    WHEN mi."flockId" IS NOT NULL THEN 'flock'
                    WHEN mi."projectId" IS NOT NULL THEN 'project'
                    WHEN mi."departmentId" IS NOT NULL THEN 'department'
                    ELSE 'department'
                END AS "custodyType",

                COALESCE(
                    NULLIF(TRIM(CONCAT(emp."first_name", ' ', emp."last_name")), ''),
                    veh."vehicleNo",
                    flk."flockName",
                    proj."projectName",
                    dept."name"
                ) AS "holder",

                mii."productId",
                p."productName",
                mii."uomId",
                u."name"                AS "uom",

                mii."issuedQty",
                COALESCE(ret."returnedQty", 0)   AS "returnedQty",
                COALESCE(ret."acceptedQty", 0)   AS "acceptedQty",
                COALESCE(ret."rejectedQty", 0)   AS "rejectedQty",
                (mii."issuedQty" - COALESCE(ret."returnedQty", 0)) AS "outstandingQty",

                mii."unitCost",
                (mii."issuedQty" * mii."unitCost")                              AS "issuedValue",
                (COALESCE(ret."returnedQty", 0) * mii."unitCost")               AS "returnedValue",
                ((mii."issuedQty" - COALESCE(ret."returnedQty", 0)) * mii."unitCost") AS "outstandingValue",

                (CURRENT_DATE - mi."issueDate"::date) AS "ageDays",
                CASE
                    WHEN (CURRENT_DATE - mi."issueDate"::date) <= 30 THEN '0-30 Days'
                    WHEN (CURRENT_DATE - mi."issueDate"::date) <= 60 THEN '31-60 Days'
                    WHEN (CURRENT_DATE - mi."issueDate"::date) <= 90 THEN '61-90 Days'
                    WHEN (CURRENT_DATE - mi."issueDate"::date) <= 180 THEN '91-180 Days'
                    ELSE '180+ Days'
                END AS "ageBucket",

                CASE
                    WHEN (mii."issuedQty" - COALESCE(ret."returnedQty", 0)) <= 0 THEN 'Fully Returned'
                    WHEN COALESCE(ret."returnedQty", 0) > 0 THEN 'Partially Returned'
                    ELSE 'Outstanding'
                END AS "status",

                mi."created_at",
                mi."deleted_at"
            FROM material_issue_items mii
            INNER JOIN material_issues mi ON mi."id" = mii."issueId"
            LEFT JOIN products p ON p."id" = mii."productId"
            LEFT JOIN units u ON u."id" = mii."uomId"
            LEFT JOIN employees emp ON emp."id" = mi."employeeId"
            LEFT JOIN vehicles veh ON veh."id" = mi."vehicleId"
            LEFT JOIN flock_info flk ON flk."id" = mi."flockId"
            LEFT JOIN projects proj ON proj."id" = mi."projectId"
            LEFT JOIN departments dept ON dept."id" = mi."departmentId"
            LEFT JOIN (
                SELECT
                    mri."issueItemId",
                    SUM(mri."returnedQty") AS "returnedQty",
                    SUM(mri."acceptedQty") AS "acceptedQty",
                    SUM(mri."rejectedQty") AS "rejectedQty"
                FROM material_return_items mri
                GROUP BY mri."issueItemId"
            ) ret ON ret."issueItemId" = mii."id"
            WHERE mi."deleted_at" IS NULL
        SQL);
    }

    private function returnInspection(): void
    {
        DB::statement(<<<SQL
            CREATE OR REPLACE VIEW material_return_inspection_view AS
            SELECT
                mri."id"               AS "returnItemId",
                mr."id"                 AS "returnId",
                mr."returnNo",
                mr."returnDate",
                mi."issueNo"            AS "originalIssueNo",
                mr."companyId",
                mr."sectorId",
                mr."returnType",
                mr."returnTypeId",

                CASE
                    WHEN mr."employeeId" IS NOT NULL THEN 'employee'
                    WHEN mr."vehicleId" IS NOT NULL THEN 'vehicle'
                    WHEN mr."flockId" IS NOT NULL THEN 'flock'
                    WHEN mr."projectId" IS NOT NULL THEN 'project'
                    WHEN mr."departmentId" IS NOT NULL THEN 'department'
                    ELSE 'department'
                END AS "custodyType",

                COALESCE(
                    NULLIF(TRIM(CONCAT(emp."first_name", ' ', emp."last_name")), ''),
                    veh."vehicleNo",
                    flk."flockName",
                    proj."projectName",
                    dept."name"
                ) AS "holder",

                mri."productId",
                p."productName",
                mri."uomId",
                u."name"                AS "uom",

                mri."returnedQty",
                mri."acceptedQty",
                mri."rejectedQty",
                (mri."returnedQty" - (mri."acceptedQty" + mri."rejectedQty")) AS "inspectionDifference",
                mri."condition",

                mri."unitCost",
                mri."totalCost"         AS "returnValue",

                mr."returnReason",
                mri."inspectionRemarks",

                mr."returnedBy",
                retU."name"             AS "returnedByName",
                mr."inspectedBy",
                insU."name"             AS "inspectedByName",
                mr."inspectedAt",
                mr."acceptedBy",
                accU."name"             AS "acceptedByName",
                mr."acceptedAt",
                mr."status",

                mr."created_at",
                mr."deleted_at"
            FROM material_return_items mri
            INNER JOIN material_returns mr ON mr."id" = mri."returnId"
            LEFT JOIN material_issue_items mii ON mii."id" = mri."issueItemId"
            LEFT JOIN material_issues mi ON mi."id" = mii."issueId"
            LEFT JOIN products p ON p."id" = mri."productId"
            LEFT JOIN units u ON u."id" = mri."uomId"
            LEFT JOIN employees emp ON emp."id" = mr."employeeId"
            LEFT JOIN vehicles veh ON veh."id" = mr."vehicleId"
            LEFT JOIN flock_info flk ON flk."id" = mr."flockId"
            LEFT JOIN projects proj ON proj."id" = mr."projectId"
            LEFT JOIN departments dept ON dept."id" = mr."departmentId"
            LEFT JOIN users retU ON retU."id" = mr."returnedBy"
            LEFT JOIN users insU ON insU."id" = mr."inspectedBy"
            LEFT JOIN users accU ON accU."id" = mr."acceptedBy"
            WHERE mr."deleted_at" IS NULL
        SQL);
    }

    private function consumptionMovement(): void
    {
        // Detail grain (one row per issued item); the controller does the
        // dynamic GROUP BY on top of this, via a whitelisted dimension map.
        DB::statement(<<<SQL
            CREATE OR REPLACE VIEW material_consumption_movement_view AS
            SELECT
                mii."id"              AS "issueItemId",
                mi."id"                AS "issueId",
                mi."issueDate",
                DATE_TRUNC('month', mi."issueDate"::date)::date AS "issueMonth",
                mi."companyId",
                mi."sectorId",
                mi."departmentId",
                dept."name"             AS "departmentName",
                mi."projectId",
                proj."projectName",

                CASE
                    WHEN mi."employeeId" IS NOT NULL THEN 'employee'
                    WHEN mi."vehicleId" IS NOT NULL THEN 'vehicle'
                    WHEN mi."flockId" IS NOT NULL THEN 'flock'
                    WHEN mi."projectId" IS NOT NULL THEN 'project'
                    WHEN mi."departmentId" IS NOT NULL THEN 'department'
                    ELSE 'department'
                END AS "custodyType",

                COALESCE(
                    NULLIF(TRIM(CONCAT(emp."first_name", ' ', emp."last_name")), ''),
                    veh."vehicleNo",
                    flk."flockName"
                ) AS "holder",

                mi."employeeId",
                mi."vehicleId",
                mi."flockId",

                mii."productId",
                p."productName",
                p."categoryId",

                mii."issuedQty",
                COALESCE(ret."returnedQty", 0)  AS "returnedQty",
                COALESCE(ret."acceptedQty", 0)  AS "acceptedReturnQty",
                (mii."issuedQty" - COALESCE(ret."acceptedQty", 0)) AS "netConsumptionQty",

                mii."unitCost",
                (mii."issuedQty" * mii."unitCost")                             AS "issuedValue",
                (COALESCE(ret."returnedQty", 0) * mii."unitCost")              AS "returnedValue",
                ((mii."issuedQty" - COALESCE(ret."acceptedQty", 0)) * mii."unitCost") AS "netConsumptionValue",

                mi."deleted_at"
            FROM material_issue_items mii
            INNER JOIN material_issues mi ON mi."id" = mii."issueId"
            LEFT JOIN products p ON p."id" = mii."productId"
            LEFT JOIN employees emp ON emp."id" = mi."employeeId"
            LEFT JOIN vehicles veh ON veh."id" = mi."vehicleId"
            LEFT JOIN flock_info flk ON flk."id" = mi."flockId"
            LEFT JOIN projects proj ON proj."id" = mi."projectId"
            LEFT JOIN departments dept ON dept."id" = mi."departmentId"
            LEFT JOIN (
                SELECT
                    mri."issueItemId",
                    SUM(mri."returnedQty") AS "returnedQty",
                    SUM(mri."acceptedQty") AS "acceptedQty"
                FROM material_return_items mri
                GROUP BY mri."issueItemId"
            ) ret ON ret."issueItemId" = mii."id"
            WHERE mi."deleted_at" IS NULL
        SQL);
    }

    private function auditException(): void
    {
        // Rule-based exceptions only (see class doc). Risk level is a fixed
        // mapping per rule — tune thresholds/levels as needed. Each branch
        // of the UNION ALL produces the same column set so they stack into
        // one exceptions table.
        DB::statement(<<<SQL
            CREATE OR REPLACE VIEW material_audit_exception_view AS

            -- Rule 1: Issued > Approved
            SELECT
                'issued_gt_approved-' || mii."id"   AS "exceptionId",
                mi."issueNo"                         AS "referenceNo",
                mi."issueDate"                       AS "exceptionDate",
                'Issue'                               AS "transaction",
                mii."productId",
                p."productName",
                mii."approvedQty"                    AS "expected",
                mii."issuedQty"                       AS "actual",
                (mii."issuedQty" - mii."approvedQty") AS "difference",
                'Issued > Approved'                  AS "exceptionType",
                'High'                                AS "riskLevel",
                mi."issuedBy"                         AS "responsibleUserId",
                issU."name"                           AS "responsibleUserName",
                mi."status",
                mi."companyId",
                mi."sectorId"
            FROM material_issue_items mii
            INNER JOIN material_issues mi ON mi."id" = mii."issueId"
            LEFT JOIN products p ON p."id" = mii."productId"
            LEFT JOIN users issU ON issU."id" = mi."issuedBy"
            WHERE mi."deleted_at" IS NULL
              AND mii."approvedQty" IS NOT NULL
              AND mii."issuedQty" > mii."approvedQty"

            UNION ALL

            -- Rule 2: Returned > Issued
            SELECT
                'returned_gt_issued-' || mii."id",
                mi."issueNo",
                mi."issueDate",
                'Return',
                mii."productId",
                p."productName",
                mii."issuedQty",
                ret."returnedQty",
                (ret."returnedQty" - mii."issuedQty"),
                'Returned > Issued',
                'Critical',
                mi."issuedBy",
                issU."name",
                mi."status",
                mi."companyId",
                mi."sectorId"
            FROM material_issue_items mii
            INNER JOIN material_issues mi ON mi."id" = mii."issueId"
            LEFT JOIN products p ON p."id" = mii."productId"
            LEFT JOIN users issU ON issU."id" = mi."issuedBy"
            INNER JOIN (
                SELECT mri."issueItemId", SUM(mri."returnedQty") AS "returnedQty"
                FROM material_return_items mri
                GROUP BY mri."issueItemId"
            ) ret ON ret."issueItemId" = mii."id"
            WHERE mi."deleted_at" IS NULL
              AND ret."returnedQty" > mii."issuedQty"

            UNION ALL

            -- Rule 3: Accepted + Rejected != Returned (per return item)
            SELECT
                'inspection_mismatch-' || mri."id",
                mr."returnNo",
                mr."returnDate",
                'Return Inspection',
                mri."productId",
                p."productName",
                mri."returnedQty",
                (mri."acceptedQty" + mri."rejectedQty"),
                (mri."returnedQty" - (mri."acceptedQty" + mri."rejectedQty")),
                'Accepted + Rejected != Returned',
                'Medium',
                mr."inspectedBy",
                insU."name",
                mr."status",
                mr."companyId",
                mr."sectorId"
            FROM material_return_items mri
            INNER JOIN material_returns mr ON mr."id" = mri."returnId"
            LEFT JOIN products p ON p."id" = mri."productId"
            LEFT JOIN users insU ON insU."id" = mr."inspectedBy"
            WHERE mr."deleted_at" IS NULL
              AND mri."returnedQty" <> (mri."acceptedQty" + mri."rejectedQty")

            UNION ALL

            -- Rule 4: Zero Unit Cost on an issued item
            SELECT
                'zero_unit_cost-' || mii."id",
                mi."issueNo",
                mi."issueDate",
                'Issue',
                mii."productId",
                p."productName",
                NULL,
                mii."unitCost",
                0,
                'Zero Unit Cost',
                'Low',
                mi."issuedBy",
                issU."name",
                mi."status",
                mi."companyId",
                mi."sectorId"
            FROM material_issue_items mii
            INNER JOIN material_issues mi ON mi."id" = mii."issueId"
            LEFT JOIN products p ON p."id" = mii."productId"
            LEFT JOIN users issU ON issU."id" = mi."issuedBy"
            WHERE mi."deleted_at" IS NULL
              AND mii."issuedQty" > 0
              AND COALESCE(mii."unitCost", 0) = 0

            UNION ALL

            -- Rule 5: Missing Approval (issued without an approver on file)
            SELECT
                'missing_approval-' || mi."id",
                mi."issueNo",
                mi."issueDate",
                'Issue',
                NULL,
                NULL,
                NULL,
                NULL,
                NULL,
                'Missing Approval',
                'High',
                mi."requestedBy",
                reqU."name",
                mi."status",
                mi."companyId",
                mi."sectorId"
            FROM material_issues mi
            LEFT JOIN users reqU ON reqU."id" = mi."requestedBy"
            WHERE mi."deleted_at" IS NULL
              AND mi."approvedBy" IS NULL
              AND mi."status" NOT IN ('draft')

            UNION ALL

            -- Rule 6: Reversal
            SELECT
                'reversal-' || mi."id",
                mi."issueNo",
                mi."reversedAt"::date,
                'Issue',
                NULL,
                NULL,
                NULL,
                NULL,
                NULL,
                'Reversal',
                'Medium',
                mi."reversedBy",
                revU."name",
                mi."status",
                mi."companyId",
                mi."sectorId"
            FROM material_issues mi
            LEFT JOIN users revU ON revU."id" = mi."reversedBy"
            WHERE mi."deleted_at" IS NULL
              AND mi."reversedAt" IS NOT NULL
        SQL);
    }

    public function down(): void
    {
        DB::statement('DROP VIEW IF EXISTS material_issue_authorization_view');
        DB::statement('DROP VIEW IF EXISTS material_custody_reconciliation_view');
        DB::statement('DROP VIEW IF EXISTS material_return_inspection_view');
        DB::statement('DROP VIEW IF EXISTS material_consumption_movement_view');
        DB::statement('DROP VIEW IF EXISTS material_audit_exception_view');
    }
};
