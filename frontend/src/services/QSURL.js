class QSURL {
  baseURL = '';
  constructor(baseURL = '/', queryString = '') {
    this.baseURL = baseURL + '?';
    this.searchParams = new URLSearchParams(queryString);
  }

  get() {
    return this.baseURL + this.searchParams.toString();
  }

  append(key, value = '') {
    this.searchParams.append(key, value);
    return this;
  }
}

export default QSURL;
