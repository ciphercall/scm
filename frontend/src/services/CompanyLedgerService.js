import { toast } from 'react-toastify';
import ServiceBase from './ServiceBase';

class CompanyLedgerService extends ServiceBase {
  async companyWiseDealerLedgerReport(payload) {
    try {
      const { companyId, fromDate, toDate } = payload;
      const url = `${this.baseURL}/api/v2/company-wise-dealer-ledger-report/${companyId}`;
      const res = await this.axios.post(url, { fromDate, toDate });
      return res?.data?.data || { previousBalance: 0, reportData: [] };
    } catch (err) {
      throw err;
    }
  }
}

export default CompanyLedgerService;
