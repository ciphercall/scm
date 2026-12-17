import ServiceBase from "./ServiceBase";

class VendorContractItemService extends ServiceBase {
  async getAll() {
    try {
      const url = `${this.baseURL}/api/v2/vendor-contract-items`;
      const res = await this.axios.get(url);

      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getOne(id) {
    try {
      const url = `${this.baseURL}/api/v2/vendor-contract-items/${id}`;
      const res = await this.axios.get(url);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async create(payload) {
    try {
      const url = `${this.baseURL}/api/v2/vendor-contract-items`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async update(id, payload) {
    try {
      const url = `${this.baseURL}/api/v2/vendor-contract-items/${id}`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async delete(id) {
    try {
      const url = `${this.baseURL}/api/v2/vendor-contract-items/${id}`;
      const res = await this.axios.delete(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async getByContract(contractId) {
    try {
      const url = `${this.baseURL}/api/v2/vendor-contract-items/contract/${contractId}`;
      const res = await this.axios.get(url);
      //console.log(res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getByProduct(productId) {
    try {
      const url = `${this.baseURL}/api/v2/vendor-contract-items/product/${productId}`;
      const res = await this.axios.get(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

}

export default VendorContractItemService;
