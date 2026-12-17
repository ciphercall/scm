import ServiceBase from "./ServiceBase";
import { normalizeSector, toNumber, unwrapPaginatedItems } from "./ScmBatch12Utils";

class VehicleService extends ServiceBase {
  normalizeRecord(record = {}) {
    const sector = normalizeSector(record?.sector);

    return {
      ...record,
      id: record?.id || null,
      companyId: record?.companyId || null,
      vehicleNo: record?.vehicleNo || "",
      vehicleType: record?.vehicleType || "",
      make: record?.make || "",
      model: record?.model || "",
      registrationNo: record?.registrationNo || "",
      driverName: record?.driverName || "",
      driverPhone: record?.driverPhone || "",
      status: record?.status || "active",
      sectorId: record?.sectorId || sector.id,
      sectorName: sector.name,
    };
  }

  normalizeRecords(records = []) {
    return this.normalizeList(records).map((entry) => this.normalizeRecord(entry));
  }

  async getAll(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/vehicles${this.buildQuery(params)}`,
    );
    const payload = response?.data?.data || response?.data || {};
    const normalized = this.normalizeRecords(payload?.data || payload);
    return unwrapPaginatedItems({ ...payload, data: normalized }, (value) => value);
  }

  async getSelector(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/vehicles/selector${this.buildQuery(params)}`,
    );
    return this.normalizeRecords(response?.data?.data || []);
  }

  async getOne(id) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/vehicles/${id}`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async create(values = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/vehicles`, values);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async update(id, values = {}) {
    const response = await this.axios.put(`${this.baseURL}/api/v2/vehicles/${id}`, values);
    return this.normalizeRecord(this.unwrapData(response) || { id, ...values });
  }

  async syncFromTransport(payload = {}) {
    const res = await this.axios.post(`${this.baseURL}/api/v2/vehicles/sync-transport`, payload);
    return res?.data || {};
  }

  /**
   * Companies the signed-in user may run a vehicle sync against.
   * Raw API rows: [{ id, nameEn, nameBn, label, status }]
   */
  async getSyncCompanies() {
    const res = await this.axios.get(`${this.baseURL}/api/v2/vehicles/sync-companies`);
    return res?.data?.data || [];
  }

  /**
   * Persist the user's default company for vehicle sync.
   * Returns { defaultCompanyId, company: { id, label } }.
   */
  async setSyncCompany(companyId) {
    const res = await this.axios.put(`${this.baseURL}/api/v2/vehicles/sync-company`, { companyId });
    return res?.data?.data || {};
  }
}

export default VehicleService;
