import React from "react";
import Barcode from "react-barcode";
import { toDateTime } from "@/utils/dateOnly";

const STATUS_STYLES = {
  draft: "bg-slate-100 text-slate-700",
  received: "bg-green-100 text-green-700",
  pending_qc: "bg-amber-100 text-amber-700",
  qc_in_progress: "bg-orange-100 text-orange-700",
  qc_completed: "bg-sky-100 text-sky-700",
  completed: "bg-emerald-100 text-emerald-700",
  cancelled: "bg-red-100 text-red-700",
};

function safeValue(value, fallback = "—") {
  return value === undefined || value === null || value === "" ? fallback : value;
}

function formatQuantity(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed)
    ? parsed.toLocaleString(undefined, { maximumFractionDigits: 4 })
    : safeValue(value, "0");
}

function formatDateTime(value) {
  if (!value) {
    return "—";
  }
  return toDateTime(value);
}

function SectionLabel({ children }) {
  return (
    <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-slate-500">
      {children}
    </p>
  );
}

function DetailRow({ label, value }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2">
      <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500">{label}</p>
      <p className="mt-1 text-sm font-medium text-slate-900">{safeValue(value)}</p>
    </div>
  );
}

export default function GrnPrintableDocument({
  snapshot = {},
  printRecord = null,
  verificationMessage = "Use the barcode or verification code in the SCM header search to confirm authenticity.",
}) {
  if (!snapshot || Object.keys(snapshot).length === 0) {
    return null;
  }

  const verificationCode = printRecord?.verificationCode || snapshot?.verificationCode || "";
  const barcodeValue = printRecord?.barcodeValue || verificationCode;
  const companyName = safeValue(snapshot?.companyName, "Supply Chain Management");
  const itemRows = Array.isArray(snapshot?.items) ? snapshot.items : [];
  const statusClass = STATUS_STYLES[snapshot?.status] || STATUS_STYLES.draft;

  return (
    <div className="bg-white text-slate-900">
      <style>{`
        @page { size: A4 portrait; margin: 12mm; }
        @media print {
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      `}</style>

      <div className="mx-auto w-full max-w-[980px] overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 bg-[radial-gradient(circle_at_top_left,_rgba(16,185,129,0.16),_transparent_42%),radial-gradient(circle_at_top_right,_rgba(14,165,233,0.12),_transparent_38%),linear-gradient(135deg,_#f8fafc,_#ffffff)] px-6 py-6">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-2xl">
              <SectionLabel>{companyName}</SectionLabel>
              <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950">
                Goods Receipt Note
              </h1>
              <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-slate-600">
                <span className="rounded-full border border-slate-300 px-3 py-1 font-semibold text-slate-700">
                  {safeValue(snapshot?.code)}
                </span>
                <span className={`rounded-full px-3 py-1 font-semibold capitalize ${statusClass}`}>
                  {safeValue(snapshot?.status)}
                </span>
                <span>Vendor: {safeValue(snapshot?.vendorName)}</span>
                <span>PO: {safeValue(snapshot?.poRef)}</span>
              </div>
              <p className="mt-4 max-w-xl text-sm leading-6 text-slate-600">
                {verificationMessage}
              </p>
            </div>

            <div className="w-full max-w-sm rounded-[24px] border border-emerald-200 bg-white/95 p-4 shadow-sm">
              <SectionLabel>Verification Seal</SectionLabel>
              <div className="mt-3 rounded-2xl bg-slate-950 px-4 py-3 text-center font-mono text-sm font-semibold tracking-[0.32em] text-white">
                {safeValue(verificationCode, "PENDING")}
              </div>
              <div className="mt-3 rounded-2xl border border-slate-200 bg-white px-3 py-4 text-center">
                {barcodeValue ? (
                  <Barcode
                    value={barcodeValue}
                    format="CODE128"
                    renderer="svg"
                    height={48}
                    width={1.35}
                    margin={0}
                    displayValue={false}
                    lineColor="#0f172a"
                    background="transparent"
                  />
                ) : (
                  <p className="text-sm text-slate-400">Barcode will appear after print issuance.</p>
                )}
                <p className="mt-3 break-all font-mono text-xs tracking-[0.22em] text-slate-600">
                  {safeValue(verificationCode)}
                </p>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 text-xs text-slate-600">
                <div className="rounded-xl bg-slate-50 px-3 py-2">
                  <p className="font-semibold uppercase tracking-[0.18em] text-slate-500">Printed At</p>
                  <p className="mt-1 text-sm text-slate-800">{formatDateTime(printRecord?.printedAt)}</p>
                </div>
                <div className="rounded-xl bg-slate-50 px-3 py-2">
                  <p className="font-semibold uppercase tracking-[0.18em] text-slate-500">Printed By</p>
                  <p className="mt-1 text-sm text-slate-800">{safeValue(printRecord?.printedByName)}</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="grid gap-6 px-6 py-6 lg:grid-cols-[1.25fr_0.95fr]">
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              <DetailRow label="Received Date" value={snapshot?.receivedDate} />
              <DetailRow label="Delivery Date" value={snapshot?.deliveryDate} />
              <DetailRow label="Delivery Note" value={snapshot?.deliveryNoteNo} />
              <DetailRow label="Sector" value={snapshot?.sectorName} />
              <DetailRow label="Received By" value={snapshot?.receivedByName} />
              <DetailRow label="Verified By" value={snapshot?.verifiedByName} />
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <DetailRow label="Total Items" value={formatQuantity(snapshot?.totalItems)} />
              <DetailRow label="Received Qty" value={formatQuantity(snapshot?.totalReceivedQty)} />
              <DetailRow label="Accepted Qty" value={formatQuantity(snapshot?.totalAcceptedQty)} />
              <DetailRow label="Rejected Qty" value={formatQuantity(snapshot?.totalRejectedQty)} />
            </div>
          </div>

          <div className="rounded-[24px] border border-slate-200 bg-slate-50 p-5">
            <SectionLabel>Logistics Notes</SectionLabel>
            <div className="mt-4 space-y-3 text-sm text-slate-700">
              <p>
                <span className="font-semibold text-slate-900">Vehicle:</span>{" "}
                {safeValue(snapshot?.vehicleNo)}
              </p>
              <p>
                <span className="font-semibold text-slate-900">Driver:</span>{" "}
                {safeValue(snapshot?.driverName)}
              </p>
              <p>
                <span className="font-semibold text-slate-900">Driver Phone:</span>{" "}
                {safeValue(snapshot?.driverPhone)}
              </p>
              <p>
                <span className="font-semibold text-slate-900">Requires QC:</span>{" "}
                {snapshot?.requiresQc ? "Yes" : "No"}
              </p>
            </div>
          </div>
        </div>

        <div className="px-6 pb-6">
          <div className="overflow-hidden rounded-[24px] border border-slate-200">
            <table className="min-w-full border-collapse text-left text-sm">
              <thead className="bg-slate-950 text-[11px] uppercase tracking-[0.2em] text-white">
                <tr>
                  <th className="px-4 py-3 font-semibold">Product</th>
                  <th className="px-4 py-3 font-semibold">Ordered</th>
                  <th className="px-4 py-3 font-semibold">Received</th>
                  <th className="px-4 py-3 font-semibold">Accepted</th>
                  <th className="px-4 py-3 font-semibold">Rejected</th>
                  <th className="px-4 py-3 font-semibold">Batch</th>
                  <th className="px-4 py-3 font-semibold">Expiry</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {itemRows.length === 0 ? (
                  <tr>
                    <td className="px-4 py-6 text-center text-slate-500" colSpan={8}>
                      No items captured in this print snapshot.
                    </td>
                  </tr>
                ) : (
                  itemRows.map((item, index) => (
                    <tr key={item?.id || index} className={index % 2 === 0 ? "bg-white" : "bg-slate-50"}>
                      <td className="px-4 py-3 font-medium text-slate-900">{safeValue(item?.productName)}</td>
                      <td className="px-4 py-3 text-slate-700">{formatQuantity(item?.orderedQty)}</td>
                      <td className="px-4 py-3 text-slate-700">{formatQuantity(item?.receivedQty)}</td>
                      <td className="px-4 py-3 text-slate-700">{formatQuantity(item?.acceptedQty)}</td>
                      <td className="px-4 py-3 text-slate-700">{formatQuantity(item?.rejectedQty)}</td>
                      <td className="px-4 py-3 text-slate-700">{safeValue(item?.batchNo)}</td>
                      <td className="px-4 py-3 text-slate-700">{safeValue(item?.expiryDate)}</td>
                      <td className="px-4 py-3">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${STATUS_STYLES[item?.status] || STATUS_STYLES.draft}`}>
                          {safeValue(item?.status)}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {(snapshot?.receivingRemarks || snapshot?.note) && (
          <div className="grid gap-4 border-t border-slate-200 px-6 py-6 lg:grid-cols-2">
            <div className="rounded-[24px] border border-slate-200 bg-white p-5">
              <SectionLabel>Receiving Remarks</SectionLabel>
              <p className="mt-3 text-sm leading-6 text-slate-700">{safeValue(snapshot?.receivingRemarks)}</p>
            </div>
            <div className="rounded-[24px] border border-slate-200 bg-white p-5">
              <SectionLabel>Internal Note</SectionLabel>
              <p className="mt-3 text-sm leading-6 text-slate-700">{safeValue(snapshot?.note)}</p>
            </div>
          </div>
        )}

        <div className="border-t border-slate-200 bg-slate-50 px-6 py-4 text-xs text-slate-500">
          This printed GRN carries a unique verification code. Search the code or scan the barcode from the app header to confirm that the document is genuine.
        </div>
      </div>
    </div>
  );
}