import ServiceBase from './ServiceBase';

class DashboardService extends ServiceBase {
  async getList() {
    try {
      const url = `${this.baseURL}/api/v2/get/useracti_list`;
      const res = await this.axios.get(url);

      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getSectorEmpcount() {
    try {
      const url = `${this.baseURL}/api/v2/employee/count`;
      const res = await this.axios.get(url);

      return res?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getAttendanceSummary() {
    try {
      const url = `${this.baseURL}/api/v2/get/attendance`;
      const res = await this.axios.get(url);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getBazarDepositSummary() {
    try {
      const url = `${this.baseURL}/api/v2/get/sectorWiseBazarAmount`;
      const res = await this.axios.get(url);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getBazarDepositBalance() {
    try {
      const url = `${this.baseURL}/api/v2/bazar-balance`;
      const res = await this.axios.get(url);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async cacheClear() {
    try {
      const url = `${this.baseURL}/api/v2/clear`;
      const res = await this.axios.get(url, { prefetchCacheBypass: true });
      ServiceBase.clearSharedCache();
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getNoticeDashboard() {
    try {
      const url = `${this.baseURL}/api/v2/get-notice-dashboard`;
      const res = await this.axios.get(url);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async empSync() {
    try {
      const url = `${this.baseURL}/api/v2/sync-sales-employees`;
      const res = await this.axios.get(url, { prefetchCacheBypass: true });
      ServiceBase.clearSharedCache();

      console.log('✅ Sync successful:', res.data);
      return res?.data || {};
    } catch (err) {
      //console.error('Sync failed:', err);
      console.error('❌ Sync failed:', err?.response?.data || err.message);
      throw err;
    }
  }
}
export default DashboardService;
