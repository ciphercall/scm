import React, { useEffect, useMemo, useState } from "react";
import StockReturnDestinationPicker from "@/components/scm/StockReturnDestinationPicker";
import StockService from "@/services/StockService";
import {
  RETURN_DESTINATION_MAIN,
  RETURN_DESTINATION_SOURCE,
} from "@/utils/stockReturnDestinationUtils";

const stockService = new StockService();

export const DEFAULT_RETURN_DECISION_DESTINATION = {
  returnDestination: RETURN_DESTINATION_SOURCE,
  mainSectorId: null,
};

/** Extra payload for decideItem; only "return_to_stock" carries a destination. */
export function buildReturnDecisionPayload(decision, destination) {
  if (decision !== "return_to_stock") {
    return {};
  }
  return {
    returnDestination:
      destination?.returnDestination || RETURN_DESTINATION_SOURCE,
    mainSectorId:
      destination?.returnDestination === RETURN_DESTINATION_MAIN
        ? Number(destination?.mainSectorId) || null
        : null,
  };
}

/** Returns an error message, or "" when the destination is valid. */
export function validateReturnDecision(decision, destination) {
  if (
    decision === "return_to_stock" &&
    destination?.returnDestination === RETURN_DESTINATION_MAIN &&
    !destination?.mainSectorId
  ) {
    return "Select which main store should receive the returned stock.";
  }
  return "";
}

/**
 * Good, available stock of each product in the destination sector.
 * Shown only when `show` is true (callers pass the "can decide" permission).
 */
export function StockBalanceList({ show = false, lines = [], sectorId, hint = "" }) {
  const productIds = useMemo(
    () =>
      Array.from(
        new Set(
          (lines || [])
            .map((line) => line?.productId)
            .filter((id) => id !== undefined && id !== null && id !== ""),
        ),
      ).map(String),
    [lines],
  );
  const idsKey = productIds.join(",");
  const [balances, setBalances] = useState({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!show || !sectorId || !productIds.length) {
      setBalances({});
      return undefined;
    }
    let cancelled = false;
    setLoading(true);
    (async () => {
      const next = {};
      for (const productId of productIds) {
        try {
          const rows = await stockService.getAllUnpaged({
            productId,
            sectorId,
            stockPool: "available",
            stockCondition: "good",
            availablePoolOnly: true,
          });
          next[productId] = (rows || []).reduce(
            (sum, row) => sum + Number(row.availableQty || 0),
            0,
          );
        } catch {
          next[productId] = null;
        }
      }
      if (!cancelled) {
        setBalances(next);
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show, sectorId, idsKey]);

  if (!show || !productIds.length) {
    return null;
  }

  const seen = new Set();
  const rows = (lines || []).filter((line) => {
    const key = String(line?.productId ?? "");
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return (
    <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-800 dark:bg-emerald-950/30">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
        Stock balance at destination
      </p>
      {!sectorId ? (
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
          {hint || "Select a destination to see the current balance."}
        </p>
      ) : (
        <ul className="mt-1 space-y-0.5">
          {rows.map((line) => {
            const value = balances[String(line.productId)];
            return (
              <li
                key={line.productId}
                className="flex items-center justify-between gap-3 text-xs text-slate-700 dark:text-slate-200"
              >
                <span className="truncate">
                  {line.productName || `Product #${line.productId}`}
                </span>
                <span className="font-semibold">
                  {loading && value === undefined
                    ? "…"
                    : value === null || value === undefined
                      ? "—"
                      : Number(value).toLocaleString()}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/**
 * Total good, available stock of each quarantine line's product (all batches
 * together) in both sectors of the entry: the origin sector and the recheck sector.
 * Shown only when `show` is true (callers pass the "can decide" permission).
 *
 * `sectors` = [{ id, name, label }]; duplicate ids are shown once.
 */
export function QuarantineStockBalances({ show = false, lines = [], sectors = [] }) {
  const sectorList = useMemo(() => {
    const seen = new Set();
    return (sectors || []).filter((sector) => {
      if (!sector?.id || seen.has(String(sector.id))) return false;
      seen.add(String(sector.id));
      return true;
    });
  }, [sectors]);

  const rows = useMemo(() => {
    const seen = new Set();
    return (lines || []).filter((line) => {
      const key = String(line?.productId ?? "");
      if (!line?.productId || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [lines]);

  const key =
    rows.map((line) => line.productId).join("|") +
    "@" +
    sectorList.map((sector) => sector.id).join(",");
  const [balances, setBalances] = useState({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!show || !sectorList.length || !rows.length) {
      setBalances({});
      return undefined;
    }
    let cancelled = false;
    setLoading(true);
    (async () => {
      const next = {};
      for (const line of rows) {
        for (const sector of sectorList) {
          const cell = `${line.productId}:${sector.id}`;
          try {
            const stocks = await stockService.getAllUnpaged({
              productId: line.productId,
              sectorId: sector.id,
              stockPool: "available",
              stockCondition: "good",
              availablePoolOnly: true,
            });
            next[cell] = (stocks || []).reduce(
              (sum, row) => sum + Number(row.availableQty || 0),
              0,
            );
          } catch {
            next[cell] = null;
          }
        }
      }
      if (!cancelled) {
        setBalances(next);
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show, key]);

  if (!show || !rows.length || !sectorList.length) {
    return null;
  }

  const format = (value) =>
    value === null || value === undefined ? "—" : Number(value).toLocaleString();

  return (
    <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-800 dark:bg-emerald-950/30">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
        Total good stock, all batches (available)
      </p>
      <ul className="mt-1 space-y-1">
        {rows.map((line) => (
          <li
            key={line.productId}
            className="flex flex-wrap items-center justify-between gap-x-4 text-xs text-slate-700 dark:text-slate-200"
          >
            <span className="truncate">
              {line.productName || `Product #${line.productId}`}
            </span>
            <span className="font-semibold">
              {sectorList
                .map((sector) => {
                  const value =
                    balances[`${line.productId}:${sector.id}`];
                  const shown =
                    loading && value === undefined ? "…" : format(value);
                  return `${sector.label ? `${sector.label} ` : ""}${sector.name || `#${sector.id}`}: ${shown}`;
                })
                .join(" • ")}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Destination picker + stock balance, shown when "Return to Stock" is decided. */
export default function QuarantineReturnDecisionPanel({
  sourceSectorId,
  sourceSectorName,
  value,
  onChange,
  lines = [],
  showBalance = false,
  disabled = false,
}) {
  const destination = value || DEFAULT_RETURN_DECISION_DESTINATION;
  const balanceSectorId =
    destination.returnDestination === RETURN_DESTINATION_MAIN
      ? destination.mainSectorId || null
      : sourceSectorId || null;

  return (
    <div className="space-y-3 rounded-lg border border-blue-200 bg-blue-50 p-3 dark:border-blue-900/40 dark:bg-blue-900/20">
      <p className="text-sm text-blue-800 dark:text-blue-200">
        <strong>Return to Stock:</strong> choose where this stock should land
        (source sector{" "}
        <span className="font-bold">{sourceSectorName || "selected"}</span> or a
        main store). It is returned there as soon as you confirm.
      </p>
      <StockReturnDestinationPicker
        sourceSectorId={sourceSectorId}
        sourceSectorName={sourceSectorName}
        value={destination}
        onChange={onChange}
        disabled={disabled}
      />
      <StockBalanceList
        show={showBalance}
        lines={lines}
        sectorId={balanceSectorId}
        hint="Select a main store to see its balance."
      />
    </div>
  );
}