import ServiceBase from "./ServiceBase";

function cleanParams(params = {}) {
  return Object.fromEntries(
    Object.entries(params).filter(
      ([, v]) => v !== "" && v !== null && v !== undefined,
    ),
  );
}

class QcReceivingReportService extends ServiceBase {
  async getQualityAssurance(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/qc-receiving-reports/quality-assurance${this.buildQuery(cleanParams(params))}`,
    );
    return this.normalizeList(
      this.unwrapData(response) || response?.data?.data || [],
    );
  }

  async getFailureAnalysis(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/qc-receiving-reports/failure-analysis${this.buildQuery(cleanParams(params))}`,
    );
    return this.normalizeList(
      this.unwrapData(response) || response?.data?.data || [],
    );
  }

  async getQualityPerformance(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/qc-receiving-reports/quality-performance${this.buildQuery(cleanParams(params))}`,
    );
    return this.normalizeList(
      this.unwrapData(response) || response?.data?.data || [],
    );
  }

  async getReceiptAccuracy(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/qc-receiving-reports/receipt-accuracy${this.buildQuery(cleanParams(params))}`,
    );
    return this.normalizeList(
      this.unwrapData(response) || response?.data?.data || [],
    );
  }
}

export default QcReceivingReportService;
