import ServiceBase from "./ServiceBase";

class LabourInfoService extends ServiceBase {
  async getAll(
    concernPerson = "",
    depotId = "",
    paymentCycle = "",
    status = "",
    start = "",
    end = ""
  ) {
    try {
      const url = `${this.baseURL}/api/v2/lab-infos?concernPerson=${
        concernPerson || ""
      }&depotId=${depotId || ""}&paymentCycle=${
        paymentCycle || ""
      }&status=${status}&startDate=${start || ""}&endDate=${end || ""}`;
      const res = await this.axios.get(url);
      console.log(res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getOne(id) {
    try {
      const url = `${this.baseURL}/api/v2/lab-infos/${id}`;
      const res = await this.axios.get(url);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async create(payload) {
    try {
      const url = `${this.baseURL}/api/v2/lab-infos`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async update(id, payload) {
    try {
      const url = `${this.baseURL}/api/v2/lab-infos/${id}`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async delete(id) {
    try {
      const url = `${this.baseURL}/api/v2/lab-infos/${id}`;
      const res = await this.axios.delete(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async updateStatus(id, status) {
    try {
      const payload = { status };
      const url = `${this.baseURL}/api/v2/lbi/status/update/${id}`;
      const res = await this.axios.post(url, payload);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async getLabInfoList() {
    try {
      const url = `${this.baseURL}/api/v2/get-lab-info-list`;
      const res = await this.axios.get(url);
      //console.log(res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }
  async generatePaymentInfo(payload) {
    try {
      const url = `${this.baseURL}/api/v2/labour-payment-generate`;
      const res = await this.axios.post(url, payload);
      return res.data;
    } catch (err) {
      throw err;
    }
  }
}

export default LabourInfoService;
