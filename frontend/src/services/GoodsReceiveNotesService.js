import ServiceBase from "./ServiceBase";

class GoodsReceiveNotesService extends ServiceBase {
  async getAll(params = {}) {
    const {
      companyId = "",
      vendorId = "",
      status = "",
      page = 1,
      limit = 50,
    } = params;

    const url = `${this.baseURL}/api/v2/grn?companyId=${companyId}&vendorId=${vendorId}&status=${status}&page=${page}&limit=${limit}`;
    const res = await this.axios.get(url);
    return res?.data;
  }

  async getOne(id) {
    const url = `${this.baseURL}/api/v2/grn/${id}`;
    const res = await this.axios.get(url);
    return res?.data?.data;
  }

  deprecatedMutation() {
    throw new Error(
      "Legacy GoodsReceiveNotesService mutation methods are disabled. Use GrnService QC-first endpoints instead.",
    );
  }

  async create() {
    this.deprecatedMutation();
  }

  async update() {
    this.deprecatedMutation();
  }

  async delete() {
    this.deprecatedMutation();
  }

  async createFromPo() {
    this.deprecatedMutation();
  }

  async addItem() {
    this.deprecatedMutation();
  }

  async updateItem() {
    this.deprecatedMutation();
  }

  async removeItem() {
    this.deprecatedMutation();
  }

  async receive() {
    this.deprecatedMutation();
  }

  async verify() {
    this.deprecatedMutation();
  }

  async complete() {
    this.deprecatedMutation();
  }

  async cancel() {
    this.deprecatedMutation();
  }

  async getQcInspections() {
    this.deprecatedMutation();
  }

  async getPutaways() {
    this.deprecatedMutation();
  }

  async print() {
    this.deprecatedMutation();
  }
}

export default GoodsReceiveNotesService;
