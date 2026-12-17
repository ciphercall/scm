
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::transaction(function () {
            $this->issueAuthorization();
            $this->custodyReconciliation();
            $this->returnInspection();
            $this->consumptionMovement();
        });
    }

    /**
     * ISSUE AUTHORIZATION VIEW
     *
     * Important:
     * - sectorId is the source/report sector.
     * - issueTypeId is assumed to identify the sector
     *   holder when issueType = sector.
     * - vehicleId normally contains Transport API ID.
     */
    private function issueAuthorization(): void
    {
        DB::statement(<<<'SQL'
CREATE OR REPLACE VIEW material_issue_authorization_view AS
SELECT
    mii."id" AS "issueItemId",
    mi."id" AS "issueId",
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
        WHEN LOWER(TRIM(mi."issueType")) = 'sector'
            THEN 'sector'
        WHEN mi."employeeId" IS NOT NULL
            THEN 'employee'
        WHEN mi."vehicleId" IS NOT NULL
            THEN 'vehicle'
        WHEN mi."flockId" IS NOT NULL
            THEN 'flock'
        WHEN mi."projectId" IS NOT NULL
            THEN 'project'
        WHEN mi."departmentId" IS NOT NULL
            THEN 'department'
        ELSE COALESCE(
            NULLIF(LOWER(TRIM(mi."issueType")), ''),
            'unassigned'
        )
    END AS "custodyType",

    CASE
        WHEN LOWER(TRIM(mi."issueType")) = 'sector'
            THEN COALESCE(
                NULLIF(TRIM(sh."name"), ''),
                'Sector ID: ' || mi."issueTypeId"::text,
                'Unassigned Sector'
            )

        WHEN mi."employeeId" IS NOT NULL
            THEN COALESCE(
                NULLIF(TRIM(CONCAT(
                    emp."first_name", ' ',
                    emp."last_name"
                )), ''),
                'Employee ID: ' || mi."employeeId"::text
            )

        WHEN mi."vehicleId" IS NOT NULL
            THEN COALESCE(
                NULLIF(TRIM(veh."registrationNo"), ''),
                NULLIF(TRIM(veh."vehicleNo"), ''),
                'Vehicle ID: ' || mi."vehicleId"::text
            )

        WHEN mi."flockId" IS NOT NULL
            THEN COALESCE(
                NULLIF(TRIM(flk."flockName"), ''),
                'Flock ID: ' || mi."flockId"::text
            )

        WHEN mi."projectId" IS NOT NULL
            THEN COALESCE(
                NULLIF(TRIM(proj."projectName"), ''),
                'Project ID: ' || mi."projectId"::text
            )

        WHEN mi."departmentId" IS NOT NULL
            THEN COALESCE(
                NULLIF(TRIM(dept."name"), ''),
                'Department ID: ' || mi."departmentId"::text
            )

        ELSE 'Unassigned'
    END AS "holder",

    mii."productId",
    p."productName",
    mii."uomId",
    u."name" AS "uom",

    mii."requestedQty",
    mii."approvedQty",
    mii."issuedQty",

    COALESCE(ret."returnedQty", 0) AS "returnedQty",

    (
        mii."issuedQty" -
        COALESCE(ret."returnedQty", 0)
    ) AS "outstandingQty",

    mii."unitCost",

    (
        mii."issuedQty" * mii."unitCost"
    ) AS "issueValue",

    mi."requestedBy",
    reqU."name" AS "requestedByName",

    mi."approvedBy",
    appU."name" AS "approvedByName",

    mi."issuedBy",
    issU."name" AS "issuedByName",

    mi."approvedAt",
    mi."issuedAt",
    mi."created_at",
    mi."deleted_at"

FROM material_issue_items mii

INNER JOIN material_issues mi
    ON mi."id" = mii."issueId"

LEFT JOIN products p
    ON p."id" = mii."productId"

LEFT JOIN units u
    ON u."id" = mii."uomId"

LEFT JOIN employees emp
    ON emp."id" = mi."employeeId"

LEFT JOIN sectors sh
    ON sh."id" = mi."issueTypeId"
    AND LOWER(TRIM(mi."issueType")) = 'sector'

LEFT JOIN LATERAL (
    SELECT
        v."id",
        v."vehicleNo",
        v."registrationNo",
        v."externalTransportId"
    FROM vehicles v
    WHERE v."companyId" = mi."companyId"
      AND (
          v."externalTransportId" = mi."vehicleId"
          OR v."id" = mi."vehicleId"
      )
    ORDER BY
        CASE
            WHEN v."externalTransportId" = mi."vehicleId"
                THEN 0
            ELSE 1
        END,
        v."id"
    LIMIT 1
) veh ON TRUE

LEFT JOIN flock_info flk
    ON flk."id" = mi."flockId"

LEFT JOIN projects proj
    ON proj."id" = mi."projectId"

LEFT JOIN departments dept
    ON dept."id" = mi."departmentId"

LEFT JOIN users reqU
    ON reqU."id" = mi."requestedBy"

LEFT JOIN users appU
    ON appU."id" = mi."approvedBy"

LEFT JOIN users issU
    ON issU."id" = mi."issuedBy"

LEFT JOIN (
    SELECT
        mri."issueItemId",
        SUM(mri."returnedQty") AS "returnedQty"
    FROM material_return_items mri
    GROUP BY mri."issueItemId"
) ret ON ret."issueItemId" = mii."id"

WHERE mi."deleted_at" IS NULL
SQL);
    }

    /**
     * CUSTODY RECONCILIATION VIEW
     */
    private function custodyReconciliation(): void
    {
        DB::statement(<<<'SQL'
CREATE OR REPLACE VIEW material_custody_reconciliation_view AS
SELECT
    mii."id" AS "issueItemId",
    mi."id" AS "issueId",
    mi."issueNo",
    mi."issueDate",
    mi."companyId",
    mi."sectorId",
    mi."departmentId",
    mi."projectId",
    mi."status" AS "issueStatus",

    CASE
        WHEN LOWER(TRIM(mi."issueType")) = 'sector'
            THEN 'sector'
        WHEN mi."employeeId" IS NOT NULL
            THEN 'employee'
        WHEN mi."vehicleId" IS NOT NULL
            THEN 'vehicle'
        WHEN mi."flockId" IS NOT NULL
            THEN 'flock'
        WHEN mi."projectId" IS NOT NULL
            THEN 'project'
        WHEN mi."departmentId" IS NOT NULL
            THEN 'department'
        ELSE COALESCE(
            NULLIF(LOWER(TRIM(mi."issueType")), ''),
            'unassigned'
        )
    END AS "custodyType",

    CASE
        WHEN LOWER(TRIM(mi."issueType")) = 'sector'
            THEN COALESCE(
                NULLIF(TRIM(sh."name"), ''),
                'Sector ID: ' || mi."issueTypeId"::text,
                'Unassigned Sector'
            )

        WHEN mi."employeeId" IS NOT NULL
            THEN COALESCE(
                NULLIF(TRIM(CONCAT(
                    emp."first_name", ' ',
                    emp."last_name"
                )), ''),
                'Employee ID: ' || mi."employeeId"::text
            )

        WHEN mi."vehicleId" IS NOT NULL
            THEN COALESCE(
                NULLIF(TRIM(veh."registrationNo"), ''),
                NULLIF(TRIM(veh."vehicleNo"), ''),
                'Vehicle ID: ' || mi."vehicleId"::text
            )

        WHEN mi."flockId" IS NOT NULL
            THEN COALESCE(
                NULLIF(TRIM(flk."flockName"), ''),
                'Flock ID: ' || mi."flockId"::text
            )

        WHEN mi."projectId" IS NOT NULL
            THEN COALESCE(
                NULLIF(TRIM(proj."projectName"), ''),
                'Project ID: ' || mi."projectId"::text
            )

        WHEN mi."departmentId" IS NOT NULL
            THEN COALESCE(
                NULLIF(TRIM(dept."name"), ''),
                'Department ID: ' || mi."departmentId"::text
            )

        ELSE 'Unassigned'
    END AS "holder",

    mii."productId",
    p."productName",
    mii."uomId",
    u."name" AS "uom",

    mii."issuedQty",

    COALESCE(
        ret."returnedQty", 0
    ) AS "returnedQty",

    COALESCE(
        ret."acceptedQty", 0
    ) AS "acceptedQty",

    COALESCE(
        ret."rejectedQty", 0
    ) AS "rejectedQty",

    (
        mii."issuedQty" -
        COALESCE(ret."returnedQty", 0)
    ) AS "outstandingQty",

    mii."unitCost",

    (
        mii."issuedQty" * mii."unitCost"
    ) AS "issuedValue",

    (
        COALESCE(ret."returnedQty", 0) *
        mii."unitCost"
    ) AS "returnedValue",

    (
        (
            mii."issuedQty" -
            COALESCE(ret."returnedQty", 0)
        ) * mii."unitCost"
    ) AS "outstandingValue",

    (
        CURRENT_DATE - mi."issueDate"::date
    ) AS "ageDays",

    CASE
        WHEN (
            CURRENT_DATE - mi."issueDate"::date
        ) <= 30 THEN '0-30 Days'

        WHEN (
            CURRENT_DATE - mi."issueDate"::date
        ) <= 60 THEN '31-60 Days'

        WHEN (
            CURRENT_DATE - mi."issueDate"::date
        ) <= 90 THEN '61-90 Days'

        WHEN (
            CURRENT_DATE - mi."issueDate"::date
        ) <= 180 THEN '91-180 Days'

        ELSE '180+ Days'
    END AS "ageBucket",

    CASE
        WHEN (
            mii."issuedQty" -
            COALESCE(ret."returnedQty", 0)
        ) <= 0
            THEN 'Fully Returned'

        WHEN COALESCE(
            ret."returnedQty", 0
        ) > 0
            THEN 'Partially Returned'

        ELSE 'Outstanding'
    END AS "status",

    mi."created_at",
    mi."deleted_at"

FROM material_issue_items mii

INNER JOIN material_issues mi
    ON mi."id" = mii."issueId"

LEFT JOIN products p
    ON p."id" = mii."productId"

LEFT JOIN units u
    ON u."id" = mii."uomId"

LEFT JOIN employees emp
    ON emp."id" = mi."employeeId"

LEFT JOIN sectors sh
    ON sh."id" = mi."issueTypeId"
    AND LOWER(TRIM(mi."issueType")) = 'sector'

LEFT JOIN LATERAL (
    SELECT
        v."id",
        v."vehicleNo",
        v."registrationNo",
        v."externalTransportId"
    FROM vehicles v
    WHERE v."companyId" = mi."companyId"
      AND (
          v."externalTransportId" = mi."vehicleId"
          OR v."id" = mi."vehicleId"
      )
    ORDER BY
        CASE
            WHEN v."externalTransportId" = mi."vehicleId"
                THEN 0
            ELSE 1
        END,
        v."id"
    LIMIT 1
) veh ON TRUE

LEFT JOIN flock_info flk
    ON flk."id" = mi."flockId"

LEFT JOIN projects proj
    ON proj."id" = mi."projectId"

LEFT JOIN departments dept
    ON dept."id" = mi."departmentId"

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

    /**
     * RETURN INSPECTION VIEW
     *
     * Return holder identity remains based on the
     * existing return columns.
     */
    private function returnInspection(): void
    {
        DB::statement(<<<'SQL'
CREATE OR REPLACE VIEW material_return_inspection_view AS
SELECT
    mri."id" AS "returnItemId",
    mr."id" AS "returnId",
    mr."returnNo",
    mr."returnDate",

    mi."issueNo" AS "originalIssueNo",

    mr."companyId",
    mr."sectorId",
    mr."returnType",
    mr."returnTypeId",

    CASE
        WHEN mr."employeeId" IS NOT NULL
            THEN 'employee'
        WHEN mr."vehicleId" IS NOT NULL
            THEN 'vehicle'
        WHEN mr."flockId" IS NOT NULL
            THEN 'flock'
        WHEN mr."projectId" IS NOT NULL
            THEN 'project'
        WHEN mr."departmentId" IS NOT NULL
            THEN 'department'
        ELSE 'department'
    END AS "custodyType",

    CASE
        WHEN mr."employeeId" IS NOT NULL
            THEN COALESCE(
                NULLIF(TRIM(CONCAT(
                    emp."first_name", ' ',
                    emp."last_name"
                )), ''),
                'Employee ID: ' || mr."employeeId"::text
            )

        WHEN mr."vehicleId" IS NOT NULL
            THEN COALESCE(
                NULLIF(TRIM(veh."registrationNo"), ''),
                NULLIF(TRIM(veh."vehicleNo"), ''),
                'Vehicle ID: ' || mr."vehicleId"::text
            )

        WHEN mr."flockId" IS NOT NULL
            THEN COALESCE(
                NULLIF(TRIM(flk."flockName"), ''),
                'Flock ID: ' || mr."flockId"::text
            )

        WHEN mr."projectId" IS NOT NULL
            THEN COALESCE(
                NULLIF(TRIM(proj."projectName"), ''),
                'Project ID: ' || mr."projectId"::text
            )

        WHEN mr."departmentId" IS NOT NULL
            THEN COALESCE(
                NULLIF(TRIM(dept."name"), ''),
                'Department ID: ' || mr."departmentId"::text
            )

        ELSE 'Unassigned'
    END AS "holder",

    mri."productId",
    p."productName",
    mri."uomId",
    u."name" AS "uom",

    mri."returnedQty",
    mri."acceptedQty",
    mri."rejectedQty",

    (
        mri."returnedQty" -
        (
            mri."acceptedQty" +
            mri."rejectedQty"
        )
    ) AS "inspectionDifference",

    mri."condition",
    mri."unitCost",

    mri."totalCost" AS "returnValue",

    mr."returnReason",
    mri."inspectionRemarks",

    mr."returnedBy",
    retU."name" AS "returnedByName",

    mr."inspectedBy",
    insU."name" AS "inspectedByName",

    mr."inspectedAt",

    mr."acceptedBy",
    accU."name" AS "acceptedByName",

    mr."acceptedAt",
    mr."status",
    mr."created_at",
    mr."deleted_at"

FROM material_return_items mri

INNER JOIN material_returns mr
    ON mr."id" = mri."returnId"

LEFT JOIN material_issue_items mii
    ON mii."id" = mri."issueItemId"

LEFT JOIN material_issues mi
    ON mi."id" = mii."issueId"

LEFT JOIN products p
    ON p."id" = mri."productId"

LEFT JOIN units u
    ON u."id" = mri."uomId"

LEFT JOIN employees emp
    ON emp."id" = mr."employeeId"

LEFT JOIN LATERAL (
    SELECT
        v."id",
        v."vehicleNo",
        v."registrationNo",
        v."externalTransportId"
    FROM vehicles v
    WHERE v."companyId" = mr."companyId"
      AND (
          v."externalTransportId" = mr."vehicleId"
          OR v."id" = mr."vehicleId"
      )
    ORDER BY
        CASE
            WHEN v."externalTransportId" = mr."vehicleId"
                THEN 0
            ELSE 1
        END,
        v."id"
    LIMIT 1
) veh ON TRUE

LEFT JOIN flock_info flk
    ON flk."id" = mr."flockId"

LEFT JOIN projects proj
    ON proj."id" = mr."projectId"

LEFT JOIN departments dept
    ON dept."id" = mr."departmentId"

LEFT JOIN users retU
    ON retU."id" = mr."returnedBy"

LEFT JOIN users insU
    ON insU."id" = mr."inspectedBy"

LEFT JOIN users accU
    ON accU."id" = mr."acceptedBy"

WHERE mr."deleted_at" IS NULL
SQL);
    }

    /**
     * CONSUMPTION & MOVEMENT VIEW
     */
    private function consumptionMovement(): void
    {
        DB::statement(<<<'SQL'
CREATE OR REPLACE VIEW material_consumption_movement_view AS
SELECT
    mii."id" AS "issueItemId",
    mi."id" AS "issueId",
    mi."issueDate",

    DATE_TRUNC(
        'month', mi."issueDate"::date
    )::date AS "issueMonth",

    mi."companyId",
    mi."sectorId",
    mi."departmentId",

    dept."name" AS "departmentName",

    mi."projectId",
    proj."projectName",

    CASE
        WHEN LOWER(TRIM(mi."issueType")) = 'sector'
            THEN 'sector'
        WHEN mi."employeeId" IS NOT NULL
            THEN 'employee'
        WHEN mi."vehicleId" IS NOT NULL
            THEN 'vehicle'
        WHEN mi."flockId" IS NOT NULL
            THEN 'flock'
        WHEN mi."projectId" IS NOT NULL
            THEN 'project'
        WHEN mi."departmentId" IS NOT NULL
            THEN 'department'
        ELSE COALESCE(
            NULLIF(LOWER(TRIM(mi."issueType")), ''),
            'unassigned'
        )
    END AS "custodyType",

    CASE
        WHEN LOWER(TRIM(mi."issueType")) = 'sector'
            THEN COALESCE(
                NULLIF(TRIM(sh."name"), ''),
                'Sector ID: ' || mi."issueTypeId"::text,
                'Unassigned Sector'
            )

        WHEN mi."employeeId" IS NOT NULL
            THEN COALESCE(
                NULLIF(TRIM(CONCAT(
                    emp."first_name", ' ',
                    emp."last_name"
                )), ''),
                'Employee ID: ' || mi."employeeId"::text
            )

        WHEN mi."vehicleId" IS NOT NULL
            THEN COALESCE(
                NULLIF(TRIM(veh."registrationNo"), ''),
                NULLIF(TRIM(veh."vehicleNo"), ''),
                'Vehicle ID: ' || mi."vehicleId"::text
            )

        WHEN mi."flockId" IS NOT NULL
            THEN COALESCE(
                NULLIF(TRIM(flk."flockName"), ''),
                'Flock ID: ' || mi."flockId"::text
            )

        WHEN mi."projectId" IS NOT NULL
            THEN COALESCE(
                NULLIF(TRIM(proj."projectName"), ''),
                'Project ID: ' || mi."projectId"::text
            )

        WHEN mi."departmentId" IS NOT NULL
            THEN COALESCE(
                NULLIF(TRIM(dept."name"), ''),
                'Department ID: ' || mi."departmentId"::text
            )

        ELSE 'Unassigned'
    END AS "holder",

    mi."employeeId",
    mi."vehicleId",
    mi."flockId",

    mii."productId",
    p."productName",
    p."categoryId",

    mii."issuedQty",

    COALESCE(
        ret."returnedQty", 0
    ) AS "returnedQty",

    COALESCE(
        ret."acceptedQty", 0
    ) AS "acceptedReturnQty",

    (
        mii."issuedQty" -
        COALESCE(ret."acceptedQty", 0)
    ) AS "netConsumptionQty",

    mii."unitCost",

    (
        mii."issuedQty" * mii."unitCost"
    ) AS "issuedValue",

    (
        COALESCE(ret."returnedQty", 0) *
        mii."unitCost"
    ) AS "returnedValue",

    (
        (
            mii."issuedQty" -
            COALESCE(ret."acceptedQty", 0)
        ) * mii."unitCost"
    ) AS "netConsumptionValue",

    mi."deleted_at"

FROM material_issue_items mii

INNER JOIN material_issues mi
    ON mi."id" = mii."issueId"

LEFT JOIN products p
    ON p."id" = mii."productId"

LEFT JOIN employees emp
    ON emp."id" = mi."employeeId"

LEFT JOIN sectors sh
    ON sh."id" = mi."issueTypeId"
    AND LOWER(TRIM(mi."issueType")) = 'sector'

LEFT JOIN LATERAL (
    SELECT
        v."id",
        v."vehicleNo",
        v."registrationNo",
        v."externalTransportId"
    FROM vehicles v
    WHERE v."companyId" = mi."companyId"
      AND (
          v."externalTransportId" = mi."vehicleId"
          OR v."id" = mi."vehicleId"
      )
    ORDER BY
        CASE
            WHEN v."externalTransportId" = mi."vehicleId"
                THEN 0
            ELSE 1
        END,
        v."id"
    LIMIT 1
) veh ON TRUE

LEFT JOIN flock_info flk
    ON flk."id" = mi."flockId"

LEFT JOIN projects proj
    ON proj."id" = mi."projectId"

LEFT JOIN departments dept
    ON dept."id" = mi."departmentId"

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

    /**
     * This is a corrective migration.
     *
     * Rollback needs the previous full CREATE VIEW
     * definitions, not DROP VIEW, because reports
     * depend on these views.
     */
    public function down(): void
    {
        throw new \RuntimeException(
            'Restore the previous material audit view definitions '
            . 'using a dedicated rollback migration.'
        );
    }
};
