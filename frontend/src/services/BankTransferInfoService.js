import { toast } from 'react-toastify';
import ServiceBase from './ServiceBase';

class BankTransferInfoService extends ServiceBase {
  normalizeBankTransferResponse(response) {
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
    btrId = '',
    modeOfTransfer = '',
    status = '',
    start = '',
    end = '',
    page = 1,
    limit = 25
  ) {
    const url = `${this.baseURL}/api/v2/bt-infos${this.buildQuery({
      btrId,
      modeOfTransfer,
      status,
      startDate: start,
      endDate: end,
      page,
      per_page: limit,
      limit,
    })}`;
    const res = await this.axios.get(url);

    return this.normalizeBankTransferResponse(res);
  }

  async getAll(
    btrId = '',
    modeOfTransfer = '',
    status = '',
    start = '',
    end = '',
    page = 1,
    limit = 200
  ) {
    try {
      const res = await this.getPage(
        btrId,
        modeOfTransfer,
        status,
        start,
        end,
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
      const url = `${this.baseURL}/api/v2/bt-infos/${id}`;
      const res = await this.axios.get(url);
      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async create(payload) {
    try {
      const url = `${this.baseURL}/api/v2/bt-infos`;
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
      const url = `${this.baseURL}/api/v2/bt-infos/${id}`;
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
      const url = `${this.baseURL}/api/v2/bt-infos/${id}`;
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
      const url = `${this.baseURL}/api/v2/bti/status/update/${id}`;
      const res = await this.axios.post(url, payload);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async autoGenerateNextBtrId() {
    try {
      const url = `${this.baseURL}/api/v2/auto-gen-next-btr-id`;
      const res = await this.axios.get(url);
      //console.log(res);
      return res?.data?.btrId || null;
    } catch (err) {
      throw err;
    }
  }
}

export default BankTransferInfoService;
