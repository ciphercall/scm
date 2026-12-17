import { useEffect, useState } from "react";
import DashboardHubService from "../services/DashboardHubService";
import { useDashboardFilter } from "../context/DashboardFilterContext";

const dashboardHubService = new DashboardHubService();

export default function useDashboardSection({ tab, sectionKey, fetcher, enabled = true }) {
  const { range, refreshToken } = useDashboardFilter();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(Boolean(enabled));
  const [error, setError] = useState("");

  useEffect(() => {
    if (!enabled || !tab || !sectionKey) {
      setLoading(false);
      return undefined;
    }

    let cancelled = false;

    async function load() {
      setLoading(true);
      setError("");
      try {
        const payload = await fetcher(dashboardHubService, tab, range);
        if (!cancelled) {
          setData(payload);
        }
      } catch (requestError) {
        if (!cancelled) {
          setError(requestError?.message || "Unable to load section data.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [tab, sectionKey, range.startDate, range.endDate, range.companyId, range.sectorId, refreshToken, enabled, fetcher]);

  return { data, loading, error };
}
