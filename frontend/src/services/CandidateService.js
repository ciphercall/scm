import ServiceBase from './ServiceBase';

class CandidateService extends ServiceBase {
  // Accept the params in here like this
  async getAll(
    candidateCode = '',
    circularId = '',
    fullName = '',
    phoneNumber = '',
    status = ''
  ) {
    try {
      // Modify URL like this
      const url = `${this.baseURL}/api/v2/candidate?candidateCode=${
        candidateCode || ''
      }&circularId=${circularId || ''}&fullName=${
        fullName || ''
      }&phoneNumber=${phoneNumber || ''}&status=${status || ''}`;

      const res = await this.axios.get(url);
      console.log(res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }

  async getOne(id) {
    try {
      const url = `${this.baseURL}/api/v2/candidate/${id}`;
      const res = await this.axios.get(url);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async create(payload) {
    try {
      const url = `${this.baseURL}/api/v2/candidate`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data?.data;
    } catch (err) {
      throw err;
    }
  }

  async update(id, payload) {
    try {
      const url = `${this.baseURL}/api/v2/candidate/${id}`;
      const res = await this.axios.post(url, payload, this.multipartConfig);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async delete(id) {
    try {
      const url = `${this.baseURL}/api/v2/candidate/${id}`;
      const res = await this.axios.delete(url);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async updateStatus(id, status) {
    try {
      const payload = { status };
      const url = `${this.baseURL}/api/v2/can/status/update/${id}`;
      const res = await this.axios.post(url, payload);

      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  async selectedCandidate() {
    try {
      const url = `${this.baseURL}/api/v2/selectedcandidate`;
      const res = await this.axios.get(url);
      //console.log(res);
      return res?.data?.data || [];
    } catch (err) {
      throw err;
    }
  }
}

export default CandidateService;
