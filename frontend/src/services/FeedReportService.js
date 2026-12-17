import { toast } from 'react-toastify';
import ServiceBase from './ServiceBase';

class FeedReportService extends ServiceBase {
  async allDealersTargetVsAchievement(payload) {
    try {
      const { dealerId, month, year } = payload;
      const params = new URLSearchParams();

      if (dealerId) params.append('dealerId', dealerId);
      if (month) params.append('month', month);
      if (year) params.append('year', year);

      const url = `${
        this.baseURL
      }/api/v2/feed-report/all-dealers-target-vs-achievement?${params.toString()}`;
      const res = await this.axios.get(url);
      return res?.data || {};
    } catch (err) {
      toast.error('Failed to fetch report');
      throw err;
    }
  }
}

// Export an instance of the service instead of the class itself
export default new FeedReportService();
