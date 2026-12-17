import ServiceBase from "./ServiceBase";

class BrandService extends ServiceBase {
  async getAll(params = {}) {
    try {
      const url = `${this.baseURL}/api/v2/brands${this.buildQuery(params)}`;
      const res = await this.axios.get(url);

      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  /** JWT-only compact brand list for form dropdowns (no brand.read). */
  async getSelector(params = {}) {
    try {
      const url = `${this.baseURL}/api/v2/brands/selector${this.buildQuery(params)}`;
      const res = await this.axios.get(url);

      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getByCategory(categoryId, params = {}) {
    try {
      return await this.getSelector({
        ...params,
        categoryId,
      });
    } catch (err) {
      throw err;
    }
  }

  async getOne(id) {
    try {
      const url = `${this.baseURL}/api/v2/brands/${id}`;
      const res = await this.axios.get(url);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async create(payload) {
    try {
      const url = `${this.baseURL}/api/v2/brands`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async update(id, payload) {
    try {
      const url = `${this.baseURL}/api/v2/brands/${id}`;
      const res = await this.axios.put(url, payload, this.multipartConfig);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async checkDuplicate({ categoryId, name, ignoreId = null }) {
    const url = `${this.baseURL}/api/v2/brands/check-duplicate`;

    const res = await this.axios.post(url, {
      categoryId,
      name,
      ignoreId,
    });

    return res.data;
  }

  async delete(id) {
    try {
      const url = `${this.baseURL}/api/v2/brands/${id}`;
      const res = await this.axios.delete(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }
}

export default BrandService;
