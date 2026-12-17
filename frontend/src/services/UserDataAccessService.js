import ServiceBase from "./ServiceBase";

class UserDataAccessService extends ServiceBase {
  async getAll() {
    try {
      const url = `${this.baseURL}/api/v2/user-data-access`;
      const res = await this.axios.get(url);
      return this.unwrapCollection(res);
    } catch (err) {
      throw err;
    }
  }

  async getUserAccess(userId) {
    try {
      const url = `${this.baseURL}/api/v2/user-data-access/user/${userId}`;
      const res = await this.axios.get(url);
      return this.unwrapCollection(res);
    } catch (err) {
      throw err;
    }
  }
}

export default UserDataAccessService;