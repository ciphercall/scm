import ServiceBase from './ServiceBase';

class ApprovalCapabilityService extends ServiceBase {
  async getRoleCatalog() {
    try {
      const url = `${this.baseURL}/api/v2/role-approval-capabilities`;
      const res = await this.axios.get(url);

      return this.unwrapCollection(res);
    } catch (err) {
      throw err;
    }
  }

  async getUserCatalog() {
    try {
      const url = `${this.baseURL}/api/v2/user-approval-capabilities`;
      const res = await this.axios.get(url);

      return this.unwrapCollection(res);
    } catch (err) {
      throw err;
    }
  }
}

export default ApprovalCapabilityService;