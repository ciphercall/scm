import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
import SectorService from "@/services/SectorService";
import {
  filterSectorOptionsByAccess,
  isSectorAccessBypass,
  loadAccessibleSectors,
  resolveAccessibleSectorIdSet,
} from "@/utils/scmSectorAccess";

const EMPTY_ROW_ACCESS = [];

/**
 * Stage A accessible sectors for the logged-in user.
 * Prefer this (or SectorService.getSectorFilterList) over getSelector in operational UI.
 */
export default function useAccessibleSectors(rowAccessRecords = EMPTY_ROW_ACCESS) {
  const { user } = useSelector((state) => state.auth);
  const serviceRef = useRef(null);
  const [sectors, setSectors] = useState([]);
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");

  if (!serviceRef.current) {
    serviceRef.current = new SectorService();
  }

  const bypass = useMemo(() => isSectorAccessBypass(user), [user]);
  const allowedIds = useMemo(
    () => resolveAccessibleSectorIdSet(user, rowAccessRecords),
    [user, rowAccessRecords],
  );

  const reload = useCallback(async () => {
    setStatus("loading");
    setError("");

    try {
      const list = await loadAccessibleSectors(
        serviceRef.current,
        user,
        rowAccessRecords,
      );
      setSectors(list);
      setStatus("ready");
    } catch (err) {
      setSectors([]);
      setStatus("error");
      setError(err?.message || "Failed to load accessible sectors");
    }
  }, [user, rowAccessRecords]);

  useEffect(() => {
    reload();
  }, [reload]);

  const filterOptions = useCallback(
    (options = []) =>
      filterSectorOptionsByAccess(options, user, rowAccessRecords),
    [user, rowAccessRecords],
  );

  return {
    user,
    sectors,
    status,
    error,
    bypass,
    allowedIds,
    reload,
    filterOptions,
  };
}
