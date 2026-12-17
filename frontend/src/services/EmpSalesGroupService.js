import ServiceBase from './ServiceBase';

class EmpSalesGroupService extends ServiceBase {
  async getAll(filters = {}) {
    try {
      const params = new URLSearchParams();
      params.append("page", filters?.page || 1);
      params.append("limit", filters?.limit || 200);
      if (filters?.search) params.append("search", filters.search);
      if (filters?.groupLeader) params.append("groupLeader", filters.groupLeader);
      if (filters?.groupSup) params.append("groupSup", filters.groupSup);
      if (filters?.status) params.append("status", filters.status);
      const url = `${this.baseURL}/api/v2/emp-sales-group?${params.toString()}`;
      const res = await this.axios.get(url);

      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getOne(id) {
    try {
      const url = `${this.baseURL}/api/v2/emp-sales-group/${id}`;
      const res = await this.axios.get(url);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async create(payload) {
    try {
      const url = `${this.baseURL}/api/v2/emp-sales-group`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async update(id, payload) {
    try {
      const url = `${this.baseURL}/api/v2/emp-sales-group/${id}`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async delete(id) {
    try {
      const url = `${this.baseURL}/api/v2/emp-sales-group/${id}`;
      const res = await this.axios.delete(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async updateStatus(id, status) {
    try {
      const payload = { status };
      const url = `${this.baseURL}/api/v2/esg/status/update/${id}`;
      const res = await this.axios.post(url, payload);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }
}

export default EmpSalesGroupService;
