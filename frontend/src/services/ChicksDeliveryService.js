import ServiceBase from "./ServiceBase";

class ChicksDeliveryService extends ServiceBase {
  // async getAll(
  //   dealerId = "",
  //   saleId = "",
  //   childCategoryId = "",
  //   pId = "",
  //   status = "",
  //   start = "",
  //   end = "",
  //   page = 1,
  //   limit = 100,
  // ) {
  //   try {
  //     const url = `${this.baseURL}/api/v2/deliveries?dealerId=${
  //       dealerId || ""
  //     }&saleId=${saleId || ""}&childCategoryId=${childCategoryId}&pId=${pId}&status=${status}&startDate=${
  //       start || ""
  //     }&endDate=${end || ""}&page=${page}&limit=${limit}`;
  //     const res = await this.axios.get(url);

  //     //return res?.data?.data || [];
  //     const mergedData = res?.data?.data || [];
  //     const total = res?.data?.meta?.total || 0;

  //     return { mergedData, total };
  //   } catch (err) {
  //     throw err;
  //   }
  // }

  async getAll({
    dealerId = "",
    saleId = "",
    pId = "",
    childCategoryId = "",
    routeId = "",
    startDate = "",
    endDate = "",
    status = "", // pending, approved, delivered, cancelled
    limit = 50,
    page = 1,
  } = {}) {
    try {
      const params = new URLSearchParams();
      if (dealerId) params.append("dealerId", dealerId);
      if (saleId) params.append("saleId", saleId);
      if (pId) params.append("pId", pId);
      if (childCategoryId) params.append("childCategoryId", childCategoryId);

      if (Array.isArray(routeId)) {
        routeId.forEach((id) => {
          if (id) params.append("routeId[]", id);
        });
      } else if (routeId) {
        params.append("routeId", routeId);
      }

      if (startDate) params.append("startDate", startDate);
      if (endDate) params.append("endDate", endDate);
      if (status) params.append("status", status);

      params.append("limit", limit);
      params.append("page", page);

      const url = `${this.baseURL}/api/v2/deliveries?${params.toString()}`;
      const res = await this.axios.get(url);

      const mergedData = res?.data?.data || [];
      const total = res?.data?.meta?.total || 0;
      const meta = res?.data?.meta || {};

      return { mergedData, total, meta };
    } catch (err) {
      throw err;
    }
  }

  async getOne(id) {
    try {
      const url = `${this.baseURL}/api/v2/deliveries/${id}`;
      const res = await this.axios.get(url);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async create(payload) {
    try {
      const url = `${this.baseURL}/api/v2/deliveries`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async update(id, payload) {
    try {
      const url = `${this.baseURL}/api/v2/deliveries/${id}`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async updateDeliveryInfoBulk(items) {
    const url = `${this.baseURL}/api/v2/update-delivery-info-bulk`;
    const res = await this.axios.post(url, { items });
    return res?.data;
  }

  async delete(id) {
    try {
      const url = `${this.baseURL}/api/v2/deliveries/${id}`;
      const res = await this.axios.delete(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async updateStatus(id, status) {
    try {
      const payload = { status };
      const url = `${this.baseURL}/api/v2/dlv/status/update/${id}`;
      const res = await this.axios.post(url, payload);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async updateMultiStatus(payload) {
    try {
      const url = `${this.baseURL}/api/v2/c-deliveries/multi-status`;
      const res = await this.axios.post(url, payload);
      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async getFilteredDeliveries({ sectorId, routeId, invoiceDate }) {
    try {
      const params = new URLSearchParams();

      if (sectorId) params.append("sectorId", sectorId);
      if (routeId) params.append("routeId", routeId);
      if (invoiceDate) params.append("invoiceDate", invoiceDate); // format YYYY-MM-DD

      const url = `${this.baseURL}/api/v2/get-deliveries?${params.toString()}`;
      const res = await this.axios.get(url);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getRouteSaleQty({
    routeId,
    routeIds,
    startDate,
    endDate,
    pId,
    status,
  } = {}) {
    try {
      const params = new URLSearchParams();

      // single route
      if (routeId !== undefined && routeId !== null && routeId !== "") {
        params.append("routeId", String(routeId));
      }

      // multiple routes
      if (Array.isArray(routeIds) && routeIds.length) {
        routeIds.forEach((rid) => {
          if (rid !== undefined && rid !== null && rid !== "") {
            params.append("routeId[]", String(rid));
          }
        });
      }

      if (startDate) params.append("startDate", startDate); // YYYY-MM-DD
      if (endDate) params.append("endDate", endDate); // YYYY-MM-DD
      if (pId) params.append("pId", String(pId));
      if (status) params.append("status", status);

      const url = `${this.baseURL}/api/v2/get-routesale?${params.toString()}`;
      const res = await this.axios.get(url);

      // API shape: { message, data: [...], meta: {...} }
      return {
        rows: res?.data?.data || [],
        meta: res?.data?.meta || {},
        message: res?.data?.message || "Success",
      };
    } catch (err) {
      // bubble up or normalize
      throw err;
    }
  }

  // get sale according to delivery
  async getSaleAccroding(id) {
    try {
      const url = `${this.baseURL}/api/v2/deliveries/by-sale/${id}`;
      const res = await this.axios.get(url);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async updateSingleOrMulti(payload, usePutOverride = false) {
    try {
      const url = `${this.baseURL}/api/v2/update-single-or-multi`;
      const body = usePutOverride ? { ...payload, _method: "PUT" } : payload;
      const res = await this.axios.post(url, body); // JSON post
      return res?.data;
    } catch (err) {
      throw err;
    }
  }
}

export default ChicksDeliveryService;
