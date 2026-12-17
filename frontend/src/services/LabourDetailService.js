import ServiceBase from './ServiceBase';

class LabourDetailService extends ServiceBase {
  async getAll(
    labourId = '',
    depotId = '',
    transactionId = '',
    workType = '',
    transactionType = '',
    status = '',
    start = '',
    end = ''
  ) {
    try {
      const url = `${this.baseURL}/api/v2/lab-details?labourId=${
        labourId || ''
      }&depotId=${depotId || ''}&transactionId=${
        transactionId || ''
      }&workType=${workType || ''}&transactionType=${
        transactionType || ''
      }&status=${status}&startDate=${start || ''}&endDate=${end || ''}`;
      const res = await this.axios.get(url);
      console.log(res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getOne(id) {
    try {
      const url = `${this.baseURL}/api/v2/lab-details/${id}`;
      const res = await this.axios.get(url);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async create(payload) {
    try {
      const url = `${this.baseURL}/api/v2/lab-details`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async update(id, payload) {
    try {
      const url = `${this.baseURL}/api/v2/lab-details/${id}`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async delete(id) {
    try {
      const url = `${this.baseURL}/api/v2/lab-details/${id}`;
      const res = await this.axios.delete(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async updateStatus(id, status) {
    try {
      const payload = { status };
      const url = `${this.baseURL}/api/v2/lbd/status/update/${id}`;
      const res = await this.axios.post(url, payload);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }
}

export default LabourDetailService;
