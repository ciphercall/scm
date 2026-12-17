import ServiceBase from './ServiceBase';

class QcParameterService extends ServiceBase {
  async getAll(filters = {}) {
    try {
      const params = new URLSearchParams();
      if (filters?.search) params.append("search", filters.search);
      if (filters?.categoryId) params.append("categoryId", filters.categoryId);
      if (filters?.subCategoryId) params.append("subCategoryId", filters.subCategoryId);
      if (filters?.childCategoryId) params.append("childCategoryId", filters.childCategoryId);
      if (filters?.productId) params.append("productId", filters.productId);
      if (filters?.isActive !== "" && filters?.isActive !== undefined && filters?.isActive !== null) {
        params.append("isActive", filters.isActive);
      }
      const url = `${this.baseURL}/api/v2/qc-parameters${params.toString() ? `?${params.toString()}` : ""}`;
      const res = await this.axios.get(url);

       return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async getOne(id) {
    try {
      const url = `${this.baseURL}/api/v2/qc-parameters/${id}`;
      const res = await this.axios.get(url);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async getForProduct(productId) {
    const url = `${this.baseURL}/api/v2/qc-parameters/for-product/${productId}`;
    const res = await this.axios.get(url);
    const payload = res?.data;
    if (Array.isArray(payload)) return payload;
    if (Array.isArray(payload?.data)) return payload.data;
    if (Array.isArray(payload?.data?.data)) return payload.data.data;
    return [];
  }

  async create(payload) {
    try {
      const url = `${this.baseURL}/api/v2/qc-parameters`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async update(id, payload) {
    try {
      const url = `${this.baseURL}/api/v2/qc-parameters/${id}`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async delete(id) {
    try {
      const url = `${this.baseURL}/api/v2/qc-parameters/${id}`;
      const res = await this.axios.delete(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async updateStatus(id, status) {
    try {
      const payload = { status };
      const url = `${this.baseURL}/api/v2/qc-parameters/status/update/${id}`;
      const res = await this.axios.post(url, payload);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

}

export default QcParameterService;
