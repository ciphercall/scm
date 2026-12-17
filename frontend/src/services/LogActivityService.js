import ServiceBase from "./ServiceBase";

class LogActivityService extends ServiceBase {
  async getAll(user_id, user_name) {
    try {
      // Modify URL like this
      const url = `${this.baseURL}/api/v2/get/log/list?user_id=${
        user_id || ""
      }&user_name=${user_name || ""}`;

      const res = await this.axios.get(url);

      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async delete() {
    try {
      const url = `${this.baseURL}/api/v2/delete/log/list`;
      const res = await this.axios.delete(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async deleteAll() {
    try {
      const url = `${this.baseURL}/api/v2/delete/log/list`;
      const res = await this.axios.delete(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }
}
export default LogActivityService;
