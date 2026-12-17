import ServiceBase from "./ServiceBase";

class ApprovalService extends ServiceBase {
  async getPending() {
    try {
      const url = `${this.baseURL}/api/v2/approvals/pending`;
      const res = await this.axios.get(url);
      return this.unwrapCollection(res);
    } catch (err) {
      throw err;
    }
  }

  async approve(id, payload = {}) {
    try {
      const url = `${this.baseURL}/api/v2/approvals/${id}/approve`;
      const res = await this.axios.post(url, payload);
      return this.unwrapData(res);
    } catch (err) {
      throw err;
    }
  }

  async reject(id, payload = {}) {
    try {
      const url = `${this.baseURL}/api/v2/approvals/${id}/reject`;
      const res = await this.axios.post(url, payload);
      return this.unwrapData(res);
    } catch (err) {
      throw err;
    }
  }

  async getHistory(documentType, documentId) {
    try {
      const url = `${this.baseURL}/api/v2/approvals/history/${documentType}/${documentId}`;
      const res = await this.axios.get(url);
      return this.unwrapCollection(res);
    } catch (err) {
      throw err;
    }
  }
}

export default ApprovalService;