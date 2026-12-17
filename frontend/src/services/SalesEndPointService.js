import ServiceBase from "./ServiceBase";

class SalesEndPointService extends ServiceBase {


async getAll(params = {}) {
  try {
    const {
      companyId = "",
      productId = "",
      unitId = "",
      page = 1,  
      limit = 50 
    } = params;

const url = `${this.baseURL}/api/v2/inventories?companyId=${companyId}&productId=${productId}&unitId=${unitId}&page=${page}&limit=${limit}`;
    // const url = `${this.baseURL}/api/v2/inventories`;
    
    const res = await this.axios.get(url);
    return res?.data; 
    // return res?.data?.data || [];
  } catch (err) {
    throw err;
  }
}

  async getOne(id) {
    try {
      const url = `${this.baseURL}/api/v2/inventories/${id}`;
      const res = await this.axios.get(url);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async create(payload) {
    try {
      const url = `${this.baseURL}/api/v2/inventories`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async update(id, payload) {
    try {
      const url = `${this.baseURL}/api/v2/inventories/${id}`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }




  async delete(id) {
    try {
      const url = `${this.baseURL}/api/v2/inventories/${id}`;
      const res = await this.axios.delete(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  //  async updateStatus(payload) {
  //   try {
  //     // const payload = { status };
  //     const url = `${this.baseURL}/api/v2/journal-entries/update-status`;
  //     console.log('Payload: in', payload); // Debugging
  //     const res = await this.axios.post(url, payload);
  //     console.log('Response:', res.data); // Debugging
  //     return res?.data;
  //   } catch (err) {
  //     console.error('Error:', err.response?.data || err.message);
  //     throw err;
  //   }
  // }


   async getCurrentStock(id) {
    try {
      // const payload = { status };
      const url = `${this.baseURL}/api/v2/inventories/${id}`;
      const res = await this.axios.get(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

   async getCategoryWiseStock(id) {
    try {
      // const payload = { status };
      const url = `${this.baseURL}/api/v2/inventories/${id}`;
      const res = await this.axios.get(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

   async trackSupplyByUnit(unitId) {
    try {
      // const payload = { status };
      const url = `${this.baseURL}/api/v2/inventories/${unitId}`;
      const res = await this.axios.get(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

 
}

export default SalesEndPointService;
