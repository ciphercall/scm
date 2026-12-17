import ServiceBase from "./ServiceBase";

class FrightRulesService extends ServiceBase {
  

async getAll(params = {}) {
  try {
    const url = `${this.baseURL}/api/v2/freight-rules`;
    const res = await this.axios.get(url, { params });
    return res?.data; 
    // return res?.data?.data || [];
  } catch (err) {
    throw err;
  }
}

  async getOne(id) {
    try {
      const url = `${this.baseURL}/api/v2/freight-rules/${id}`;
      const res = await this.axios.get(url);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async create(payload) {
    try {
      const url = `${this.baseURL}/api/v2/freight-rules`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async update(id, payload) {
    try {
      const url = `${this.baseURL}/api/v2/freight-rules/${id}`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }




  async delete(id) {
    try {
      const url = `${this.baseURL}/api/v2/freight-rules/${id}`;
      const res = await this.axios.delete(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }


   async updateStatus(id, status) {
    try {
      const payload = { status };
      const url = `${this.baseURL}/api/v2/freight/status/update/${id}`;
      const res = await this.axios.post(url, payload);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

}

export default FrightRulesService;
