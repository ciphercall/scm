import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import SectorService, { sectorCodeOf, sectorLabel } from "@/services/SectorService";

const EMPTY_MAP = new Map();

function toSectorId(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function pushCodeEntry(map, id, code) {
  if (id == null || code === "") {
    return;
  }

  const key = String(id);
  if (!map.has(key)) {
    map.set(key, code);
  }
}

/**
 * Build a `Map<sectorId, sectorCode>` from any sector-ish list
 * (getSecList / getAll / getSectorFilterList / getSelector payloads).
 */
export function buildSectorCodeMap(list = []) {
  const byId = new Map();

  (Array.isArray(list) ? list : []).forEach((item) => {
    const code = sectorCodeOf(item);
    if (code === "") {
      return;
    }

    pushCodeEntry(byId, toSectorId(item?.id ?? item?.value), code);
    pushCodeEntry(byId, toSectorId(item?.sectorId ?? item?.sector_id), code);
    pushCodeEntry(byId, toSectorId(item?.sector?.id), code);
  });

  return byId;
}

/**
 * Resolve the read-only cross-project `sectorCode` for rows that only carry a
 * sector id or a sector name.
 *
 * Loads the sector catalog once (getSecList, falling back to getAll) and
 * exposes id-based and name-based lookups plus ready-made label helpers.
 *
 * @param {object} [options]
 * @param {boolean} [options.enabled=true] skip the fetch when false
 * @param {Array}   [options.list]         caller-supplied sector list (skips fetch)
 */
export default function useSectorCodeMap(options = {}) {
  const { enabled = true, list: providedList = null } = options;
  const serviceRef = useRef(null);
  const [sectors, setSectors] = useState([]);
  const [status, setStatus] = useState("idle");

  if (!serviceRef.current) {
    serviceRef.current = new SectorService();
  }

  const hasProvidedList = Array.isArray(providedList);

  useEffect(() => {
    if (hasProvidedList) {
      return undefined;
    }
    if (!enabled) {
      setStatus("idle");
      return undefined;
    }

    let cancelled = false;

    const load = async () => {
      setStatus("loading");

      try {
        const service = serviceRef.current;
        let result = null;

        if (typeof service?.getSecList === "function") {
          result = await service.getSecList();
        }
        if (!Array.isArray(result) || result.length === 0) {
          result = await service.getAll();
        }

        if (cancelled) {
          return;
        }

        setSectors(Array.isArray(result) ? result : []);
        setStatus("ready");
      } catch (error) {
        if (cancelled) {
          return;
        }
        // A missing code is not an error the page should surface; stay silent
        // and let callers render `—`.
        console.warn("[useSectorCodeMap] sector code lookup unavailable", error);
        setSectors([]);
        setStatus("error");
      }
    };

    load();

    return () => {
      cancelled = true;
    };
  }, [enabled, hasProvidedList]);

  const source = hasProvidedList ? providedList : sectors;

  const byId = useMemo(
    () => (source && source.length ? buildSectorCodeMap(source) : EMPTY_MAP),
    [source],
  );

  const byName = useMemo(() => {
    const map = new Map();

    (Array.isArray(source) ? source : []).forEach((item) => {
      const code = sectorCodeOf(item);
      if (code === "") {
        return;
      }
      ["name", "salesPointName", "sectorName"].forEach((key) => {
        const name =
          typeof item?.[key] === "string" ? item[key].trim().toLowerCase() : "";
        if (!name || map.has(name)) {
          return;
        }
        map.set(name, code);
      });
    });

    return map;
  }, [source]);

  const codeFor = useCallback(
    (sectorId) => {
      const id = toSectorId(sectorId);
      if (id == null) {
        return "";
      }
      return byId.get(String(id)) ?? "";
    },
    [byId],
  );

  const codeForName = useCallback(
    (sectorName) => {
      const key = typeof sectorName === "string" ? sectorName.trim().toLowerCase() : "";
      if (!key) {
        return "";
      }
      return byName.get(key) ?? "";
    },
    [byName],
  );

  /**
   * `Name (code)` for a row that may carry only an id or only a name.
   * Returns "" when nothing can be resolved so callers can render `—`.
   */
  const labelFor = useCallback(
    (sectorId, sectorName = "") => {
      const code = codeFor(sectorId) || codeForName(sectorName);

      return sectorLabel({ name: sectorName, sectorCode: code }, "");
    },
    [codeFor, codeForName],
  );

  return { byId, byName, sectors: source, status, codeFor, codeForName, labelFor };
}
