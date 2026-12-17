import ServiceBase from './ServiceBase';

class CategoryService extends ServiceBase {
  async getAll(page = 1, limit = 200) {
    try {
      const url = `${this.baseURL}/api/v2/categories?page=${page}&limit=${limit}`;
      const res = await this.axios.get(url);

      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  // Lightweight selector for category dropdowns (id, name, status, companyId)
  async getSelector(params = {}) {
    try {
      const search = new URLSearchParams();
      Object.entries(params || {}).forEach(([key, value]) => {
        if (value === undefined || value === null || value === '') return;
        search.append(key, value);
      });
      const qs = search.toString();
      const url = `${this.baseURL}/api/v2/categories/selector${qs ? `?${qs}` : ''}`;
      const res = await this.axios.get(url);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getOne(id) {
    try {
      const url = `${this.baseURL}/api/v2/categories/${id}`;
      const res = await this.axios.get(url);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async create(payload) {
    try {
      const url = `${this.baseURL}/api/v2/categories`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async update(id, payload) {
    try {
      const url = `${this.baseURL}/api/v2/categories/${id}`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async delete(id) {
    try {
      const url = `${this.baseURL}/api/v2/categories/${id}`;
      const res = await this.axios.delete(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async updateStatus(id, status) {
    try {
      const payload = { status };
      const url = `${this.baseURL}/api/v2/cat/status/update/${id}`;
      const res = await this.axios.post(url, payload);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async getCateList() {
    try {
      const url = `${this.baseURL}/api/v2/get-cate-list`;
      const res = await this.axios.get(url);
      //console.log(res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  // async options() {
  //   try {
  //     const list = await this.getAll();
  //     const optionList = list?.map((item) => ({
  //       value: item?.id,
  //       label: item?.name,
  //     }));

  //     return optionList;
  //   } catch (err) {
  //     console.log(err);
  //   }
  // }
  async options() {
    try {
      const list = await this.getAll();
      const optionList = list
        ?.filter((item) => item?.status === 'active')
        .map((item) => ({
          value: item?.id,
          label: item?.name,
        }));

      return optionList;
    } catch (err) {
      console.log(err);
    }
  }
}

export default CategoryService;
