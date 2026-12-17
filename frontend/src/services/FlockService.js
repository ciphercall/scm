import ServiceBase from "./ServiceBase";

class FlockService extends ServiceBase {

  /**
   * Fetch paginated flocks for the index table.
   * params: { page, perPage, sectorId, flockType, status, search }
   */
  async getFlocks(params = {}) {
    try {
      const query = this.buildQuery(params);
      const url = `${this.baseURL}/api/v2/flocks${query}`;
      const res = await this.axios.get(url);
      const data = res?.data?.data || [];

      return {
        data,
        meta: res?.data?.meta || {
          current_page: params.page || 1,
          per_page: params.perPage || 15,
          total: data.length,
        },
      };
    } catch (err) {
      throw err;
    }
  }

  async getFlock(id) {
    try {
      const url = `${this.baseURL}/api/v2/flocks/${id}`;
      const res = await this.axios.get(url);
      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async createFlock(payload) {
    try {
      const url = `${this.baseURL}/api/v2/flocks`;
      const res = await this.axios.post(url, payload);
      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async updateFlock(id, payload) {
    try {
      const url = `${this.baseURL}/api/v2/flocks/${id}`;
      const res = await this.axios.post(url, payload);
      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async deleteFlock(id) {
    try {
      const url = `${this.baseURL}/api/v2/flocks/${id}`;
      const res = await this.axios.delete(url);
      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  /**
   * Real flock options for selects/name-resolution, sourced from the live
   * /api/v2/flocks endpoint (unlike getFlockOptionsDemo below, which only
   * ever returns 3 hardcoded rows and can never match a real flockId).
   */
  async getFlockOptions(params = {}) {
    try {
      const { data = [] } = await this.getFlocks({ perPage: 1000, ...params });
      return (data || []).map((item) => ({
        value: String(item.id),
        label: item.flockName || item.name || `Flock #${item.id}`,
        sectorId: item.sectorId ?? item.sector?.id ?? null,
      }));
    } catch (err) {
      throw err;
    }
  }

 async getFlockOptionsDemo() {
  try {
    const demoFlocks = [
      {
        id: 1,
        flockName: "Layer Batch A",
        flockType: "Layer",
        breed: "Hy-Line Brown",
        sectorId: 1,
      },
      {
        id: 2,
        flockName: "Broiler Batch B",
        flockType: "Broiler",
        breed: "Cobb 500",
        sectorId: 1,
      },
      {
        id: 3,
        flockName: "Native Poultry C",
        flockType: "Deshi",
        breed: "Local",
        sectorId: 2,
      },
    ];

    return demoFlocks.map((item) => ({
      value: String(item.id), // was: item.id
      label: `${item.flockName} (${item.flockType}, ${item.breed})`,
      sectorId: item.sectorId,
    }));
  } catch (err) {
    throw err;
  }
}
// vehicle demo data

async getVehicleOptionsDemo() {
  try {
    const demoVehicles = [
      {
        id: 1,
        vehicleNo: "DHAKA-TR-1001",
        vehicleType: "Truck",
        make: "Toyota",
        model: "Hino 300",
        sectorId: 1,
      },
      {
        id: 2,
        vehicleNo: "DHAKA-PK-2002",
        vehicleType: "Pickup",
        make: "Isuzu",
        model: "D-Max",
        sectorId: 1,
      },
      {
        id: 3,
        vehicleNo: "CTG-TR-3003",
        vehicleType: "Truck",
        make: "Mitsubishi",
        model: "Fuso",
        sectorId: 2,
      },
    ];

   return demoVehicles.map((v) => ({
      value: String(v.id), // was: v.id
      label: `${v.vehicleNo} (${v.vehicleType} - ${v.make} ${v.model})`,
      sectorId: v.sectorId,
    }));
  } catch (err) {
    throw err;
  }
}



}

export default FlockService;