import ServiceBase from './ServiceBase';

function isFileLike(value) {
  return (
    (typeof File !== 'undefined' && value instanceof File) ||
    (typeof Blob !== 'undefined' && value instanceof Blob)
  );
}

function hasBinaryValue(value) {
  if (isFileLike(value)) {
    return true;
  }

  if (Array.isArray(value)) {
    return value.some(hasBinaryValue);
  }

  if (value && typeof value === 'object') {
    return Object.values(value).some(hasBinaryValue);
  }

  return false;
}

function appendFormValue(form, key, value) {
  if (value === undefined || value === null) {
    return;
  }

  if (Array.isArray(value)) {
    value.forEach((item) => {
      if (item === undefined || item === null) {
        return;
      }

      form.append(`${key}[]`, item);
    });
    return;
  }

  form.append(key, value);
}

function toRequestPayload(payload = {}) {
  if (payload instanceof FormData || !hasBinaryValue(payload)) {
    return payload;
  }

  const form = new FormData();

  Object.entries(payload).forEach(([key, value]) => {
    appendFormValue(form, key, value);
  });

  return form;
}

function normalizePaginatedResponse(payload = {}) {
  return {
    data: payload?.data || [],
    total: payload?.meta?.total || payload?.total || 0,
    currentPage: payload?.meta?.current_page || payload?.current_page || 1,
    lastPage: payload?.meta?.last_page || payload?.last_page || 1,
  };
}

class CreditNotesService extends ServiceBase {
async getAll(params = {}) {
  const{
    vendorId = "",
    companyId = "",
   status = "",
      page = 1,  
      limit = 50 
}= params;
    try {
      const url = `${this.baseURL}/api/v2/credit-notes?vendorId=${
        vendorId || ""
      }&companyId=${companyId || ""}&status=${status || ""}&page=${page}&limit=${limit}`;
      const res = await this.axios.get(url);
       return normalizePaginatedResponse(res?.data); 

    } catch (err) {
      throw err;
    }
  }


  async getOne(id) {
    try {
      const url = `${this.baseURL}/api/v2/credit-notes/${id}`;
      const res = await this.axios.get(url);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async create(payload) {
    try {
      const url = `${this.baseURL}/api/v2/credit-notes`;
      const res = await this.axios.post(url, toRequestPayload(payload));

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async update(id, payload) {
    try {
      const url = `${this.baseURL}/api/v2/credit-notes/${id}`;
      const res = await this.axios.put(url, toRequestPayload(payload));

      return res?.data?.data || res?.data;
    } catch (err) {
      throw err;
    }
  }

  async delete(id) {
    try {
      const url = `${this.baseURL}/api/v2/credit-notes/${id}`;
      const res = await this.axios.delete(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async updateStatus(id, status) {
    try {
      const payload = { status };
      const url = `${this.baseURL}/api/v2/credit/status/update/${id}`;
      const res = await this.axios.post(url, payload);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

}

export default CreditNotesService;