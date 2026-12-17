import ServiceBase from './ServiceBase';

class AccountClassService extends ServiceBase {
  async getAll(filters = {}) {
    try {
      const params = new URLSearchParams();
      if (filters?.search) params.append("search", filters.search);
      const query = params.toString();
      const url = `${this.baseURL}/api/v2/acc-class${query ? `?${query}` : ""}`;
      const res = await this.axios.get(url);

      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getOne(id) {
    try {
      const url = `${this.baseURL}/api/v2/acc-class/${id}`;
      const res = await this.axios.get(url);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async create(payload) {
    try {
      const url = `${this.baseURL}/api/v2/acc-class`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async update(id, payload) {
    try {
      const url = `${this.baseURL}/api/v2/acc-class/${id}`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async delete(id) {
    try {
      const url = `${this.baseURL}/api/v2/acc-class/${id}`;
      const res = await this.axios.delete(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  // async getGroupsAndSubGroupsBy(id) {
  //   try {
  //     const url = `${this.baseURL}/api/v2/groups-subgroups?id=${id}`;
  //     const res = await this.axios.get(url);
  //     //console.log(res);
  //     return res?.data?.data || [];
  //   } catch (err) {
  //     throw err;
  //   }
  // }

  async getGroupsAndSubGroupsBy(id) {
    try {
      const url = id
        ? `${this.baseURL}/api/v2/groups-subgroups?id=${id}` // Fetch specific class if ID provided
        : `${this.baseURL}/api/v2/groups-subgroups`; // Fetch all classes if ID not provided

      const res = await this.axios.get(url);
      console.log(res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }
}

export default AccountClassService;
