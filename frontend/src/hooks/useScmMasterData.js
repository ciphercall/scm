import { useCallback, useEffect, useRef, useState } from "react";
import ScmFoundationService from "@/services/ScmFoundationService";

/**
 * @param {Object} options
 * @param {'core'|'form'|'request-form'|'full'} options.scope
 *   - 'core'  → companies + sectors only (2 API calls)
 *   - 'form'  → companies, sectors, departments, projects, vendors, products (6 API calls)
 *   - 'request-form' → companies, sectors, departments, projects only (4 API calls)
 *   - 'full'  → everything including dashboard metrics (13 API calls)
 */
export default function useScmMasterData({ scope = "full" } = {}) {
  const foundationServiceRef = useRef(null);
  const [masterData, setMasterData] = useState({});
  const [summary, setSummary] = useState({});
  const [selectorOptions, setSelectorOptions] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  if (!foundationServiceRef.current) {
    foundationServiceRef.current = new ScmFoundationService();
  }

  const foundationService = foundationServiceRef.current;

  const loadMasterData = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
    }
    setError("");

    try {
      let nextMasterData;

      if (scope === "core") {
        nextMasterData = await foundationService.getCoreData();
      } else if (scope === "request-form") {
        nextMasterData = await foundationService.getProductRequestFormData();
      } else if (scope === "form") {
        nextMasterData = await foundationService.getFormData();
      } else {
        nextMasterData = await foundationService.getMasterData();
        setSummary(foundationService.getSummary(nextMasterData));
      }

      setMasterData(nextMasterData);
      setSelectorOptions(foundationService.getSelectorOptions(nextMasterData));
    } catch (err) {
      setError(foundationService.getErrorMessage(err, "Failed to load SCM foundation data"));
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, [foundationService, scope]);

  useEffect(() => {
    loadMasterData();
  }, [loadMasterData]);

  useEffect(() => {
    let debounceTimer = null;

    const handleVisibilityRefresh = () => {
      if (document.visibilityState !== "visible") {
        return;
      }

      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        loadMasterData({ silent: true });
      }, 2000);
    };

    window.addEventListener("focus", handleVisibilityRefresh);
    document.addEventListener("visibilitychange", handleVisibilityRefresh);

    return () => {
      clearTimeout(debounceTimer);
      window.removeEventListener("focus", handleVisibilityRefresh);
      document.removeEventListener("visibilitychange", handleVisibilityRefresh);
    };
  }, [loadMasterData]);

  return {
    masterData,
    summary,
    selectorOptions,
    loading,
    error,
    reload: loadMasterData,
  };
}
