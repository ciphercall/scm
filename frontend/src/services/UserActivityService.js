import ServiceBase from './ServiceBase';

class UserActivityService extends ServiceBase {
  async getAll(user_id, user_name, module_name) {
    try {
      // Modify URL like this
      const url = `${this.baseURL}/api/v2/get/list?user_id=${
        user_id || ''
      }&user_name=${user_name || ''}&module_name=${module_name || ''}`;

      const res = await this.axios.get(url);

      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }
  // async getList() {
  //   try {
  //     const url = `${this.baseURL}/api/v2/get/useracti_list`;
  //     const res = await this.axios.get(url);

  //     return res?.data?.data || [];
  //   } catch (err) {
  //     throw err;
  //   }
  // }
  async getOne(id) {
    try {
      const url = `${this.baseURL}/api/v2/get/list/${id}`;
      const res = await this.axios.get(url);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async deleteAll() {
    try {
      const url = `${this.baseURL}/api/v2/delete/user/list`;
      const res = await this.axios.delete(url);
      return res?.data;
    } catch (err) {
      throw err;
    }
  }
}
export default UserActivityService;
