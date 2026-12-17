import ServiceBase from "./ServiceBase";

class VendorService extends ServiceBase {
  // async getAll(
  //   vendor_code = "",
  //   vendor_category = "",
  //   approval_status = "",
  //   risk_level = "",
  //   company_id = "",
  //   vendor_type = "",
  //   status = "",
  // ) {
  //   try {
  //     const url = `${this.baseURL}/api/v2/vendors?vendor_code=${
  //       vendor_code || ""
  //     }&vendor_category=${vendor_category || ""}&approval_status=${approval_status || ""}&risk_level=${
  //       risk_level || ""
  //     }&company_id=${company_id || ""}&vendor_type=${
  //       vendor_type || ""
  //     }&status=${status || ""}`;
  //     const res = await this.axios.get(url);
  //     //return res?.data?.data || [];

  //    return res?.data?.data || [];
  //   } catch (err) {
  //     throw err;
  //   }
  // }

  async getAll(params = {}) {
    try {
      const { page = 1, limit = 500, ...filters } = params;
      const url = `${this.baseURL}/api/v2/vendors${this.buildQuery({ ...filters, page, limit })}`;
      const res = await this.axios.get(url);
      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async getSelector(params = {}) {
    try {
      const {
        vendor_code = "",
        legal_name = "",
        display_name = "",
        vendor_category = "",
        approval_status = "",
        company_id = "",
        vendor_type = "",
        status = "",
        page = 1,
        limit = 500,
      } = params;
      const query = this.buildQuery({
        vendor_code,
        legal_name,
        display_name,
        vendor_category,
        approval_status,
        company_id,
        vendor_type,
        status,
        page,
        limit,
      });
      const url = `${this.baseURL}/api/v2/vendors/selector${query}`;
      const res = await this.axios.get(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async getOne(id) {
    try {
      const url = `${this.baseURL}/api/v2/vendors/${id}`;
      const res = await this.axios.get(url);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  // Returns the full response body ({ message, data, sales_sync }) so callers
  // can surface the best-effort sales-ledger sync result.
  async create(payload) {
    try {
      const url = `${this.baseURL}/api/v2/vendors`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  // async update(id, payload) {
  //   try {
  //     const url = `${this.baseURL}/api/v2/vendors/${id}`;
  //     const res = await this.axios.post(url, payload, this.multipartConfig);

  //     return res?.data;
  //   } catch (err) {
  //     throw err;
  //   }
  // }

  //   async update(id, payload) {
  //   try {
  //     const url = `${this.baseURL}/api/v2/vendors/${id}`;

  //     const formData = new FormData();

  //     Object.keys(payload).forEach((key) => {
  //       const value = payload[key];

  //       if (Array.isArray(value)) {
  //         value.forEach((item, index) => {
  //           formData.append(`${key}[${index}]`, item);
  //         });
  //       } else if (typeof value === "object" && value !== null) {
  //         formData.append(key, JSON.stringify(value));
  //       } else {
  //         formData.append(key, value);
  //       }
  //     });

  //     formData.append("_method", "PUT");

  //     const res = await this.axios.post(url, formData, this.multipartConfig);

  //     return res?.data;
  //   } catch (err) {
  //     throw err;
  //   }
  // }

  async update(id, payload) {
    try {
      const url = `${this.baseURL}/api/v2/vendors/${id}`;
      const res = await this.axios.put(url, payload);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async delete(id) {
    try {
      const url = `${this.baseURL}/api/v2/vendors/${id}`;
      const res = await this.axios.delete(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  // Action

  async getNextId() {
    try {
      const url = `${this.baseURL}/api/v2/vendors/next-id`;
      const res = await this.axios.get(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  //  async approve(id, status) {
  //   try {
  //     const payload = { status };
  //     const url = `${this.baseURL}/api/v2/vendors/${id}/approve`;
  //     const res = await this.axios.post(url, payload);

  //     return res?.data;
  //   } catch (err) {
  //     throw err;
  //   }
  // }

  //  async suspend(id, status) {
  //   try {
  //     const payload = { status };
  //     const url = `${this.baseURL}/api/v2/vendors/${id}/suspend`;
  //     const res = await this.axios.post(url, payload);

  //     return res?.data;
  //   } catch (err) {
  //     throw err;
  //   }
  // }

  //  async blacklist(id, status) {
  //   try {
  //     const payload = { status };
  //     const url = `${this.baseURL}/api/v2/vendors/${id}/blacklist`;
  //     const res = await this.axios.post(url, payload);

  //     return res?.data;
  //   } catch (err) {
  //     throw err;
  //   }
  // }

  async getByCompany(companyId) {
    try {
      const url = `${this.baseURL}/api/v2/vendors/company/${companyId}`;
      const res = await this.axios.get(url);
      //console.log(res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getPerformanceReport(vendorId) {
    try {
      const url = `${this.baseURL}/api/v2/vendors/${vendorId}/performance`;
      const res = await this.axios.get(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  // async updateRiskLevel(id) {
  //   try {
  //     const url = `${this.baseURL}/api/v2/vendors/${id}/risk-level`;
  //     const res = await this.axios.patch(url);
  //     console.log("for s", res);
  //     return res?.data?.data || [];
  //   } catch (err) {
  //     throw err;
  //   }
  // }

  async updateRiskLevel(id, risk_level) {
    try {
      const url = `${this.baseURL}/api/v2/vendors/${id}/risk-level`;
      const res = await this.axios.patch(url, { risk_level });
      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }
  async updateStatus(id, status, area_id) {
    try {
      const payload = { status, area_id }; // 👈 add this
      const url = `${this.baseURL}/api/v2/vendors/status/update/${id}`;

      const res = await this.axios.post(url, payload);
      return res?.data?.data;
    } catch (err) {
      console.error("Update status error:", err?.response || err);
      throw err;
    }
  }

  async updateItemStatus(_requestId, id, status, area_id) {
    return this.updateStatus(id, status, area_id);
  }

  async checkNameExists({ field, name, exclude_id }) {
    const params = new URLSearchParams({ field, name });
    if (exclude_id) params.append("exclude_id", exclude_id);
    const res = await this.http.get(`/vendors/check-name?${params}`);
    return res.data; // { exists, vendor }
  }

  async checkDuplicate({ field, value, exclude_id }) {
    try {
      const query = this.buildQuery({
        field,
        value,
        exclude_id: exclude_id || "",
      });
      const url = `${this.baseURL}/api/v2/vendors/check-duplicate${query}`;
      const res = await this.axios.get(url);

      return res?.data; // { exists, vendor }
    } catch (err) {
      throw err;
    }
  }

  async getQuotations(vendorId, params = {}) {
    const url = `${this.baseURL}/api/v2/quotations${this.buildQuery({
      vendorId,
      page: 1,
      ...params,
    })}`;
    const res = await this.axios.get(url);
    return res?.data?.data || [];
  }

  // Invoice source not yet known — point this at the supplier invoice list
  // endpoint (must accept vendorId). Failure is tolerated by the panel.
  async getInvoices(vendorId, params = {}) {
    const url = `${this.baseURL}/api/v2/supplier-invoices${this.buildQuery({
      vendorId,
      page: 1,
      per_page: params.limit || 100,
      ...params,
    })}`;
    const res = await this.axios.get(url);
    return res?.data?.data || [];
  }

  // Latest purchase orders for a vendor from the normal PO list (the vendor-workflow
  // endpoint only returns documents that have not hit the ledger yet).
  // NOTE: assumes the list accepts vendorId like the quotation list does. The panel
  // also filters the rows by vendor id on the client as a safety net.
  async getPurchaseOrders(vendorId, params = {}) {
    const url = `${this.baseURL}/api/v2/purchase-orders${this.buildQuery({
      vendorId,
      page: 1,
      ...params,
    })}`;
    const res = await this.axios.get(url);
    return res?.data?.data || [];
  }

  
  async getActivity(vendorId, params = {}) {
    const url = `${this.baseURL}/api/v2/vendors/${vendorId}/activity${this.buildQuery(params)}`;
    const res = await this.axios.get(url);
    return res?.data?.data; // { quotations: [], invoices: [] }
  }
}

export default VendorService;
