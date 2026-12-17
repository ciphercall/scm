import ServiceBase from "./ServiceBase";

class VendorKpiService extends ServiceBase {
  async getAll(
    vendor_id = "",
    vendor_category = "",
    year = "",
    month = "",
    company_id = "",
    
  ) {
    try {
      const url = `${this.baseURL}/api/v2/vendor-kpi?vendor_id=${
        vendor_id || ""
      }&vendor_category=${vendor_category || ""}&year=${year || ""}&month=${
        month || ""
      }&company_id=${company_id || ""}`;
      const res = await this.axios.get(url);
      //return res?.data?.data || [];

     return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getOne(id) {
    try {
      const url = `${this.baseURL}/api/v2/vendor-kpi/${id}`;
      const res = await this.axios.get(url);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  // async getByCompany(companyId) {
  //   try {
  //     const url = `${this.baseURL}/api/v2/vendor-kpi/company/${companyId}`;
  //     const res = await this.axios.get(url);
  //     //console.log(res);
  //     return res?.data?.data || [];
  //   } catch (err) {
  //     throw err;
  //   }
  // }


  
    async getByVendor(vendorId) {
      try {
        const url = `${this.baseURL}/api/v2/vendor-kpi/vendor/${vendorId}`;
        const res = await this.axios.get(url);
        //console.log(res);
        return res?.data?.data || [];
      } catch (err) {
        throw err;
      }
    }

    
    async getByPeriod(year,month) {
      try {
        const url = `${this.baseURL}/api/v2/vendor-kpi/${year}/${month}`;
        const res = await this.axios.get(url);
        //console.log(res);
        return res?.data?.data || [];
      } catch (err) {
        throw err;
      }
    }

      async calculateKpi(vendorId,year,month) {
      try {
        const url = `${this.baseURL}/api/v2/vendor-kpi/${vendorId}/${year}/${month}`;
        const res = await this.axios.get(url);
        //console.log(res);
        return res?.data?.data || [];
      } catch (err) {
        throw err;
      }
    }


  async getTopPerformers(metric) {
    try {
      const url = `${this.baseURL}/api/v2/vendor-kpi/top-performers/${metric}`;
      const res = await this.axios.get(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }
}

export default VendorKpiService;
