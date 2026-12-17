import ServiceBase from "./ServiceBase";

class projectservice extends ServiceBase {
 

async getAll(params = {}) {
  try {
    const url = `${this.baseURL}/api/v2/projects${this.buildQuery(params)}`;
    
    const res = await this.axios.get(url);
    return res?.data; 
    // return res?.data?.data || [];
  } catch (err) {
    throw err;
  }
}

  async getSelector(params = {}) {
    try {
      const url = `${this.baseURL}/api/v2/projects/selector${this.buildQuery(params)}`;
      const res = await this.axios.get(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async getOne(id) {
    try {
      const url = `${this.baseURL}/api/v2/projects/${id}`;
      const res = await this.axios.get(url);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async create(payload) {
    try {
      const url = `${this.baseURL}/api/v2/projects`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

async update(id, payload) {
  try {
    const url = `${this.baseURL}/api/v2/projects/${id}`;

    const body = { ...payload, _method: "PUT" };
    const res = await this.axios.post(url, body);

    return res?.data?.data;
  } catch (err) {
    throw err;
  }
}



  async delete(id) {
    try {
      const url = `${this.baseURL}/api/v2/projects/${id}`;
      const res = await this.axios.delete(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  
}

export default projectservice;
