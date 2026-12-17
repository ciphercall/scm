import { toast } from 'react-toastify';
import ServiceBase from './ServiceBase';

class DealerLedgerService extends ServiceBase {
  async dealerLedgerReport(payload) {
    try {
      const { chartOfHeadId, fromDate, toDate } = payload;
      const url = `${this.baseURL}/api/v2/dealer-ledger-report/${chartOfHeadId}`;
      const res = await this.axios.post(url, { fromDate, toDate });
      return res?.data?.data || { previousBalance: 0, reportData: [] };
    } catch (err) {
      throw err;
    }
  }

  async chartOfHeadLedgerReport(payload) {
    try {
      const {
        chartOfHeadId,
        fromDate,
        toDate,
        page = 1,
        limit = 100,
        forPrint = false,
        includeDetails = false,
      } = payload;
      const url = `${this.baseURL}/api/v2/chart-of-head-ledger-report/${chartOfHeadId}`;
      const res = await this.axios.post(url, {
        fromDate,
        toDate,
        page,
        limit,
        forPrint,
        includeDetails,
      });
      const data = res?.data?.data || { previousBalance: 0, pageOpeningBalance: 0, reportData: [] };
      const meta = this.normalizePaginationMeta(res?.data?.meta, {
        currentPage: page,
        perPage: limit,
        total: data.reportData?.length || 0,
      });

      return { ...data, meta };
    } catch (err) {
      throw err;
    }
  }
}

export default DealerLedgerService;
