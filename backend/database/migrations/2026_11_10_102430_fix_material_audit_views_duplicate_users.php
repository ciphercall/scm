<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Fixes duplicated rows in the material audit report views.
 *
 * Cause: the views LEFT JOIN "users" directly. If "users" contains more than
 * one row for the same id, every user join multiplies the report row
 * (2 x 2 x 2 = 8 copies of one issue item).
 *
 * Fix: each user lookup is a LATERAL subquery with LIMIT 1, so a duplicated
 * users.id can never multiply rows. Column names, order and types are
 * unchanged, so CREATE OR REPLACE VIEW is safe.
 *
 * Affected views: material_issue_authorization_view,
 *                 material_return_inspection_view
 * (custody reconciliation and consumption movement do not join users.)
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::transaction(function () {
            $this->issueAuthorization();
            $this->returnInspection();
        });
    }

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

-- One user row at most, even if users.id is duplicated.
LEFT JOIN LATERAL (
    SELECT x."name"
    FROM users x
    WHERE x."id" = mi."requestedBy"
    ORDER BY x."name"
    LIMIT 1
) reqU ON TRUE

LEFT JOIN LATERAL (
    SELECT x."name"
    FROM users x
    WHERE x."id" = mi."approvedBy"
    ORDER BY x."name"
    LIMIT 1
) appU ON TRUE

LEFT JOIN LATERAL (
    SELECT x."name"
    FROM users x
    WHERE x."id" = mi."issuedBy"
    ORDER BY x."name"
    LIMIT 1
) issU ON TRUE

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

-- One user row at most, even if users.id is duplicated.
LEFT JOIN LATERAL (
    SELECT x."name"
    FROM users x
    WHERE x."id" = mr."returnedBy"
    ORDER BY x."name"
    LIMIT 1
) retU ON TRUE

LEFT JOIN LATERAL (
    SELECT x."name"
    FROM users x
    WHERE x."id" = mr."inspectedBy"
    ORDER BY x."name"
    LIMIT 1
) insU ON TRUE

LEFT JOIN LATERAL (
    SELECT x."name"
    FROM users x
    WHERE x."id" = mr."acceptedBy"
    ORDER BY x."name"
    LIMIT 1
) accU ON TRUE

WHERE mr."deleted_at" IS NULL
SQL);
    }

    /**
     * Rolling back would bring the duplicate-row bug back, so this is
     * intentionally not automated. Restore the previous definitions from
     * the earlier material audit views migration if you ever need to.
     */
    public function down(): void
    {
        throw new \RuntimeException(
            'Restore the previous material audit view definitions '
            . 'using a dedicated rollback migration.'
        );
    }
};