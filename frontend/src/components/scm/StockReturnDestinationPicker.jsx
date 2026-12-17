import React, { useEffect, useMemo, useState } from "react";
import StockReturnDestinationService from "@/services/StockReturnDestinationService";
import {
  RETURN_DESTINATION_MAIN,
  RETURN_DESTINATION_SOURCE,
} from "@/utils/stockReturnDestinationUtils";

const destinationService = new StockReturnDestinationService();

export default function StockReturnDestinationPicker({
  sourceSectorId,
  sourceSectorName = "Source Store",
  value = {},
  onChange,
  disabled = false,
  className = "",
}) {
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const returnDestination =
    value?.returnDestination || RETURN_DESTINATION_SOURCE;

  const mainSectorId = value?.mainSectorId
    ? String(value.mainSectorId)
    : value?.mainSectorId
      ? String(value.mainSectorId)
      : "";

  useEffect(() => {
    let active = true;

    async function loadMeta() {
      if (!sourceSectorId) {
        setMeta(null);
        return;
      }

      setLoading(true);
      setError("");

      try {
        const nextMeta = await destinationService.getMeta({
          sourceSectorId,
        });

        if (active) {
          setMeta(nextMeta);
        }
      } catch (loadError) {
        if (active) {
          setError(
            destinationService.getErrorMessage?.(
              loadError,
              "Unable to load return destination options.",
            ),
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadMeta();

    return () => {
      active = false;
    };
  }, [sourceSectorId]);

  const mainStores = useMemo(
    () => meta?.mainStores || [],
    [meta?.mainStores],
  );

  const resolvedSourceName =
    meta?.sourceSector?.name || sourceSectorName;

  function update(patch) {
    onChange?.({
      returnDestination,
      mainSectorId: mainSectorId ? Number(mainSectorId) : null,
      ...value,
      ...patch,
    });
  }

  useEffect(() => {
    if (
      returnDestination === RETURN_DESTINATION_MAIN &&
      !mainSectorId &&
      mainStores.length === 1
    ) {
      update({
        mainSectorId: Number(mainStores[0].id),
      });
    }
  }, [returnDestination, mainSectorId, mainStores]);

  return (
    <div className={`space-y-3 ${className}`.trim()}>
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
        Return destination
      </p>

      {/* Return to Source Store */}
      <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-white px-3 py-3 dark:border-slate-700 dark:bg-slate-900">
        <input
          type="radio"
          name={`return-destination-${sourceSectorId || "default"}`}
          value={RETURN_DESTINATION_SOURCE}
          checked={returnDestination === RETURN_DESTINATION_SOURCE}
          disabled={disabled}
          onChange={() =>
            update({
              returnDestination: RETURN_DESTINATION_SOURCE,
              mainSectorId: null,
            })
          }
          className="mt-1"
        />

        <span>
          <span className="block text-sm font-semibold text-slate-900 dark:text-white">
            Return to source store
          </span>

          <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
            {resolvedSourceName}
          </span>
        </span>
      </label>

      {/* Return to Main Store */}
      <label
        className={`flex items-start gap-3 rounded-xl border px-3 py-3 ${
          mainStores.length
            ? "cursor-pointer border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
            : "cursor-not-allowed border-dashed border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-950/40"
        }`}
      >
        <input
          type="radio"
          name={`return-destination-${sourceSectorId || "default"}`}
          value={RETURN_DESTINATION_MAIN}
          checked={returnDestination === RETURN_DESTINATION_MAIN}
          disabled={disabled || !mainStores.length}
          onChange={() =>
            update({
              returnDestination: RETURN_DESTINATION_MAIN,
              mainSectorId:
                mainStores.length === 1
                  ? Number(mainStores[0].id)
                  : null,
            })
          }
          className="mt-1"
        />

        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-slate-900 dark:text-white">
            Return to main store
          </span>

          {mainStores.length ? (
            <>
              {mainStores.length > 1 ? (
                <select
                  value={mainSectorId}
                  disabled={
                    disabled ||
                    returnDestination !== RETURN_DESTINATION_MAIN
                  }
                  onChange={(event) =>
                    update({
                      mainSectorId: event.target.value
                        ? Number(event.target.value)
                        : null,
                    })
                  }
                  className="mt-2 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm dark:border-slate-600 dark:bg-slate-900"
                >
                  <option value="">
                    Select main store
                  </option>

                  {mainStores.map((store) => (
                    <option
                      key={store.id}
                      value={store.id}
                    >
                      {store.name}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
                  {mainStores[0]?.name}
                </span>
              )}
            </>
          ) : (
            <span className="mt-0.5 block text-xs text-amber-700 dark:text-amber-300">
              No approved main store is configured.
            </span>
          )}
        </span>
      </label>

      {loading && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Loading destination options...
        </p>
      )}

      {error && (
        <p className="text-xs text-rose-600 dark:text-rose-300">
          {error}
        </p>
      )}
    </div>
  );
}