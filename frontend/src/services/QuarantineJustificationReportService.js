import ServiceBase from "./ServiceBase";
import { toNumber } from "./ScmBatch12Utils";

// Reads the raw axios payload on purpose (same as QuarantineDispositionService):
// both endpoints return { data, summary, pagination, filterOptions } in one envelope.
class QuarantineJustificationReportService extends ServiceBase {
  cleanParams(params = {}) {
    return Object.fromEntries(
      Object.entries(params).filter(([, value]) => value !== "" && value !== null && value !== undefined),
    );
  }

  async fetch(path, params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/quarantine-reports/${path}${this.buildQuery(this.cleanParams(params))}`);
    const payload = response?.data || {};

    return {
      rows: Array.isArray(payload.data) ? payload.data : [],
      summary: payload.summary || {},
      pagination: payload.pagination || { page: 1, perPage: 25, total: 0, lastPage: 1 },
      filterOptions: payload.filterOptions || null,
    };
  }

  async getTransferJustification(params = {}) {
    const result = await this.fetch("transfer-justification", params);
    return {
      ...result,
      rows: result.rows.map((row) => ({
        ...row,
        plannedQty: toNumber(row.plannedQty, 0),
        dispatchedQty: toNumber(row.dispatchedQty, 0),
        receivedQty: toNumber(row.receivedQty, 0),
        varianceQty: toNumber(row.varianceQty, 0),
      })),
    };
  }

  async getDecisions(params = {}) {
    const result = await this.fetch("decisions", params);
    return {
      ...result,
      rows: result.rows.map((row) => ({ ...row, items: Array.isArray(row.items) ? row.items : [] })),
    };
  }
}

export default QuarantineJustificationReportService;
