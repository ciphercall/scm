// ⚠ ONE LINE TO CHANGE: import the same axios instance your other services use
// (the one ProcurementReportService.js imports). Everything else is self-contained.
import api from "@/services/api";

const clean = (params = {}) =>
  Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== "" && v !== null && v !== undefined),
  );

export default class ProductionReportService {
  /**
   * GET /production-reports/{tab}
   * Returns { rows, summary, columns, filters } whatever wrapper the API adds
   * ({ message, data: {...} } or the bare payload).
   */
  async getReport(tab, params = {}) {
    const res = await api.get(`/production-reports/${tab}`, { params: clean(params) });
    const body = res?.data ?? res ?? {};
    const payload = body.data ?? body;

    return {
      rows: Array.isArray(payload.rows) ? payload.rows : [],
      summary: payload.summary ?? {},
      columns: Array.isArray(payload.columns) ? payload.columns : [],
      filters: payload.filters ?? {},
      tab: payload.summary?.tab ?? tab,
    };
  }

  /**
   * GET /production-reports/{tab}/options/{field}
   * field: sector | destinationSector | product
   * Returns [{ value, label }] of values that actually exist in production data.
   */
  async getFilterOptions(tab, field) {
    const res = await api.get(`/production-reports/${tab}/options/${field}`);
    const body = res?.data ?? res ?? [];
    const list = body.data ?? body;
    return Array.isArray(list) ? list : [];
  }
}
