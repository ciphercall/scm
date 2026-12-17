import ServiceBase from "./ServiceBase";

class UomGroupService extends ServiceBase {
  async getAll(params = {}) {
    const url = `${this.baseURL}/api/v2/uom-groups${this.buildQuery(params)}`;
    const res = await this.axios.get(url);
    const payload = res?.data?.data ?? res?.data ?? [];

    return Array.isArray(payload) ? payload : [];
  }

  async getSelector(params = {}) {
    const url = `${this.baseURL}/api/v2/uom-groups/selector${this.buildQuery(params)}`;
    const res = await this.axios.get(url);
    const payload = res?.data?.data ?? res?.data ?? [];
    return Array.isArray(payload) ? payload : [];
  }

  async getOne(id) {
    const url = `${this.baseURL}/api/v2/uom-groups/${id}`;
    const res = await this.axios.get(url);
    return res?.data?.data || res?.data;
  }

  async getUnits(id) {
    const url = `${this.baseURL}/api/v2/uom-groups/${id}/units`;
    const res = await this.axios.get(url);
    return res?.data?.data || res?.data || [];
  }

  async create(payload) {
    const url = `${this.baseURL}/api/v2/uom-groups`;
    const res = await this.axios.post(url, payload);
    return res?.data?.data;
  }

  async update(id, payload) {
    const url = `${this.baseURL}/api/v2/uom-groups/${id}`;
    const res = await this.axios.put(url, payload);
    return res?.data?.data || res?.data;
  }

  async delete(id) {
    const url = `${this.baseURL}/api/v2/uom-groups/${id}`;
    const res = await this.axios.delete(url);
    return res?.data;
  }
}

export default UomGroupService;
