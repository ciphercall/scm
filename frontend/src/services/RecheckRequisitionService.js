import PurchaseRequisitionService from "@/services/PurchaseRequisitionService";

/**
 * Separate service for the Recheck (quarantine) requisition tab.
 * Extends PurchaseRequisitionService only to reuse this.axios, this.baseURL,
 * this.buildQuery and getErrorMessage(); none of its methods are changed.
 */
export default class RecheckRequisitionService extends PurchaseRequisitionService {
  async getRecheckSnapshot({ includeInactive } = {}) {
    const params = includeInactive ? { includeInactive: 1 } : undefined;
    const url = `${this.baseURL}/api/v2/purchase-requisitions/recheck/snapshot${this.buildQuery(params)}`;
    const response = await this.axios.get(url);
    return response?.data?.data || response?.data;
  }

  async processRecheck(values = {}) {
    const url = `${this.baseURL}/api/v2/purchase-requisitions/recheck/process`;
    const response = await this.axios.post(url, values);
    return response?.data?.data || response?.data;
  }
}