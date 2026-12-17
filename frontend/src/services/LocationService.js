import ServiceBase from './ServiceBase';

class LocationService extends ServiceBase {
  async getAllCountries() {
    try {
      const url = `${this.baseURL}/api/v2/get-countries`;
      const res = await this.axios.get(url);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getAllDivisions() {
    try {
      const url = `${this.baseURL}/api/v2/get-divisions`;
      const res = await this.axios.get(url);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getOnlyDivisions() {
    try {
      const url = `${this.baseURL}/api/v2/get-only-divisions`;
      const res = await this.axios.get(url);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getDistricts() {
    try {
      const url = `${this.baseURL}/api/v2/get-districts`;
      const res = await this.axios.get(url);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getAllDistricts(divisionId) {
    if (!divisionId) return [];
    try {
      const url = `${this.baseURL}/api/v2/get-districts/${divisionId}`;
      const res = await this.axios.get(url);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getAllUpazilas(districtId) {
    if (!districtId) return [];
    try {
      const url = `${this.baseURL}/api/v2/get-upazilas/${districtId}`;
      const res = await this.axios.get(url);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }
  async getUpazilas() {
    try {
      const url = `${this.baseURL}/api/v2/get-upazilas`;
      const res = await this.axios.get(url);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }
}
export default LocationService;
