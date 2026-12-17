import ServiceBase from './ServiceBase';
import EmployeeService from './EmployeeService';

function toFormData(payload = {}) {
  if (payload instanceof FormData) return payload;

  const form = new FormData();

  Object.entries(payload).forEach(([key, value]) => {
    if (value === undefined || value === null) return;

    if (Array.isArray(value)) {
      value.forEach((item) => {
        if (item === undefined || item === null) return;
        form.append(`${key}[]`, item);
      });
      return;
    }

    form.append(key, value);
  });

  return form;
}

function normalizeUserPayload(payload = {}) {
  const nextPayload = { ...payload };

  if (Array.isArray(nextPayload.approvalCapabilities)) {
    nextPayload.approvalCapabilitiesPayload = JSON.stringify(nextPayload.approvalCapabilities);
    delete nextPayload.approvalCapabilities;
  }

  return nextPayload;
}

class UserService extends ServiceBase {
  /** JWT-only compact user list for form dropdowns (no user.read). */
  async getSelector(params = {}) {
    try {
      const search = new URLSearchParams();
      Object.entries(params || {}).forEach(([key, value]) => {
        if (value === undefined || value === null || value === "") return;
        search.append(key, value);
      });
      const qs = search.toString();
      const url = `${this.baseURL}/api/v2/users/selector${qs ? `?${qs}` : ""}`;
      const res = await this.axios.get(url);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  //filter
  async getAll(username, email, employeeId) {
    try {
      console.log('Fetching user data...');

      const employeeIdValue =
        employeeId && typeof employeeId === 'object' && 'value' in employeeId
          ? employeeId.value
          : employeeId;

      const url = `${this.baseURL}/api/v2/user/list?username=${
        username || ''
      }&email=${email || ''}&employeeId=${employeeIdValue || ''}`;
      const userRes = await this.axios.get(url);
      const payload = userRes?.data;

      // Backend responses vary across endpoints. Support common shapes:
      // - { data: [...] }
      // - { users: [...] }
      // - { data: { data: [...] } } (Laravel ResourceCollection wrapper)
      let users = payload?.data ?? payload?.users ?? [];
      if (users && !Array.isArray(users) && Array.isArray(users?.data)) {
        users = users.data;
      }
      if (!Array.isArray(users)) {
        users = [];
      }

      console.log('User data fetched:', users);

      if (users.length === 0) {
        console.warn('No users found.');
        return [];
      }

      console.log('Fetching employee data...');
      let employeeList = [];
      try {
        const employeeService = new EmployeeService();
        employeeList = await employeeService.getSalesEmpList();
        console.log('Employee data fetched:', employeeList);
      } catch (err) {
        console.warn('Employee lookup failed; continuing without employee names.', err);
      }

      const employeeMap = (employeeList || []).reduce((acc, employee) => {
        acc[employee.employeeId] = employee.employeeName;
        return acc;
      }, {});
      console.log('Employee map created:', employeeMap);

      const mergedUsers = users.map((user) => ({
        ...user,
        employeeName: employeeMap[user.employeeId] || user.employeeName || 'N/A',
      }));

      console.log('Merged user data with employee names:', mergedUsers);
      return mergedUsers;
    } catch (err) {
      console.error('Error in getAll method:', err);
      throw err;
    }
  }

  async getOne(id) {
    try {
      const url = `${this.baseURL}/api/v2/user-single/${id}`;
      const res = await this.axios.get(url);

      console.log(res?.data);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async create(payload) {
    try {
      const url = `${this.baseURL}/api/v2/user/store`;
      const res = await this.axios.post(url, toFormData(normalizeUserPayload(payload)), this.multipartConfig);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async update(id, payload) {
    try {
      const url = `${this.baseURL}/api/v2/user/update/${id}`;
      const res = await this.axios.post(url, toFormData(normalizeUserPayload(payload)), this.multipartConfig);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async delete(id) {
    try {
      const url = `${this.baseURL}/api/v2/user/delete/${id}`;
      const res = await this.axios.delete(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async updateStatus(id, status) {
    try {
      // throw new Error('API not implemented!');
      const payload = { status };
      const url = `${this.baseURL}/api/v2/users/status/update/${id}`;
      const res = await this.axios.post(url, payload);
      console.log(res);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async options() {
    try {
      const list = await this.getAll();
      const optList = list?.map((item) => ({
        value: item?.id,
        label: item?.name,
      }));
      return optList;
    } catch (err) {
      throw err;
    }
  }
}

export default UserService;
