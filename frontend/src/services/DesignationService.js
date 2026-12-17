import ServiceBase from './ServiceBase';

class DesignationService extends ServiceBase {
  
  async getAll(name = "", departmentId = "", page = 1, limit = 200, status = "", search = "") {
    try {
      if (typeof name === "object" && name !== null) {
        const params = new URLSearchParams();
        const filters = name;
        if (filters?.name) params.append("name", filters.name);
        if (filters?.departmentId) params.append("departmentId", filters.departmentId);
        if (filters?.page) params.append("page", filters.page);
        if (filters?.limit) params.append("limit", filters.limit);
        if (filters?.status) params.append("status", filters.status);
        if (filters?.search) params.append("search", filters.search);
        const url = `${this.baseURL}/api/v2/designations?${params.toString()}`;
        const res = await this.axios.get(url);
        return res?.data?.data || [];
      }

      const url = `${this.baseURL}/api/v2/designations?name=${name || ""}&departmentId=${departmentId || ""}&page=${page}&limit=${limit}&status=${status || ""}&search=${search || ""}`;
      const res = await this.axios.get(url);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getOne(id) {
    try {
      const url = `${this.baseURL}/api/v2/designations/${id}`;
      const res = await this.axios.get(url);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async create(payload) {
    try {
      const url = `${this.baseURL}/api/v2/designations`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async update(id, payload) {
    try {
      const url = `${this.baseURL}/api/v2/designations/${id}`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async delete(id) {
    try {
      const url = `${this.baseURL}/api/v2/designations/${id}`;
      const res = await this.axios.delete(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async updateStatus(id, status) {
    try {
      const payload = { status };
      const url = `${this.baseURL}/api/v2/deg/status/update/${id}`;
      const res = await this.axios.post(url, payload);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }
}

export default DesignationService;
