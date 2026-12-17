import ServiceBase from "./ServiceBase";

class SalesService extends ServiceBase {
  // Labour information list
  async getLabourInfoList() {
    const url = `${this.salesURL}/api/get-labour-info-data`;
    const response = await this.salesAxios.get(url);

    return this.normalizeList(response?.data?.data).map((labour) => ({
      id: labour.id,
      value: String(labour.id),
      label: labour.labourName || `Labour ${labour.id}`,
      labourName: labour.labourName,
      concernPerson: labour.concernPerson,
      depotId: labour.depotId,
      serial: labour.serial,
      depotName: labour.depot?.name || "",
      unitName: labour.unit?.name || labour.name || "",
      fPrice: Number(labour.fPrice) || 0,
      cPrice: Number(labour.cPrice) || 0,
      oPrice: Number(labour.oPrice) || 0,
      status: labour.status || "",
    }));
  }
}

export default SalesService;

