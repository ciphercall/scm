import React, { useMemo, useState } from "react";
import Modal from "@/components/ui/Modal";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import StockReturnDestinationPicker from "@/components/scm/StockReturnDestinationPicker";
import {
  RETURN_DESTINATION_MAIN,
  RETURN_DESTINATION_SOURCE,
  buildStockReturnPayload,
} from "@/utils/stockReturnDestinationUtils";

export default function StockReturnModal({
  open,
  onClose,
  title = "Return to stock",
  subtitle = "",
  sourceSectorId,
  sourceSectorName,
  lines = [],
  onSubmit,
  running = false,
  showLineQty = true,
  // Opt-in: show a remove (x) button on each line so it can be left out of this return.
  removableLines = false,
}) {
  const [destination, setDestination] = useState({
    returnDestination: RETURN_DESTINATION_SOURCE,
    mainSectorId: null,
  });

  const [lineValues, setLineValues] = useState([]);
  // Ids of lines the user removed from this return. Reset every time the modal opens.
  const [removedIds, setRemovedIds] = useState([]);

  React.useEffect(() => {
    if (open) setRemovedIds([]);
  }, [open]);

  React.useEffect(() => {
    if (!open) return;

    setDestination({
      returnDestination: RETURN_DESTINATION_SOURCE,
      mainSectorId: null,
    });

    setLineValues(
      lines.map((line) => ({
        id: line.id,
        productName: line.productName,
        maxQty: Number(line.maxQty || line.quantity || 0),
        returnQty: String(
          line.defaultQty ?? line.maxQty ?? line.quantity ?? ""
        ),
      }))
    );
  }, [open, lines]);

  const visibleLines = useMemo(
    () => lineValues.filter((line) => !removedIds.includes(line.id)),
    [lineValues, removedIds]
  );

  const canSubmit = useMemo(() => {
    if (destination.returnDestination === RETURN_DESTINATION_MAIN) {
      if (!destination.mainSectorId) {
        return false;
      }
    }

    if (showLineQty && visibleLines.length) {
      return visibleLines.some((line) => Number(line.returnQty) > 0);
    }

    return true;
  }, [destination, visibleLines, showLineQty]);

  async function handleSubmit(event) {
    event?.preventDefault?.();

    const items = showLineQty
      ? visibleLines
          .filter((line) => Number(line.returnQty) > 0)
          .map((line) => ({
            id: line.id,
            returnQty: Number(line.returnQty),
          }))
      : [];

    await onSubmit?.(
      buildStockReturnPayload({
        returnDestination: destination.returnDestination,
        mainSectorId: destination.mainSectorId,
        items,
      })
    );
  }

  const canRemove = removableLines && visibleLines.length > 1;

  return (
    <Modal
      activeModal={open}
      onClose={onClose}
      title={title}
      centered
      className="max-w-2xl rounded-xl"
      labelClass={"hidden"}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {subtitle ? (
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {subtitle}
          </p>
        ) : null}

        <StockReturnDestinationPicker
          sourceSectorId={sourceSectorId}
          sourceSectorName={sourceSectorName}
          value={destination}
          onChange={setDestination}
          disabled={running}
        />

        {showLineQty && !lineValues.length ? (
          <p className="text-sm text-amber-700 dark:text-amber-300">
            No cleared items are available to return right now.
          </p>
        ) : null}

        {showLineQty && lineValues.length ? (
          <div className="space-y-3">
            {removableLines && removedIds.length ? (
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>{removedIds.length} line(s) removed from this return.</span>
                <button
                  type="button"
                  disabled={running}
                  onClick={() => setRemovedIds([])}
                  className="font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
                >
                  Restore all
                </button>
              </div>
            ) : null}

            {lineValues.map((line, index) => {
              if (removedIds.includes(line.id)) return null;

              return (
                <div
                  key={line.id || index}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-900/40"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {line.productName}
                      </p>

                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Max qty: {line.maxQty}
                      </p>
                    </div>

                    {removableLines ? (
                      <button
                        type="button"
                        title={
                          canRemove
                            ? "Remove this line from the return"
                            : "At least one line is required"
                        }
                        aria-label={`Remove ${line.productName}`}
                        disabled={running || !canRemove}
                        onClick={() =>
                          setRemovedIds((current) => [...current, line.id])
                        }
                        className="rounded-md border border-red-200 px-2 py-0.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-900/20"
                      >
                        Remove
                      </button>
                    ) : null}
                  </div>

                  <label className="mt-2 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Return qty
                    <input
                      type="number"
                      min="0"
                      step="0.0001"
                      max={line.maxQty}
                      value={line.returnQty}
                      disabled={running}
                      onChange={(event) =>
                        setLineValues((current) =>
                          current.map((entry, entryIndex) =>
                            entryIndex === index
                              ? { ...entry, returnQty: event.target.value }
                              : entry
                          )
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm dark:border-slate-600 dark:bg-slate-900"
                    />
                  </label>
                </div>
              );
            })}
          </div>
        ) : null}

        <div className="flex justify-end gap-2">
          <ScmActionButton
            label="Cancel"
            variant="secondary"
            onClick={onClose}
            disabled={running}
          />

          <ScmActionButton
            label={running ? "Posting..." : "Post Return"}
            variant="primary"
            onClick={handleSubmit}
            disabled={running || !canSubmit}
          />
        </div>
      </form>
    </Modal>
  );
}