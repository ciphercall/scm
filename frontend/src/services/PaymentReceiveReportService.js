import { toast } from 'react-toastify';
import ServiceBase from './ServiceBase';

class PaymentReceiveReportService extends ServiceBase {
  normalizeReportResponse(response) {
    const data = this.normalizeList(response?.data?.data ?? response?.data);
    const meta = this.normalizePaginationMeta(response?.data?.meta, {
      currentPage: 1,
      lastPage: 1,
      perPage: data.length,
      total: data.length,
    });

    return { data, meta };
  }

  buildReportQuery(params = {}) {
    return this.buildQuery({
      companyId: params.companyId,
      recType: params.recType,
      chartOfHeadId: params.chartOfHeadId,
      paymentFor: params.paymentFor,
      paymentType: params.paymentType,
      status: params.status,
      startDate: params.startDate,
      endDate: params.endDate,
      page: params.page,
      per_page: params.limit ?? params.perPage,
      limit: params.limit ?? params.perPage,
      forPrint: params.forPrint ? 1 : undefined,
    });
  }

  async getReport(params = {}) {
    const url = `${this.baseURL}/api/v2/payment-receive-reports${this.buildReportQuery(params)}`;
    const res = await this.axios.get(url);
    return this.normalizeReportResponse(res);
  }

  async getAllPre(
    companyId = '',
    recType = '',
    chartOfHeadId = '',
    paymentFor = '',
    paymentType = '',
    status = '',
    start = '',
    end = '',
    page = 1,
    limit = 10
  ) {
    return this.getReport({
      companyId,
      recType,
      chartOfHeadId,
      paymentFor,
      paymentType,
      status,
      startDate: start,
      endDate: end,
      page,
      limit,
    });
  }

  async getAll(
    companyId = '',
    recType = '',
    chartOfHeadId = '',
    paymentFor = '',
    paymentType = '',
    status = '',
    start = '',
    end = ''
  ) {
    const response = await this.getReport({
      companyId,
      recType,
      chartOfHeadId,
      paymentFor,
      paymentType,
      status,
      startDate: start,
      endDate: end,
      forPrint: true,
      limit: 1000,
    });

    return response.data;
  }
}

export default PaymentReceiveReportService;
