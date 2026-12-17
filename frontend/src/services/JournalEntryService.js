import { toast } from 'react-toastify';
import ServiceBase from './ServiceBase';

class JournalEntryService extends ServiceBase {
  normalizeJournalEntryResponse(response, fallback = {}) {
    const data = this.normalizeList(response?.data?.data ?? response?.data);
    const meta = this.normalizePaginationMeta(response?.data?.meta, {
      currentPage: fallback.page,
      perPage: fallback.limit,
      total: data.length,
    });

    return { data, meta };
  }

  async getPage(
    voucherNo = '',
    companyId = '',
    debitHeadId = '',
    creditHeadId = '',
    status = '',
    start = '',
    end = '',
    page = 1,
    limit = 25
  ) {
    const url = `${this.baseURL}/api/v2/journal-entries${this.buildQuery({
      voucherNo,
      companyId,
      debitHeadId,
      creditHeadId,
      status,
      startDate: start,
      endDate: end,
      page,
      per_page: limit,
      limit,
    })}`;
    const res = await this.axios.get(url);

    return this.normalizeJournalEntryResponse(res, { page, limit });
  }

  async getAll(
    voucherNo = '',
    companyId = '',
    debitHeadId = '',
    creditHeadId = '',
    status = '',
    start = '',
    end = '',
    page = 1,
    limit = 200
  ) {
    try {
      const response = await this.getPage(
        voucherNo,
        companyId,
        debitHeadId,
        creditHeadId,
        status,
        start,
        end,
        page,
        limit,
      );

      return response.data;
    } catch (err) {
      throw err;
    }
  }

  async getOne(id) {
    try {
      const url = `${this.baseURL}/api/v2/journal-entries/${id}`;
      const res = await this.axios.get(url);
      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async create(payload) {
    try {
      const url = `${this.baseURL}/api/v2/journal-entries`;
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
      const url = `${this.baseURL}/api/v2/journal-entries/${id}/update`;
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
      const url = `${this.baseURL}/api/v2/journal-entries/${id}`;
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

  async autoGenerateJournalVouNo() {
    try {
      const url = `${this.baseURL}/api/v2/auto-gen-jre-vou-no`;
      const res = await this.axios.get(url);
      //console.log(res);
      return res?.data?.voucherNo || null;
    } catch (err) {
      throw err;
    }
  }

  async updateStatus(payload) {
    try {
      // const payload = { status };
      const url = `${this.baseURL}/api/v2/journal-entries/update-status`;
      const res = await this.axios.post(url, payload);
      return res?.data;
    } catch (err) {
      throw err;
    }
  }
}

export default JournalEntryService;
