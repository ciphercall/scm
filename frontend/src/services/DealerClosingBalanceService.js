import { toast } from "react-toastify";
import ServiceBase from "./ServiceBase";

class DealerClosingBalanceService extends ServiceBase {
  async getDealerClosingBalanceReport(payload) {
    try {
      const { dealerType, zoneId, dealerGroup } = payload;
      const url = `${this.baseURL}/api/v2/dealer-closing-balance-report`;

      // Check if at least one of the filters is provided
      // if (!dealerType && !zoneId && !dealerGroup) {
      //   throw new Error(
      //     'At least one filter parameter (dealerType, zoneId, or dealerGroup) is required.'
      //   );
      // }

      const res = await this.axios.post(url, {
        dealerType,
        zoneId,
        dealerGroup,
      });

      return res?.data?.data || [];
    } catch (err) {
      toast.error(
        `Error fetching dealer closing balance report: ${err.message}`,
      );
      throw err;
    }
  }

  // onlyEgg
  async getEggDealerClosingBalanceReport(filters = {}) {
    try {
      const queryParams = new URLSearchParams(filters).toString();
      const url = `${this.baseURL}/api/v2/getEggDealerClosingBalance?${queryParams}`;
      const res = await this.axios.get(url);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }
  // onlyFeed
  // async getFeedDealerClosingBalanceReportOld(filters = {}) {
  //   try {
  //     const queryParams = new URLSearchParams(filters).toString();
  //     const url = `${this.baseURL}/api/v2/getFeedDealerClosingBalance?${queryParams}`;
  //     const res = await this.axios.get(url);
  //     return res?.data?.data || [];
  //   } catch (err) {
  //     throw err;
  //   }
  // }

  async getFeedDealerClosingBalanceReport(filters = {}) {
    try {
      const params = new URLSearchParams(
        Object.entries(filters).filter(
          ([, v]) => v !== "" && v !== null && v !== undefined,
        ),
      ).toString();

      const url = `${this.baseURL}/api/v2/getFeedDealerClosingBalance?${params}`;
      const res = await this.axios.get(url);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  // onlyChicks
  // async getChicksDealerClosingBalanceReport(filters = {}) {
  //   try {
  //     const queryParams = new URLSearchParams(filters).toString();
  //     const url = `${this.baseURL}/api/v2/getChicksDealerClosingBalance?${queryParams}`;
  //     const res = await this.axios.get(url);
  //     return res?.data?.data || [];
  //   } catch (err) {
  //     throw err;
  //   }
  // }

  async getChicksDealerClosingBalanceReport(filters = {}) {
    try {
      const params = new URLSearchParams(
        Object.entries(filters).filter(
          ([, v]) => v !== "" && v !== null && v !== undefined,
        ),
      ).toString();

      const url = `${this.baseURL}/api/v2/getChicksDealerClosingBalance?${params}`;
      const res = await this.axios.get(url);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getDealerPaymentStatementReport(filters = {}) {
    try {
      const params = new URLSearchParams(
        Object.entries(filters).filter(
          ([, v]) => v !== "" && v !== null && v !== undefined,
        ),
      ).toString();

      const url = `${this.baseURL}/api/v2/get-dealer-payment-statement?${params}`;
      const res = await this.axios.get(url);

      return res?.data || {};
    } catch (err) {
      throw err;
    }
  }

  async getDealerPaymentStatementsBulk(dealerIds = []) {
    try {
      const ids = Array.isArray(dealerIds)
        ? dealerIds.join(",")
        : String(dealerIds || "");
      const url = `${this.baseURL}/api/v2/get-dealer-payment-statements-bulk?dealerIds=${encodeURIComponent(ids)}`;
      const res = await this.axios.get(url);
      return res?.data || {};
    } catch (err) {
      throw err;
    }
  }

  // onlyFertilizer
  async getFzDealerClosingBalanceReport(filters = {}) {
    try {
      const queryParams = new URLSearchParams(filters).toString();
      const url = `${this.baseURL}/api/v2/getFzDealerClosingBalance?${queryParams}`;
      const res = await this.axios.get(url);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  // only supplier,transporter
  async getSpDealerClosingBalanceReport(filters = {}) {
    try {
      const queryParams = new URLSearchParams(filters).toString();
      const url = `${this.baseURL}/api/v2/getSpDealerClosingBalance?${queryParams}`;
      const res = await this.axios.get(url);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  // only customer,partner
  async getCsDealerClosingBalanceReport(filters = {}) {
    try {
      const queryParams = new URLSearchParams(filters).toString();
      const url = `${this.baseURL}/api/v2/getCsDealerClosingBalance?${queryParams}`;
      const res = await this.axios.get(url);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }
}

export default DealerClosingBalanceService;
