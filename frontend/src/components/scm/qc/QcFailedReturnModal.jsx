import React, { useEffect, useMemo, useState } from "react";
import Modal from "@/components/ui/Modal";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import StockReturnDestinationPicker from "@/components/scm/StockReturnDestinationPicker";
import {
  RETURN_DESTINATION_SOURCE,
  buildStockReturnPayload,
} from "@/utils/stockReturnDestinationUtils";

export default function QcFailedReturnModal({
  open,
  onClose,
  record,
  onSubmit,
  running = false,
}) {
  const [destination, setDestination] = useState({
    returnDestination: RETURN_DESTINATION_SOURCE,
    mainSectorId: null,
  });

  useEffect(() => {
    if (!open) {
      return;
    }

    setDestination({
      returnDestination: RETURN_DESTINATION_SOURCE,
      mainSectorId: null,
    });
  }, [open, record?.id]);

  const canSubmit = useMemo(() => {
    if (!record?.id) {
      return false;
    }

    if (destination.returnDestination === "main_inventory" && !destination.mainSectorId) {
      return false;
    }

    return Number(record?.remainingQty || record?.failedQty || 0) > 0;
  }, [destination, record]);

  async function handleSubmit(event) {
    event?.preventDefault?.();
    if (!record?.id) {
      return;
    }

    await onSubmit?.(
      buildStockReturnPayload({
        returnDestination: destination.returnDestination,
        mainSectorId: destination.mainSectorId,
        expectedResolution: "replacement",
      }),
    );
  }

  if (!record) {
    return null;
  }

  return (
    <Modal
      activeModal={open}
      onClose={onClose}
      title="Return to vendor"
      centered
      className="max-w-2xl rounded-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-2xl border border-rose-100 bg-rose-50/70 p-4 text-sm dark:border-rose-900/40 dark:bg-rose-950/30">
          <p className="font-semibold text-slate-900 dark:text-white">{record.productName}</p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            {record.inspectionNo} • {record.poRef || "PO"} • {record.vendorName || "Vendor"}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
            <div>
              <div className="text-slate-500">Failed qty</div>
              <div className="font-semibold text-rose-600">{record.failedQty}</div>
            </div>
            <div>
              <div className="text-slate-500">Remaining</div>
              <div className="font-semibold">{record.remainingQty}</div>
            </div>
            <div>
              <div className="text-slate-500">Batch</div>
              <div className="font-mono">{record.batchNo || "—"}</div>
            </div>
            <div>
              <div className="text-slate-500">Sector</div>
              <div>{record.sectorName || "—"}</div>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
            Replacement receipt destination
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Choose where replacement stock from the vendor should be received when it arrives.
          </p>
          <StockReturnDestinationPicker
            // companyId={record.companyId}
            sourceSectorId={record.sectorId}
            sourceSectorName={record.sectorName || "Source sector"}
            value={destination}
            onChange={setDestination}
            disabled={running}
          />
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          This creates a vendor return draft. Submit, approve, and ship from the Vendor Returns page.
        </p>

        <div className="flex justify-end gap-2">
          <ScmActionButton label="Cancel" variant="secondary" onClick={onClose} disabled={running} />
          <ScmActionButton
            label={running ? "Creating..." : "Create vendor return draft"}
            variant="primary"
            onClick={handleSubmit}
            disabled={running || !canSubmit}
          />
        </div>
      </form>
    </Modal>
  );
}
