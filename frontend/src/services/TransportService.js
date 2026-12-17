import ServiceBase from "./ServiceBase";

class TransportService extends ServiceBase {
  async getVehicleActiveList() {
    const url = `${this.transportURL}/api/get-vehicle-active-list`;
    const response = await this.transportAxios.get(url);

    // Different axios instances in this codebase unwrap responses
    // differently (some interceptors already strip the outer `.data`).
    // Try both shapes so this keeps working regardless of which one
    // `transportAxios` happens to be.
    const rawList =
      response?.data?.data ?? response?.data ?? response ?? [];

    return this.normalizeList(rawList).map((vehicle) => ({
      value: String(vehicle.id),
      label:
        vehicle.numberPlate ||
        vehicle.tVehicleNo ||
        `Vehicle ${vehicle.id}`,
    }));
  }

  async getDriverList() {
    const url = `${this.transportURL}/api/get-driver-list`;
    const response = await this.transportAxios.get(url);

    return this.normalizeList(response?.data?.data).map((driver) => ({
      value: String(driver.employeeId ?? driver.id),
      label:
        driver.employeeName ||
        driver.name ||
        `Driver ${driver.employeeId ?? driver.id}`,
    }));
  }

  // Mechanics are sourced from the same driver-list endpoint as drivers.
  async getMechanicList() {
    return this.getDriverList();
  }

  //  filter by `sectorName`

  async getEmployeeList(sectorName = null) {
    const url = `${this.transportURL}/api/get-employee-list`;
    const response = await this.transportAxios.get(url);

    let employees = this.normalizeList(response?.data?.data);

    if (sectorName) {
      const target = String(sectorName).trim().toLowerCase();
      employees = employees.filter(
        (employee) =>
          String(employee.sectorName || "").trim().toLowerCase() === target,
      );
    }

    return employees.map((employee) => ({
      value: String(employee.employeeId ?? employee.id),
      label:
        employee.employeeName ||
        employee.name ||
        `Employee ${employee.employeeId ?? employee.id}`,
      sectorName: employee.sectorName || "",
      departmentName: employee.departmentName || "",
      designationName: employee.designationName || "",
      status: employee.status || "",
    }));
  }

  // Backs the multi-select "Problem Type" field.
  async getIssueTypeList() {
    const url = `${this.transportURL}/api/get-issue-type-list`;
    const response = await this.transportAxios.get(url);

    return this.normalizeList(response?.data?.data).map((type) => ({
      value: String(type.id),
      label: type.name,
    }));
  }

  // Backs the Scrap Sale "Registered buyer" select (buyers are wastage dealers).
  // Served by the sales server (salesURL), not the transport server.
  async getWastageDealerList() {
    const url = `${this.salesURL}/api/get-wastage-dealer-list`;
    const response = await this.salesAxios.get(url);

    return this.normalizeList(response?.data?.data ?? response?.data ?? []).map((dealer) => ({
      id: dealer.id,
      value: String(dealer.id),
      tradeName: dealer.tradeName || "",
      dealerCode: dealer.dealerCode || "",
      contactPerson: dealer.contactPerson || "",
      phone: dealer.phone || dealer.alterPhone || "",
      address: dealer.address || "",
      zoneName: dealer.zoneName || dealer.zone?.zoneName || "",
    }));
  }
}

export default TransportService;