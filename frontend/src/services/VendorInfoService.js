import ServiceBase from "./ServiceBase";

class VendorInfoService extends ServiceBase {
  async getAll(
    vendor_id = "",
    role = "",
    status = "",
  ) {
    try {
      const url = `${this.baseURL}/api/v2/vendor-info?vendor_id=${
        vendor_id || ""
      }&role=${role || ""}&status=${status || ""}`;
      const res = await this.axios.get(url);
      return res?.data?.data || [];

    } catch (err) {
      throw err;
    }
  }

  async getOne(id) {
    try {
      const url = `${this.baseURL}/api/v2/vendor-info/${id}`;
      const res = await this.axios.get(url);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async create(payload) {
    try {
    //   const url = `${this.baseURL}/api/v2/vendor-info`;
    //   const res = await this.axios.post(url, payload, this.multipartConfig);

    //   return res?.data?.data;
    // } catch (err) {
    //   throw err;
    const url = `${this.baseURL}/api/v2/vendor-info`; 
      const res = await this.axios.post(url, payload, this.multipartConfig);
      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async update(id, payload) {
    try {
      const url = `${this.baseURL}/api/v2/vendor-info/${id}`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async delete(id) {
    try {
      const url = `${this.baseURL}/api/v2/vendor-info/${id}`;
      const res = await this.axios.delete(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

 

  async getByVendor(vendorId) {
    try {
      const url = `${this.baseURL}/api/v2/vendor-info/vendor/${vendorId}`;
      const res = await this.axios.get(url);
      //console.log(res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  

  async setDefault(id) {
    try {
      const url = `${this.baseURL}/api/v2/vendor-info/${id}/set-default`;
      const res = await this.axios.get(url);
      console.log("for s", res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }
}

export default VendorInfoService;
