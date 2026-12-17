import ServiceBase from "./ServiceBase";

/**
 * Serialize normal and multi-select filters.
 *
 * Example:
 * {
 *   company: 1,
 *   sector_ids: [2, 5, 8]
 * }
 *
 * URL:
 * ?company=1&sector_ids%5B%5D=2&sector_ids%5B%5D=5&sector_ids%5B%5D=8
 *
 * Encoded [] is automatically understood by Laravel.
 */
function reportQuery(params = {}) {
  const query = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value === "" || value === null || value === undefined) {
      return;
    }

    if (Array.isArray(value)) {
      value
        .filter((item) => item !== "" && item !== null && item !== undefined)
        .forEach((item) => {
          query.append(`${key}[]`, String(item));
        });
    } else {
      query.append(key, String(value));
    }
  });

  const encoded = query.toString();

  return encoded ? `?${encoded}` : "";
}

class MaterialAuditReportService extends ServiceBase {
  // ======================================
  // ISSUE & AUTHORIZATION
  // ======================================
  async getIssueAuthorization(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/material-reports/issue-authorization${reportQuery(params)}`,
    );

    return this.normalizeList(
      this.unwrapData(response) || response?.data?.data || [],
    );
  }

  // ======================================
  // CUSTODY RECONCILIATION
  // ======================================
  async getCustodyReconciliation(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/material-reports/custody-reconciliation${reportQuery(params)}`,
    );

    return this.normalizeList(
      this.unwrapData(response) || response?.data?.data || [],
    );
  }

  // ======================================
  // RETURN & INSPECTION
  // ======================================
  async getReturnInspection(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/material-reports/return-inspection${reportQuery(params)}`,
    );

    return this.normalizeList(
      this.unwrapData(response) || response?.data?.data || [],
    );
  }

  // ======================================
  // CONSUMPTION & MOVEMENT
  // ======================================
  async getConsumptionMovement(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/material-reports/consumption-movement${reportQuery(params)}`,
    );

    const payload = response?.data || {};

    return {
      rows: this.normalizeList(payload.data || []),
      groupByLabel: payload.groupByLabel || "Group",
      summary: payload.summary ?? null,
    };
  }

  // ======================================
  // OVERALL SUMMARY
  // ======================================
  async getOverallSummary(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/material-reports/overall-summary${reportQuery(params)}`,
    );

    const payload = response?.data || {};

    return {
      rows: this.normalizeList(payload.data || []),
      groupByLabel: payload.groupByLabel || "Group",
    };
  }

  // ======================================
  // AUDIT EXCEPTION
  // ======================================
  async getAuditException(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/material-reports/audit-exception${reportQuery(params)}`,
    );

    return this.normalizeList(
      this.unwrapData(response) || response?.data?.data || [],
    );
  }

  async getFilterOptions(tab, field) {
    const loaders = {
      issue_authorization: () => this.getIssueAuthorization(),

      custody_reconciliation: () => this.getCustodyReconciliation(),

      return_inspection: () => this.getReturnInspection(),

      audit_exception: () => this.getAuditException(),
    };

    const fieldMap = {
      product: "productName",
      issue_no: "issueNo",
      return_no: "returnNo",
      reference_no: "referenceNo",
      returned_by: "returnedByName",
      inspected_by: "inspectedByName",
      accepted_by: "acceptedByName",
      action_user: "responsibleUserName",
      employee: "holder",
      vehicle: "holder",
      flock: "holder",
    };

    if (!loaders[tab] || !fieldMap[field]) {
      return [];
    }

    const rows = await loaders[tab]();

    const values = [
      ...new Set(
        (Array.isArray(rows) ? rows : [])
          .map((row) => String(row[fieldMap[field]] ?? "").trim())
          .filter(Boolean),
      ),
    ];

    return values
      .sort((a, b) => a.localeCompare(b))
      .map((value) => ({
        value,
        label: value,
      }));
  }
}

export default MaterialAuditReportService;
