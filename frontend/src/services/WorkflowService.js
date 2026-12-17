import ServiceBase from "./ServiceBase";

class WorkflowService extends ServiceBase {
  async getAll(params = {}) {
    try {
      const url = `${this.baseURL}/api/v2/workflow${this.buildQuery(params)}`;
      const res = await this.axios.get(url);
      return this.unwrapCollection(res);
    } catch (err) {
      throw err;
    }
  }

  async getOne(id) {
    try {
      const url = `${this.baseURL}/api/v2/workflow/${id}`;
      const res = await this.axios.get(url);
      return this.unwrapData(res);
    } catch (err) {
      throw err;
    }
  }

  async getByDocumentType(documentType, params = {}) {
    try {
      const query = this.buildQuery(params);
      const url = `${this.baseURL}/api/v2/workflow/document-type/${documentType}${query}`;
      const res = await this.axios.get(url);
      return this.unwrapData(res);
    } catch (err) {
      throw err;
    }
  }
}

export default WorkflowService;