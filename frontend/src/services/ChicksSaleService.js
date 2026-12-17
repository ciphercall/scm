import { toast } from "react-toastify";
import EmployeeService from "./EmployeeService";
import ServiceBase from "./ServiceBase";

class ChicksSaleService extends ServiceBase {
  async getAll(
    chicksId = "",
    dealerId = "",
    bookingId = "",
    salesPointId = "",
    salesPerson = "",
    childCategoryId = "",
    pId = "",
    routeIds = [], // array
    status = "",
    start = "",
    end = "",
    page = 1,
    limit = 200,
  ) {
    try {
      console.log("Fetching chicks sales...");
      // RouteIds query string
      const routeQuery = routeIds.map((id) => `routeIds[]=${id}`).join("&");

      const url = `${this.baseURL}/api/v2/chicks-orders?chicksId=${chicksId}&dealerId=${dealerId}&bookingId=${bookingId}&salesPointId=${salesPointId}&salesPerson=${salesPerson}&childCategoryId=${childCategoryId}&pId=${pId}&status=${status}&startDate=${start}&endDate=${end}&page=${page}&limit=${limit}${routeQuery ? "&" + routeQuery : ""}`;

      const res = await this.axios.get(url);
      //console.log(res);
      const mergedData = res?.data?.data || [];
      return {
        mergedData,
        total: res?.data?.meta?.total,
        returns: res?.data?.returns,
      };
    } catch (err) {
      throw err;
    }
  }

  async getOne(id) {
    try {
      const url = `${this.baseURL}/api/v2/chicks-orders/${id}`;
      const res = await this.axios.get(url);
      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async create(payload) {
    try {
      const url = `${this.baseURL}/api/v2/chicks-orders`;
      const res = await this.axios.post(url, payload, this.multipartConfig);
      // console.log("res from create", res);
      toast.success(res?.data?.message);
      return res?.data?.data;
    } catch (err) {
      toast.error(err.message);
      throw err;
    }
  }

  async update(id, payload) {
    try {
      const url = `${this.baseURL}/api/v2/chicks-orders/${id}`;
      const res = await this.axios.post(url, payload, this.multipartConfig);
      if (res?.data?.message) {
        toast.success(res?.data?.message);
      } else if (res?.message) {
        toast.success(res?.message);
      }
      return res?.data;
    } catch (err) {
      toast.error(err.message);
      throw err;
    }
  }

  async delete(id) {
    try {
      const url = `${this.baseURL}/api/v2/chicks-orders/${id}`;
      const res = await this.axios.delete(url);
      if (res?.data?.message) {
        toast.success(res?.data?.message);
      } else if (res?.message) {
        toast.success(res?.message);
      }
      return res?.data;
    } catch (err) {
      toast.error(err.message);
      throw err;
    }
  }

  async updateStatus(id, status) {
    try {
      const payload = { status };
      const url = `${this.baseURL}/api/v2/cho/status/update/${id}`;
      const res = await this.axios.post(url, payload);
      if (res?.data?.message) {
        toast.success(res?.data?.message);
      } else if (res?.message) {
        toast.success(res?.message);
      }
      return res?.data;
    } catch (err) {
      toast.error(err.message);
      throw err;
    }
  }

  async getChicksOrderList() {
    try {
      const url = `${this.baseURL}/api/v2/get-chicks-order-list`;
      const res = await this.axios.get(url);
      //console.log(res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getChicksOrderById(id) {
    try {
      const url = `${this.baseURL}/api/v2/chicks-orders/${id}`;
      const res = await this.axios.get(url);

      return res?.data?.data; // Return order details
    } catch (err) {
      console.error("Error fetching order by ID:", err);
      throw err;
    }
  }

  async getChicksSaleShortSummary() {
    try {
      const url = `${this.baseURL}/api/v2/chicks-sale-short-summary`;
      const res = await this.axios.get(url);
      //console.log(res);
      return res?.data;
    } catch (err) {
      toast.error(err.message);
      throw err;
    }
  }
}

export default ChicksSaleService;
