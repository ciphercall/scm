<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement(<<<'SQL'
CREATE OR REPLACE VIEW material_return_inspection_view AS
SELECT
    mri.id AS "returnItemId",
    mr.id AS "returnId",
    mr."returnNo",
    mr."returnDate",
    mi."issueNo" AS "originalIssueNo",
    mr."companyId",
    mr."sectorId",
    mr."returnType",
    mr."returnTypeId",
    CASE
        WHEN mr."employeeId" IS NOT NULL THEN 'employee'::text
        WHEN mr."vehicleId" IS NOT NULL THEN 'vehicle'::text
        WHEN mr."flockId" IS NOT NULL THEN 'flock'::text
        WHEN mr."projectId" IS NOT NULL THEN 'project'::text
        WHEN mr."departmentId" IS NOT NULL THEN 'department'::text
        WHEN LOWER(TRIM(mi."issueType")) = 'sector' THEN 'sector'::text
        WHEN mi."employeeId" IS NOT NULL THEN 'employee'::text
        WHEN mi."vehicleId" IS NOT NULL THEN 'vehicle'::text
        WHEN mi."flockId" IS NOT NULL THEN 'flock'::text
        WHEN mi."projectId" IS NOT NULL THEN 'project'::text
        WHEN mi."departmentId" IS NOT NULL THEN 'department'::text
        ELSE 'unassigned'::text
    END AS "custodyType",
    CASE
        WHEN mr."employeeId" IS NOT NULL THEN
            COALESCE(NULLIF(TRIM(CONCAT(emp_return.first_name, ' ', emp_return.last_name)), ''),
                     'Employee ID: ' || mr."employeeId"::text)
        WHEN mr."vehicleId" IS NOT NULL THEN
            COALESCE(NULLIF(TRIM(veh_return."registrationNo"), ''), NULLIF(TRIM(veh_return."vehicleNo"), ''),
                     'Vehicle ID: ' || mr."vehicleId"::text)
        WHEN mr."flockId" IS NOT NULL THEN
            COALESCE(NULLIF(TRIM(flk_return."flockName"), ''), 'Flock ID: ' || mr."flockId"::text)
        WHEN mr."projectId" IS NOT NULL THEN
            COALESCE(NULLIF(TRIM(proj_return."projectName"), ''), 'Project ID: ' || mr."projectId"::text)
        WHEN mr."departmentId" IS NOT NULL THEN
            COALESCE(NULLIF(TRIM(dept_return.name), ''), 'Department ID: ' || mr."departmentId"::text)
        WHEN LOWER(TRIM(mi."issueType")) = 'sector' THEN
            COALESCE(NULLIF(TRIM(sector_issue.name), ''),
                     'Sector ID: ' || mi."issueTypeId"::text, 'Unassigned Sector')
        WHEN mi."employeeId" IS NOT NULL THEN
            COALESCE(NULLIF(TRIM(CONCAT(emp_issue.first_name, ' ', emp_issue.last_name)), ''),
                     'Employee ID: ' || mi."employeeId"::text)
        WHEN mi."vehicleId" IS NOT NULL THEN
            COALESCE(NULLIF(TRIM(veh_issue."registrationNo"), ''), NULLIF(TRIM(veh_issue."vehicleNo"), ''),
                     'Vehicle ID: ' || mi."vehicleId"::text)
        WHEN mi."flockId" IS NOT NULL THEN
            COALESCE(NULLIF(TRIM(flk_issue."flockName"), ''), 'Flock ID: ' || mi."flockId"::text)
        WHEN mi."projectId" IS NOT NULL THEN
            COALESCE(NULLIF(TRIM(proj_issue."projectName"), ''), 'Project ID: ' || mi."projectId"::text)
        WHEN mi."departmentId" IS NOT NULL THEN
            COALESCE(NULLIF(TRIM(dept_issue.name), ''), 'Department ID: ' || mi."departmentId"::text)
        ELSE 'Unassigned'::text
    END AS holder,
    mri."productId",
    p."productName",
    mri."uomId",
    u.name AS uom,
    mri."returnedQty",
    mri."acceptedQty",
    mri."rejectedQty",
    mri."returnedQty" - (mri."acceptedQty" + mri."rejectedQty") AS "inspectionDifference",
    mri.condition,
    mri."unitCost",
    mri."totalCost" AS "returnValue",
    mr."returnReason",
    mri."inspectionRemarks",
    mr."returnedBy",
    retu.name AS "returnedByName",
    mr."inspectedBy",
    insu.name AS "inspectedByName",
    mr."inspectedAt",
    mr."acceptedBy",
    accu.name AS "acceptedByName",
    mr."acceptedAt",
    mr.status,
    mr.created_at,
    mr.deleted_at
FROM material_return_items mri
JOIN material_returns mr ON mr.id = mri."returnId"
LEFT JOIN material_issue_items mii ON mii.id = mri."issueItemId"
LEFT JOIN material_issues mi ON mi.id = mii."issueId"
LEFT JOIN products p ON p.id = mri."productId"
LEFT JOIN units u ON u.id = mri."uomId"
LEFT JOIN employees emp_return ON emp_return.id = mr."employeeId"
LEFT JOIN employees emp_issue ON emp_issue.id = mi."employeeId"
LEFT JOIN sectors sector_issue ON sector_issue.id = mi."issueTypeId"
    AND LOWER(TRIM(mi."issueType")) = 'sector'
LEFT JOIN LATERAL (
    SELECT v."vehicleNo", v."registrationNo"
    FROM vehicles v
    WHERE v."companyId" = mr."companyId"
      AND (v."externalTransportId" = mr."vehicleId" OR v.id = mr."vehicleId")
    ORDER BY CASE WHEN v."externalTransportId" = mr."vehicleId" THEN 0 ELSE 1 END, v.id
    LIMIT 1
) veh_return ON TRUE
LEFT JOIN LATERAL (
    SELECT v."vehicleNo", v."registrationNo"
    FROM vehicles v
    WHERE v."companyId" = mi."companyId"
      AND (v."externalTransportId" = mi."vehicleId" OR v.id = mi."vehicleId")
    ORDER BY CASE WHEN v."externalTransportId" = mi."vehicleId" THEN 0 ELSE 1 END, v.id
    LIMIT 1
) veh_issue ON TRUE
LEFT JOIN flock_info flk_return ON flk_return.id = mr."flockId"
LEFT JOIN flock_info flk_issue ON flk_issue.id = mi."flockId"
LEFT JOIN projects proj_return ON proj_return.id = mr."projectId"
LEFT JOIN projects proj_issue ON proj_issue.id = mi."projectId"
LEFT JOIN departments dept_return ON dept_return.id = mr."departmentId"
LEFT JOIN departments dept_issue ON dept_issue.id = mi."departmentId"
LEFT JOIN users retu ON retu.id = mr."returnedBy"
LEFT JOIN users insu ON insu.id = mr."inspectedBy"
LEFT JOIN users accu ON accu.id = mr."acceptedBy"
WHERE mr.deleted_at IS NULL
SQL);
    }

    public function down(): void
    {
        // Restore the prior CREATE VIEW definition from your original migration.
        // Intentionally do not DROP VIEW: other reporting objects may depend on it.
        throw new RuntimeException('Restore the previous material_return_inspection_view definition in a dedicated rollback migration.');
    }
};
