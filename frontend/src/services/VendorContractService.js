import ServiceBase from "./ServiceBase";

class VendorContractService extends ServiceBase {
  async getAll(
    vendor_id = "",
    contract_no = "",
    company_id = "",
    status = "",
  ) {
    try {
      const url = `${this.baseURL}/api/v2/vendor-contracts?vendor_id=${
        vendor_id || ""
      }&contract_no=${contract_no || ""}&company_id=${company_id || ""}&status=${status || ""}`;
      const res = await this.axios.get(url);
      //return res?.data?.data || [];

     return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getOne(id) {
    try {
      const url = `${this.baseURL}/api/v2/vendor-contracts/${id}`;
      const res = await this.axios.get(url);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async create(payload) {
    try {
      const url = `${this.baseURL}/api/v2/vendor-contracts`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  // async update(id, payload) {
  //   try {
  //     const url = `${this.baseURL}/api/v2/vendor-contracts/${id}`;
  //     const res = await this.axios.post(url, payload, this.multipartConfig);

  //     return res?.data;
  //   } catch (err) {
  //     throw err;
  //   }
  // }

  async update(id, payload) {
  try {
    const url = `${this.baseURL}/api/v2/vendor-contracts/${id}`;
    
    let formData;
    if (!(payload instanceof FormData)) {
      formData = new FormData();
      Object.entries(payload).forEach(([key, value]) => {
        if (typeof value === 'object' && value !== null) {
          formData.append(key, JSON.stringify(value));
        } else {
          formData.append(key, value ?? "");
        }
      });
    } else {
      formData = payload;
    }

    const res = await this.axios.post(url, formData, this.multipartConfig);

    return res?.data;
  } catch (err) {
    throw err;
  }
}

  async delete(id) {
    try {
      const url = `${this.baseURL}/api/v2/vendor-contracts/${id}`;
      const res = await this.axios.delete(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }



  async getByVendor(vendorId) {
    try {
      const url = `${this.baseURL}/api/v2/vendor-contracts/vendor/${vendorId}`;
      const res = await this.axios.get(url);
      //console.log(res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getActive() {
    try {
      const url = `${this.baseURL}/api/v2/vendor-contracts/active/list`;
      const res = await this.axios.get(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async getExpiring(days) {
    try {
      const url = `${this.baseURL}/api/v2/vendor-contracts/expiring/${days}`;
      const res = await this.axios.get(url);
      console.log("for s", res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

   async renew(contractId) {
    try {
      const url = `${this.baseURL}/api/v2/vendor-contracts/${contractId}/renew`;
      const res = await this.axios.post(url);
      console.log("for s", res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }
}

export default VendorContractService;
