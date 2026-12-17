import ServiceBase from "./ServiceBase";

class AccountLedgerNameService extends ServiceBase {
  async getAll(code = "", subGroupId = "", name = "") {
    try {
      const url = `${this.baseURL}/api/v2/acc-ledger-name?code=${
        code || ""
      }&subGroupId=${subGroupId || ""}&name=${name || ""}`;
      const res = await this.axios.get(url);

      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  // Lightweight selector for ledger dropdowns; minimal columns, no eager loads
  async getSelector(params = {}) {
    try {
      const search = new URLSearchParams();
      Object.entries(params || {}).forEach(([key, value]) => {
        if (value === undefined || value === null || value === '') return;
        search.append(key, value);
      });
      const qs = search.toString();
      const url = `${this.baseURL}/api/v2/acc-ledger-name/selector${qs ? `?${qs}` : ''}`;
      const res = await this.axios.get(url);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getOne(id) {
    try {
      const url = `${this.baseURL}/api/v2/acc-ledger-name/${id}`;
      const res = await this.axios.get(url);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async create(payload) {
    try {
      const url = `${this.baseURL}/api/v2/acc-ledger-name`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async update(id, payload) {
    try {
      const url = `${this.baseURL}/api/v2/acc-ledger-name/${id}`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async delete(id) {
    try {
      const url = `${this.baseURL}/api/v2/acc-ledger-name/${id}`;
      const res = await this.axios.delete(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async getAutoCode(classId) {
    try {
      const url = `${this.baseURL}/api/v2/get-auto-code`;

      const formData = new FormData();
      formData.append("classId", classId);

      const res = await this.axios.post(url, formData, this.multipartConfig);
      console.log("API Response:", res);
      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  //
  async getDLedgerNames() {
    try {
      const url = `${this.baseURL}/api/v2/ledger-names/d`;
      const res = await this.axios.get(url);
      console.log(res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getFeedDLedgerNames() {
    try {
      const url = `${this.baseURL}/api/v2/ledger-names/fd`;
      const res = await this.axios.get(url);
      console.log(res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getEggDLedgerNames() {
    try {
      const url = `${this.baseURL}/api/v2/ledger-names/ed`;
      const res = await this.axios.get(url);
      console.log(res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getChicksDLedgerNames() {
    try {
      const url = `${this.baseURL}/api/v2/ledger-names/cd`;
      const res = await this.axios.get(url);
      console.log(res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getCsDLedgerNames() {
    try {
      const url = `${this.baseURL}/api/v2/ledger-names/cs`;
      const res = await this.axios.get(url);
      console.log(res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getSpDLedgerNames() {
    try {
      const url = `${this.baseURL}/api/v2/ledger-names/sp`;
      const res = await this.axios.get(url);
      console.log(res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getAllExpenseNames() {
    try {
      const url = `${this.baseURL}/api/v2/get-all-expense-names`;
      const res = await this.axios.get(url);
      console.log(res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getAllIncomeNames() {
    try {
      const url = `${this.baseURL}/api/v2/get-all-income-names`;
      const res = await this.axios.get(url);
      console.log(res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }
}

export default AccountLedgerNameService;
