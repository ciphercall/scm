import ServiceBase from "./ServiceBase";

class VendorCategoryCapabilitiesService extends ServiceBase {
  async getAll(
    vendor_id = "",
    category_id = "",
    vendor_group = "",
    capability_level = "",
  ) {
    try {
      const url = `${this.baseURL}/api/v2/vendor-capabilities?vendor_id=${
        vendor_id || ""
      }&category_id=${category_id || ""}&vendor_group=${vendor_group || ""}&capability_level=${
        capability_level || ""
      }`;
      const res = await this.axios.get(url);
      //return res?.data?.data || [];

     return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getOne(id) {
    try {
      const url = `${this.baseURL}/api/v2/vendor-capabilities/${id}`;
      const res = await this.axios.get(url);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async create(payload) {
    try {
      const url = `${this.baseURL}/api/v2/vendor-capabilities`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async update(id, payload) {
    try {
      const url = `${this.baseURL}/api/v2/vendor-capabilities/${id}`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async delete(id) {
    try {
      const url = `${this.baseURL}/api/v2/vendor-capabilities/${id}`;
      const res = await this.axios.delete(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  

  async getByVendor(vendorId) {
    try {
      const url = `${this.baseURL}/api/v2/vendor-capabilities/vendor/${vendorId}`;
      const res = await this.axios.get(url);
      //console.log(res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getByCategory(categoryId) {
    try {
      const url = `${this.baseURL}/api/v2/vendor-capabilities/category/${categoryId}`;
      const res = await this.axios.get(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async getByProduct(productId) {
    try {
      const url = `${this.baseURL}/api/v2/vendor-capabilities/product/${productId}`;
      const res = await this.axios.patch(url);
      console.log("for s", res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }
}

export default VendorCategoryCapabilitiesService;
