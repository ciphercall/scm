import { useEffect, useMemo, useState } from "react";
import DashboardHubService from "../services/DashboardHubService";

const dashboardHubService = new DashboardHubService();

export default function useDashboardMeta() {
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const reload = useMemo(
    () => async () => {
      setLoading(true);
      setError("");
      try {
        const payload = await dashboardHubService.getMeta();
        setMeta(payload);
      } catch (requestError) {
        setError(requestError?.message || "Unable to load dashboard configuration.");
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    reload();
  }, [reload]);

  return { meta, loading, error, reload };
}
