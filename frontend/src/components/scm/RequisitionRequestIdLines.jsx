import React from "react";
import { collectProductRequestNos } from "@/utils/collectProductRequestNos";

/**
 * Shows purchase requisition number and linked product request numbers.
 * @param {object} props
 * @param {object|null} props.purchaseRequisition
 * @param {string} [props.prNoOverride] - e.g. RFQ row.sourcePR when nested PR is absent
 * @param {boolean} [props.hidePrNo] - when the parent cell already shows prNo as the primary code
 */
export default function RequisitionRequestIdLines({
  purchaseRequisition,
  prNoOverride = "",
  hidePrNo = false,
}) {
  const prNo =
    String(prNoOverride || purchaseRequisition?.prNo || "").trim() || null;
  const requestNos = collectProductRequestNos(purchaseRequisition);

  if (!prNo && !requestNos.length) {
    return null;
  }

  const lineClass =
    "text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate";

  return (
    <div className="mt-0.5 space-y-0.5">
      {prNo && !hidePrNo ? (
        <div className={lineClass} title={`Purchase requisition: ${prNo}`}>
          <span className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
            PR{" "}
          </span>
          {prNo}
        </div>
      ) : null}
      {requestNos.map((requestNo) => (
        <div
          key={requestNo}
          className={lineClass}
          title={`Product request: ${requestNo}`}
        >
          <span className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
            Request{" "}
          </span>
          {requestNo}
        </div>
      ))}
    </div>
  );
}
