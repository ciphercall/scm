import React, { useEffect, useMemo, useRef, useState } from "react";
import QcInspectionService from "@/services/QcInspectionService";
import { compareDateOnly } from "@/utils/dateOnly";

function currency(value = 0) {
  return Number(value).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function statusColor(status) {
  const s = String(status || "").toLowerCase();
  if (["completed", "passed", "paid", "approved", "matched"].includes(s)) {
    return "text-emerald-600 dark:text-emerald-400";
  }
  if (["partial", "pending", "due", "in_progress"].includes(s)) {
    return "text-amber-600 dark:text-amber-400";
  }
  if (["failed", "rejected", "cancelled", "disputed"].includes(s)) {
    return "text-rose-600 dark:text-rose-400";
  }
  return "text-slate-600 dark:text-slate-400";
}

function resultColor(result) {
  const r = String(result || "").toLowerCase();
  if (["passed", "approved"].includes(r)) return "text-emerald-600 dark:text-emerald-400";
  if (["failed", "rejected"].includes(r)) return "text-rose-600 dark:text-rose-400";
  if (["partial", "waived"].includes(r)) return "text-amber-600 dark:text-amber-400";
  return "text-slate-600 dark:text-slate-400";
}

export default function SupplierInvoiceContextStrip({
  vendorId,
  selectedPoId,
  selectedGrnId,
  selectedGrn,
  purchaseOrders = [],
  qcInspections = [],
  grns = [],
  unprocessedSummary,
  loading,
}) {
  const qcServiceRef = useRef(null);
  if (!qcServiceRef.current) {
    qcServiceRef.current = new QcInspectionService();
  }
  const qcService = qcServiceRef.current;

  const [qcDetails, setQcDetails] = useState({});
  const [qcDetailLoading, setQcDetailLoading] = useState(false);

  const selectedQcIds = useMemo(() => {
    const ids = new Set();
    qcInspections.forEach((qc) => {
      if (String(qc.grnId) === String(selectedGrnId)) {
        ids.add(String(qc.id));
      }
    });
    return ids;
  }, [qcInspections, selectedGrnId]);

  useEffect(() => {
    if (!selectedGrnId || selectedQcIds.size === 0) {
      setQcDetails({});
      return;
    }

    let isCancelled = false;
    const idsToLoad = [...selectedQcIds].filter((id) => !qcDetails[id]);

    if (idsToLoad.length === 0) return;

    setQcDetailLoading(true);

    const load = async () => {
      try {
        const detailRecords = await Promise.all(
          idsToLoad.map((id) => qcService.getOne(id)),
        );

        const next = { ...qcDetails };
        detailRecords.forEach((record) => {
          if (record?.id) {
            next[String(record.id)] = record;
          }
        });

        if (!isCancelled) {
          setQcDetails(next);
        }
      } catch (err) {
        console.error("Failed to load QC details:", err);
      } finally {
        if (!isCancelled) {
          setQcDetailLoading(false);
        }
      }
    };

    load();

    return () => {
      isCancelled = true;
    };
  }, [selectedQcIds, qcService]);

  const selectedGrnQcList = useMemo(() => {
    return qcInspections.filter(
      (qc) => String(qc.grnId) === String(selectedGrnId),
    );
  }, [qcInspections, selectedGrnId]);

  const sortedPurchaseOrders = useMemo(
    () =>
      [...purchaseOrders].sort(
        (a, b) =>
          new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime(),
      ),
    [purchaseOrders],
  );

  const sortedQcInspections = useMemo(
    () =>
      [...qcInspections].sort(
        (a, b) =>
          new Date(b.recordedAt || 0).getTime() -
          new Date(a.recordedAt || 0).getTime(),
      ),
    [qcInspections],
  );

  const sortedGrns = useMemo(
    () =>
      [...grns].sort(
        (a, b) => compareDateOnly(b.grnDate, a.grnDate),
      ),
    [grns],
  );

  const isSelectedPo = (po) => String(po.id) === String(selectedPoId);
  const isSelectedGrn = (grn) => String(grn.id) === String(selectedGrnId);
  const isSelectedQc = (qc) =>
    String(qc.grnId) === String(selectedGrnId) ||
    selectedGrnQcList.some((s) => String(s.id) === String(qc.id));

  const selectedPo = purchaseOrders.find((po) => isSelectedPo(po));

  return (
    <section className="mb-3 grid grid-cols-1 gap-3 xl:grid-cols-3">
      {/* PO */}
      <div className="flex flex-col rounded-2xl border border-blue-200/70 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950/70">
        <div className="border-b border-slate-100 px-3 py-2 dark:border-slate-800">
          <h3 className="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300">
            Purchase Orders
          </h3>
          <p className="text-[10px] text-slate-500 dark:text-slate-400">
            {purchaseOrders.length} vendor PO
            {purchaseOrders.length === 1 ? "" : "s"}
          </p>
        </div>
        <div className="max-h-64 overflow-y-auto p-2">
          {loading ? (
            <p className="px-2 py-4 text-xs text-slate-500">Loading...</p>
          ) : sortedPurchaseOrders.length === 0 ? (
            <p className="px-2 py-4 text-xs text-slate-500">No POs found.</p>
          ) : (
            <ul className="space-y-2">
              {sortedPurchaseOrders.map((po) => {
                const selected = isSelectedPo(po);
                return (
                  <li
                    key={po.id || po.code}
                    className={`rounded-xl border p-2 text-xs transition-colors ${
                      selected
                        ? "border-emerald-400 bg-emerald-50/60 dark:border-emerald-900/60 dark:bg-emerald-950/20"
                        : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-blue-700 dark:text-blue-300">
                        {po.code || `PO-${po.id}`}
                      </span>
                      <span
                        className={`font-medium ${statusColor(po.status)}`}
                      >
                        {po.status || "—"}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-slate-600 dark:text-slate-300">
                      <span>{po.date || "—"}</span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        ৳{currency(po.totalAmount)}
                      </span>
                    </div>
                    <p className="mt-1 text-[10px] text-slate-500">
                      {po.itemsCount} item
                      {po.itemsCount === 1 ? "" : "s"} · {po.vendorName || ""}
                    </p>
                    {selected && selectedPo?.items?.length > 0 && (
                      <ul className="mt-2 space-y-1 border-t border-slate-200 pt-2 dark:border-slate-700">
                        {selectedPo.items.slice(0, 5).map((item, idx) => (
                          <li
                            key={idx}
                            className="flex justify-between gap-2 text-[10px]"
                          >
                            <span className="truncate text-slate-700 dark:text-slate-300">
                              {item.productName || item.product?.productName ||
                                item.product?.productId ||
                                `Item ${idx + 1}`}
                            </span>
                            <span className="shrink-0 text-slate-500">
                              {Number(item.quantity || 0).toLocaleString()}{" "}
                              {item.uomName || item.uom?.name || ""}
                            </span>
                          </li>
                        ))}
                        {selectedPo.items.length > 5 && (
                          <li className="text-[10px] text-slate-400">
                            + {selectedPo.items.length - 5} more items
                          </li>
                        )}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* QC */}
      <div className="flex flex-col rounded-2xl border border-violet-200/70 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950/70">
        <div className="border-b border-slate-100 px-3 py-2 dark:border-slate-800">
          <h3 className="text-xs font-bold uppercase tracking-wider text-violet-700 dark:text-violet-300">
            QC Inspections
          </h3>
          <p className="text-[10px] text-slate-500 dark:text-slate-400">
            {qcInspections.length} vendor QC
            {qcInspections.length === 1 ? "" : "s"}
            {selectedGrnQcList.length > 0 &&
              ` · ${selectedGrnQcList.length} for selected GRN`}
          </p>
        </div>
        <div className="max-h-64 overflow-y-auto p-2">
          {loading || qcDetailLoading ? (
            <p className="px-2 py-4 text-xs text-slate-500">Loading...</p>
          ) : sortedQcInspections.length === 0 ? (
            <p className="px-2 py-4 text-xs text-slate-500">
              No QC records found.
            </p>
          ) : (
            <ul className="space-y-2">
              {sortedQcInspections.map((qc) => {
                const selected = isSelectedQc(qc);
                const detail = qcDetails[String(qc.id)];
                const progress = qc.progressPercent ?? qc.progress_percent;

                return (
                  <li
                    key={qc.id || qc.inspectionNo}
                    className={`rounded-xl border p-2 text-xs transition-colors ${
                      selected
                        ? "border-emerald-400 bg-emerald-50/60 dark:border-emerald-900/60 dark:bg-emerald-950/20"
                        : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-violet-700 dark:text-violet-300">
                        {qc.inspectionNo || `QC-${qc.id}`}
                      </span>
                      <span className={`font-medium ${statusColor(qc.status)}`}>
                        {qc.status || "—"}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-slate-600 dark:text-slate-300">
                      <span className="truncate">{qc.productName || qc.product?.productName || "—"}</span>
                      <span className={`shrink-0 font-semibold ${resultColor(qc.result)}`}>
                        {qc.result || "—"}
                      </span>
                    </div>
                    <p className="mt-1 text-[10px] text-slate-500">
                      Rcvd: {" "}
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {Number(qc.receivedQty || 0).toLocaleString()}
                      </span>{" "}
                      · Passed: {" "}
                      <span className="font-medium text-emerald-600">
                        {Number(qc.passedQty || 0).toLocaleString()}
                      </span>{" "}
                      · Failed: {" "}
                      <span className="font-medium text-rose-600">
                        {Number(qc.failedQty || 0).toLocaleString()}
                      </span>
                      {progress != null && (
                        <span className="ml-1 text-slate-400">
                          ({progress}%)
                        </span>
                      )}
                    </p>
                    {selected && detail && detail.details?.length > 0 && (
                      <ul className="mt-2 space-y-1 border-t border-slate-200 pt-2 dark:border-slate-700">
                        {detail.details.map((param, idx) => (
                          <li
                            key={idx}
                            className="flex items-center justify-between gap-2 text-[10px]"
                          >
                            <span className="truncate text-slate-700 dark:text-slate-300">
                              {param.parameterName || param.name ||
                                `Param ${idx + 1}`}
                            </span>
                            <span
                              className={`shrink-0 font-medium ${
                                param.isPassed || param.passed
                                  ? "text-emerald-600"
                                  : "text-rose-600"
                              }`}
                            >
                              {param.actual ?? param.value ?? "—"}
                              {param.unit ? ` ${param.unit}` : ""}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {selected && (
                      <p className="mt-1 text-[10px] text-emerald-700 dark:text-emerald-300">
                        Linked to selected GRN
                        {qc.challanNo ? ` · Challan: ${qc.challanNo}` : ""}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* GRN */}
      <div className="flex flex-col rounded-2xl border border-emerald-200/70 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950/70">
        <div className="border-b border-slate-100 px-3 py-2 dark:border-slate-800">
          <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
            Goods Receipt Notes
          </h3>
          <p className="text-[10px] text-slate-500 dark:text-slate-400">
            {grns.length} vendor GRN{grns.length === 1 ? "" : "s"}
            {unprocessedSummary?.count > 0 && (
              <span className="ml-1 text-amber-600">
                · {unprocessedSummary.count} unprocessed
              </span>
            )}
          </p>
        </div>
        <div className="max-h-64 overflow-y-auto p-2">
          {loading ? (
            <p className="px-2 py-4 text-xs text-slate-500">Loading...</p>
          ) : sortedGrns.length === 0 ? (
            <p className="px-2 py-4 text-xs text-slate-500">No GRNs found.</p>
          ) : (
            <ul className="space-y-2">
              {sortedGrns.map((grn) => {
                const selected = isSelectedGrn(grn);
                return (
                  <li
                    key={grn.id || grn.code}
                    className={`rounded-xl border p-2 text-xs transition-colors ${
                      selected
                        ? "border-emerald-500 bg-emerald-50/70 dark:border-emerald-900/60 dark:bg-emerald-950/20"
                        : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                        {grn.code || `GRN-${grn.id}`}
                      </span>
                      <span
                        className={`font-medium ${statusColor(grn.status)}`}
                      >
                        {grn.status || "—"}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-slate-600 dark:text-slate-300">
                      <span>{grn.grnDate || "—"}</span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        ৳{currency(grn.totalAmount ?? grn.totalReceivedQty ?? 0)}
                      </span>
                    </div>
                    <p className="mt-1 text-[10px] text-slate-500">
                      PO: {grn.poRef || grn.purchaseOrder?.poNo || "—"} · QC: {" "}
                      {grn.qcRef || grn.qcReference || "—"}
                    </p>
                    <p className="mt-1 text-[10px] text-slate-500">
                      Rcvd: {" "}
                      <span className="font-medium text-blue-600">
                        {Number(grn.totalReceivedQty || 0).toLocaleString()}
                      </span>{" "}
                      · Acc: {" "}
                      <span className="font-medium text-emerald-600">
                        {Number(grn.totalAcceptedQty || 0).toLocaleString()}
                      </span>{" "}
                      · Rej: {" "}
                      <span className="font-medium text-rose-600">
                        {Number(grn.totalRejectedQty || 0).toLocaleString()}
                      </span>
                    </p>
                    {selected && grn.items?.length > 0 && (
                      <ul className="mt-2 space-y-1 border-t border-slate-200 pt-2 dark:border-slate-700">
                        {grn.items.slice(0, 5).map((item, idx) => (
                          <li
                            key={idx}
                            className="flex justify-between gap-2 text-[10px]"
                          >
                            <span className="truncate text-slate-700 dark:text-slate-300">
                              {item.productName || item.product?.productName ||
                                `Item ${idx + 1}`}
                            </span>
                            <span className="shrink-0 text-slate-500">
                              {Number(item.receivedQty ?? item.quantity ?? 0).toLocaleString()}{" "}
                              {item.uomName || item.uom?.name || ""}
                            </span>
                          </li>
                        ))}
                        {grn.items.length > 5 && (
                          <li className="text-[10px] text-slate-400">
                            + {grn.items.length - 5} more items
                          </li>
                        )}
                      </ul>
                    )}
                    {selected && (
                      <p className="mt-2 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                        Selected GRN for this invoice
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
