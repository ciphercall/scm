import ServiceBase from "./ServiceBase";
import EmployeeService from "./EmployeeService";

class DealerService extends ServiceBase {
  async getAll(
    dealerCode = "",
    bnEnName = "",
    phone = "",
    zoneId = "",
    districtId = "",
    dealerType = "",
    dealerGroup = "",
    status = "",
  ) {
    try {
      const url = `${this.baseURL}/api/v2/dealers?dealerCode=${
        dealerCode || ""
      }&bnEnName=${bnEnName || ""}&phone=${phone || ""}&zoneId=${
        zoneId || ""
      }&districtId=${districtId || ""}&dealerType=${
        dealerType || ""
      }&dealerGroup=${dealerGroup || ""}&status=${status || ""}`;
      const res = await this.axios.get(url);
      //return res?.data?.data || [];

      const dealers = res?.data?.data || [];
      const employeeService = new EmployeeService();
      const employeeList = await employeeService.getSalesEmpList();

      const employeeMap = employeeList.reduce((acc, employee) => {
        acc[employee.employeeId] = employee.employeeName;
        return acc;
      }, {});
      console.log("Employee map created:", employeeMap);

      // Merge employee names with feed orders
      const mergedData = dealers.map((del) => ({
        ...del,
        employeeName: employeeMap[del.salesPerson] || "N/A",
      }));
      console.log("Merged Dealer with employee names:", mergedData);

      //return mergedData;
      return { mergedData, total: res?.data?.meta?.total };
    } catch (err) {
      throw err;
    }
  }

  async getOne(id) {
    try {
      const url = `${this.baseURL}/api/v2/dealers/${id}`;
      const res = await this.axios.get(url);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async create(payload) {
    try {
      const url = `${this.baseURL}/api/v2/dealers`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async update(id, payload) {
    try {
      const url = `${this.baseURL}/api/v2/dealers/${id}`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async delete(id) {
    try {
      const url = `${this.baseURL}/api/v2/dealers/${id}`;
      const res = await this.axios.delete(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async updateStatus(id, status) {
    try {
      const payload = { status };
      const url = `${this.baseURL}/api/v2/del/status/update/${id}`;
      const res = await this.axios.post(url, payload);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async getDealList() {
    try {
      const url = `${this.baseURL}/api/v2/get-deal-list`;
      const res = await this.axios.get(url);
      //console.log(res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getEggDealList() {
    try {
      const url = `${this.baseURL}/api/v2/get-egg-deal-list`;
      const res = await this.axios.get(url);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getFeedDealList() {
    try {
      const url = `${this.baseURL}/api/v2/get-feed-deal-list`;
      const res = await this.axios.get(url);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getDealerBalance(dealerId) {
    try {
      const url = `${this.baseURL}/api/v2/get-dealer-current-balance/${dealerId}`;
      const res = await this.axios.get(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async getServiceDealList() {
    try {
      const url = `${this.baseURL}/api/v2/get-service-deal-list`;
      const res = await this.axios.get(url);
      console.log("for s", res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getSupplierTransporterDealList() {
    try {
      const url = `${this.baseURL}/api/v2/get-st-deal-list`;
      const res = await this.axios.get(url);
      //console.log(res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getCustomerPartnerDealList() {
    try {
      const url = `${this.baseURL}/api/v2/get-cp-deal-list`;
      const res = await this.axios.get(url);
      //console.log(res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getDealerFeedChicksBalance(dealerId) {
    try {
      const url = `${this.baseURL}/api/v2/get-dealer-fc-current-balance/${dealerId}`;
      const res = await this.axios.get(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }
}

export default DealerService;
