import ServiceBase from './ServiceBase';

class BankListService extends ServiceBase {
  normalizeBankListResponse(response) {
    const data = this.normalizeList(response?.data?.data ?? response?.data);
    const meta = this.normalizePaginationMeta(response?.data?.meta, {
      currentPage: 1,
      lastPage: 1,
      perPage: data.length,
      total: data.length,
    });

    return { data, meta };
  }

  async getPage(
    bankName = '',
    bankBranch = '',
    bankaAccountType = '',
    accountNo = '',
    status = '',
    page = 1,
    limit = 25
  ) {
    const url = `${this.baseURL}/api/v2/bank-lists${this.buildQuery({
      bankName,
      bankBranch,
      bankaAccountType,
      accountNo,
      status,
      page,
      per_page: limit,
      limit,
    })}`;
    const res = await this.axios.get(url);

    return this.normalizeBankListResponse(res);
  }

  async getAll(
    bankName = '',
    bankBranch = '',
    bankaAccountType = '',
    accountNo = '',
    status = '',
    page = 1,
    limit = 200
  ) {
    try {
      const res = await this.getPage(
        bankName,
        bankBranch,
        bankaAccountType,
        accountNo,
        status,
        page,
        limit,
      );

      return res.data;
    } catch (err) {
      throw err;
    }
  }

  async getOne(id) {
    try {
      const url = `${this.baseURL}/api/v2/bank-lists/${id}`;
      const res = await this.axios.get(url);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async create(payload) {
    try {
      const url = `${this.baseURL}/api/v2/bank-lists`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async update(id, payload) {
    try {
      const url = `${this.baseURL}/api/v2/bank-lists/${id}`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async delete(id) {
    try {
      const url = `${this.baseURL}/api/v2/bank-lists/${id}`;
      const res = await this.axios.delete(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async updateStatus(id, status) {
    try {
      const payload = { status };
      const url = `${this.baseURL}/api/v2/bnk/status/update/${id}`;
      const res = await this.axios.post(url, payload);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async getBankList() {
    try {
      const url = `${this.baseURL}/api/v2/get-bank-list`;
      const res = await this.axios.get(url);
      //console.log(res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getSalesInvoiceData(id) {
    try {
      const url = `${this.baseURL}/api/v2/get-sales-data?dealerId=${id}`;
      const res = await this.axios.get(url);
      //console.log(res);
      return res?.data;
    } catch (err) {
      throw err;
    }
  }
}

export default BankListService;
