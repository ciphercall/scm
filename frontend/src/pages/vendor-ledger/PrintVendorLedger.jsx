import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import dayjs from "dayjs";

import Button from "@/components/ui/Button";
import LetterHead from "@/components/encaps/print/LetterHead";
import ScmVendorService from "@/services/ScmVendorService";

/*
|--------------------------------------------------------------------------
| Empty Ledger Data
|--------------------------------------------------------------------------
*/
const EMPTY_LEDGER_DATA = {
  filters: {},

  vendor: null,

  ledger: null,

  /*
   * Approved
   */
  summary: {
    openingBalance: 0,

    previousDebit: 0,

    previousCredit: 0,

    previousBalance: 0,

    periodDebit: 0,

    periodCredit: 0,

    closingBalance: 0,
  },

  /*
   * Approved Transactions
   */
  reportData: [],

  /*
   * Pending / Authorized
   */
  pendingSummary: {
    pendingDebit: 0,

    pendingCredit: 0,

    pendingNet: 0,

    approvedEndBalance: 0,

    finalBalance: 0,

    totalPending: 0,
  },

  pendingData: [],
};

const PrintVendorLedger = () => {
  const navigate = useNavigate();

  const [searchParams] = useSearchParams();

  /*
  |--------------------------------------------------------------------------
  | State
  |--------------------------------------------------------------------------
  */
  const [ledgerData, setLedgerData] = useState(EMPTY_LEDGER_DATA);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");

  /*
  |--------------------------------------------------------------------------
  | Query Parameters
  |--------------------------------------------------------------------------
  */
  const ledgerId = searchParams.get("ledgerId");

  const companyId = searchParams.get("companyId") || "";

  const vendorType = searchParams.get("vendorType") || "";

  const fromDate = searchParams.get("fromDate");

  const toDate = searchParams.get("toDate");

  /*
  |--------------------------------------------------------------------------
  | Number Format
  |--------------------------------------------------------------------------
  */
  const nf = (value) =>
    Number(value || 0).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  /*
  |--------------------------------------------------------------------------
  | Vendor Type Label
  |--------------------------------------------------------------------------
  */
  const getVendorTypeLabel = (type) => {
    const labels = {
      local: "Local",
      fixed: "Fixed",
      foreign: "Foreign",
    };

    return labels[String(type || "").toLowerCase()] || type || "N/A";
  };

  /*
  |--------------------------------------------------------------------------
  | Load Report
  |--------------------------------------------------------------------------
  */
  const getReport = async () => {
    if (!ledgerId || !fromDate || !toDate) {
      setError("Required report parameters are missing.");

      setLoading(false);

      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await new ScmVendorService().vendorLedgerReport({
        ledgerId,

        /*
         * Optional transaction company filter
         */
        companyId: companyId || undefined,

        vendorType: vendorType || undefined,

        fromDate,

        toDate,
      });

      setLedgerData(response);
    } catch (err) {
      console.error("Vendor ledger print error:", err?.response?.data || err);

      setLedgerData(EMPTY_LEDGER_DATA);

      setError(
        err?.response?.data?.message || "Failed to load Vendor Ledger Report.",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {

    getReport();
  }, [ledgerId, companyId, vendorType, fromDate, toDate]);

  /*
  |--------------------------------------------------------------------------
  | Print
  |--------------------------------------------------------------------------
  */
 const handlePrint = () => {
  if (!ledgerData?.ledger?.id) {
    setError("Sales Ledger ID not found. Unable to print.");
    return;
  }

  window.print();
};

  /*
  |--------------------------------------------------------------------------
  | Back / Close
  |--------------------------------------------------------------------------
  */
  const handleBack = () => {
    navigate("/vendor-ledgers");
  };

  /*
  |--------------------------------------------------------------------------
  | Loading
  |--------------------------------------------------------------------------
  */
  if (loading) {
    return (
      <div className="p-10 text-center text-lg">
        Loading Vendor Ledger Report...
      </div>
    );
  }

  /*
  |--------------------------------------------------------------------------
  | Error
  |--------------------------------------------------------------------------
  */
  if (error) {
    return (
      <div className="p-6">
        <div className="mb-4 rounded border border-red-300 bg-red-50 p-4 text-center text-base text-red-600">
          {error}
        </div>

        <div className="flex justify-center print:hidden">
          <Button
            text="Close"
            icon="heroicons:x-mark"
            className="btn-sm bg-primary-500 text-white"
            onClick={handleBack}
          />
        </div>
      </div>
    );
  }

  /*
  |--------------------------------------------------------------------------
  | Vendor Information
  |--------------------------------------------------------------------------
  */
  const vendorName =
    ledgerData?.vendor?.legalName ||
    ledgerData?.vendor?.displayName ||
    ledgerData?.ledger?.name ||
    "N/A";

  const vendorCode =
    ledgerData?.vendor?.vendorCode || ledgerData?.ledger?.code || "N/A";

  const vendorPhone = ledgerData?.vendor?.phone || "No Phone";

  const companyName = ledgerData?.filters?.companyName || "All Companies";

  const reportFromDate = ledgerData?.filters?.fromDate || fromDate;

  const reportToDate = ledgerData?.filters?.toDate || toDate;

  /*
  |--------------------------------------------------------------------------
  | Approved / Pending / Final Balance
  |--------------------------------------------------------------------------
  */
  const approvedEndBalance = Number(ledgerData?.summary?.closingBalance || 0);

  const pendingDebit = Number(ledgerData?.pendingSummary?.pendingDebit || 0);

  const pendingCredit = Number(ledgerData?.pendingSummary?.pendingCredit || 0);

  const pendingNet = Number(ledgerData?.pendingSummary?.pendingNet || 0);

  const finalBalance = Number(
    ledgerData?.pendingSummary?.finalBalance ?? approvedEndBalance,
  );

  /*
  |--------------------------------------------------------------------------
  | Has Pending Data
  |--------------------------------------------------------------------------
  */
  const hasPendingData =
    Array.isArray(ledgerData?.pendingData) && ledgerData.pendingData.length > 0;

  /*
  |--------------------------------------------------------------------------
  | Vendor Row
  |--------------------------------------------------------------------------
  */
  const getVendorInfo = (item) => {
    return {
      name: item?.vendorName || vendorName,

      code: item?.vendorCode || vendorCode,

      phone: item?.vendorPhone || item?.phone || vendorPhone,
    };
  };

  return (
    <div className="vendor-ledger-print print:text-black">
      {/* ================================================================
          PRINT CSS
      ================================================================= */}

      <style>
        {`
          @page {
            size: A4 landscape;
            margin: 8mm;
          }

          .vendor-ledger-print {
            font-size: 12px;
          }

          .vendor-ledger-print table {
            font-size: 11px;
          }

          .vendor-ledger-print th {
            font-size: 12px;
            font-weight: 700;
          }

          .vendor-ledger-print td {
            font-size: 11px;
          }

          
@media print {
  @page {
    size: A4 landscape;
    margin: 8mm;
  }

  html,
  body {
    background: #ffffff !important;
    color: #000000 !important;
  }

  .vendor-ledger-print {
    width: 100% !important;
    max-width: none !important;
  }

  /* Allow long report sections to span pages */
  .print-section {
    break-inside: auto !important;
    page-break-inside: auto !important;
  }

  .vendor-ledger-print table {
    width: 100% !important;
    border-collapse: collapse !important;
    table-layout: fixed;
    break-inside: auto !important;
    page-break-inside: auto !important;
  }

  /* Repeat table heading on every page */
  .vendor-ledger-print thead {
    display: table-header-group !important;
  }

  .vendor-ledger-print tfoot {
    display: table-row-group !important;
  }

  /* Prevent a single transaction row from splitting */
  .vendor-ledger-print tr {
    break-inside: avoid !important;
    page-break-inside: avoid !important;
  }

  .vendor-ledger-print td,
  .vendor-ledger-print th {
    overflow-wrap: anywhere;
  }

  .print-hide {
    display: none !important;
  }

  /* Keep small summary sections together */
  .summary-box {
    break-inside: avoid;
    page-break-inside: avoid;
  }
}

        `}
      </style>

      {/* ================================================================
          LETTER HEAD
      ================================================================= */}

      <LetterHead />

      {/* ================================================================
          ACTION BUTTONS
      ================================================================= */}

      <div className="print-hide mb-4 flex gap-3">
        <Button
          text="Print"
          icon="heroicons:printer"
          className="btn-sm bg-success-600 text-white"
          onClick={handlePrint}
        />

        <Button
          text="Back"
          // icon="heroicons:x-mark"
          className="btn-sm bg-primary-600 text-white"
          onClick={handleBack}
        />
      </div>

      {/* ================================================================
          TITLE
      ================================================================= */}

      <div className="mb-4 text-center">
        <h4 className="text-2xl font-bold">Vendor Payable Ledger Report</h4>

        <div className="mt-1 text-sm">
          Period: <strong>{dayjs(reportFromDate).format("MMM D, YYYY")}</strong>{" "}
          to <strong>{dayjs(reportToDate).format("MMM D, YYYY")}</strong>
        </div>
      </div>

      {/* ================================================================
          VENDOR INFO
      ================================================================= */}

      {/*
      <div className="mb-4 grid grid-cols-5 border-l border-t border-slate-600 text-[12px]">
        <InfoItem
          label="Company"
          value={companyName}
        />

        <InfoItem
          label="Vendor"
          value={vendorName}
        />

        <InfoItem
          label="Vendor Code"
          value={vendorCode}
        />

        <InfoItem
          label="Phone"
          value={vendorPhone}
        />

        <InfoItem
          label="Vendor Type"
          value={getVendorTypeLabel(
            ledgerData?.vendor?.type ||
              ledgerData?.filters?.vendorType ||
              vendorType,
          )}
        />
      </div>
      */}

      {/* ================================================================
          APPROVED SUMMARY
      ================================================================= */}

      <div className="print-section mb-4">
        <div className="mb-2 text-[13px] font-bold">
          Approved Ledger Summary
        </div>

        <div className="grid grid-cols-7 border-l border-t border-slate-600">
          <SummaryItem
            label="Opening Balance"
            value={nf(ledgerData?.summary?.openingBalance)}
          />

          <SummaryItem
            label="Previous Debit"
            value={nf(ledgerData?.summary?.previousDebit)}
          />

          <SummaryItem
            label="Previous Credit"
            value={nf(ledgerData?.summary?.previousCredit)}
          />

          <SummaryItem
            label="Previous Balance"
            value={nf(ledgerData?.summary?.previousBalance)}
          />

          <SummaryItem
            label="Period Debit"
            value={nf(ledgerData?.summary?.periodDebit)}
          />

          <SummaryItem
            label="Period Credit"
            value={nf(ledgerData?.summary?.periodCredit)}
          />

          <SummaryItem
            label="Closing Balance"
            value={nf(approvedEndBalance)}
            important
          />
        </div>
      </div>

      {/* ================================================================
          APPROVED TRANSACTION TABLE
      ================================================================= */}

      <div className="ledger-table-section">
  <table className="w-full table-fixed border-collapse border border-slate-600 text-[11px]">
          <thead>
            <tr>
              <th className="w-[3%] border border-slate-600 px-1 py-2">SL</th>

              <th className="w-[12%] border border-slate-600 px-1 py-2">
                Company
              </th>

              <th className="w-[18%] border border-slate-600 px-1 py-2">
                Vendor Name
              </th>

              <th className="w-[10%] border border-slate-600 px-1 py-2">
                Voucher No
              </th>

              <th className="w-[10%] border border-slate-600 px-1 py-2">
                Voucher Type
              </th>

              <th className="w-[8%] border border-slate-600 px-1 py-2">Date</th>

              <th className="w-[7%] border border-slate-600 px-1 py-2">
                Debit
              </th>

              <th className="w-[7%] border border-slate-600 px-1 py-2">
                Credit
              </th>

              <th className="w-[8%] border border-slate-600 px-1 py-2">
                Balance
              </th>

              <th className="w-[17%] border border-slate-600 px-1 py-2">
                Note
              </th>
            </tr>
          </thead>

          <tbody>
            {/* BF */}

            <tr className="font-bold">
              <td
                colSpan={6}
                className="border border-slate-600 px-1 py-2 text-center"
              >
                BF
              </td>

              <td className="border border-slate-600 px-1 py-2 text-right">
                0.00
              </td>

              <td className="border border-slate-600 px-1 py-2 text-right">
                0.00
              </td>

              <td className="border border-slate-600 px-1 py-2 text-right">
                {nf(ledgerData?.summary?.previousBalance)}
              </td>

              <td className="border border-slate-600 px-1 py-2">
                Balance before selected period
              </td>
            </tr>

            {/* Approved Rows */}

            {ledgerData?.reportData?.length > 0 ? (
              ledgerData.reportData.map((item, index) => {
                const vendorInfo = getVendorInfo(item);

                return (
                  <tr key={item?.id ?? index}>
                    <td className="border border-slate-600 px-1 py-2 text-center">
                      {index + 1}
                    </td>

                    <td className="border border-slate-600 px-1 py-2 text-center">
                      {item?.companyName || "N/A"}
                    </td>

                    <td className="border border-slate-600 px-1 py-2 text-center">
                      <div className="vendor-main-name text-[12px] font-bold">
                        {vendorInfo.name}
                      </div>

                      <div className="vendor-sub-info mt-1 text-[10px]">
                        {vendorInfo.code}

                        {vendorInfo.phone ? ` - ${vendorInfo.phone}` : ""}
                      </div>
                    </td>

                    <td className="border border-slate-600 px-1 py-2 text-center font-semibold">
                      {item?.voucherNo || "N/A"}
                    </td>

                    <td className="border border-slate-600 px-1 py-2 text-center">
                      {item?.voucherType || "N/A"}
                    </td>

                    <td className="border border-slate-600 px-1 py-2 text-center">
                      {item?.voucherDate
                        ? dayjs(item.voucherDate).format("MMM D, YYYY")
                        : "N/A"}
                    </td>

                    <td className="border border-slate-600 px-1 py-2 text-right">
                      {nf(item?.debit)}
                    </td>

                    <td className="border border-slate-600 px-1 py-2 text-right">
                      {nf(item?.credit)}
                    </td>

                    <td className="border border-slate-600 px-1 py-2 text-right font-bold">
                      {nf(item?.runningBalance)}
                    </td>

                    <td className="border border-slate-600 px-2 py-2">
                      {item?.note || "N/A"}
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td
                  colSpan={10}
                  className="border border-slate-600 px-2 py-5 text-center text-[12px]"
                >
                  No approved Vendor transaction found for the selected period.
                </td>
              </tr>
            )}
          </tbody>

          <tfoot>
            <tr className="font-bold">
              <td
                colSpan={6}
                className="border border-slate-600 px-1 py-2 text-right"
              >
                Total
              </td>

              <td className="border border-slate-600 px-1 py-2 text-right">
                {nf(ledgerData?.summary?.periodDebit)}
              </td>

              <td className="border border-slate-600 px-1 py-2 text-right">
                {nf(ledgerData?.summary?.periodCredit)}
              </td>

              <td className="border border-slate-600 px-1 py-2 text-right">
                {nf(approvedEndBalance)}
              </td>

              <td className="border border-slate-600 px-2 py-2">
                Approved Closing Balance
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* ================================================================
          PENDING / AUTHORIZED TABLE
      ================================================================= */}

      {hasPendingData && (
        <div className="print-section mt-6">
          <div className="mb-2 text-center text-[14px] font-bold">
            Pending / Authorized Payment Payable
          </div>

          <table className="w-full table-fixed border-collapse border border-slate-600 text-[11px]">
            <thead>
              <tr>
                <th className="w-[3%] border border-slate-600 px-1 py-2">SL</th>

                <th className="w-[12%] border border-slate-600 px-1 py-2">
                  Company
                </th>

                <th className="w-[18%] border border-slate-600 px-1 py-2">
                  Vendor Name
                </th>

                <th className="w-[10%] border border-slate-600 px-1 py-2">
                  Voucher No
                </th>

                <th className="w-[10%] border border-slate-600 px-1 py-2">
                  Voucher Type
                </th>

                <th className="w-[8%] border border-slate-600 px-1 py-2">
                  Date
                </th>

                <th className="w-[7%] border border-slate-600 px-1 py-2">
                  Debit
                </th>

                <th className="w-[7%] border border-slate-600 px-1 py-2">
                  Credit
                </th>

                <th className="w-[8%] border border-slate-600 px-1 py-2">
                  Balance
                </th>

                <th className="w-[17%] border border-slate-600 px-1 py-2">
                  Note / Status
                </th>
              </tr>
            </thead>

            <tbody>
              {/* Pending BF */}

              <tr className="font-bold">
                <td
                  colSpan={6}
                  className="border border-slate-600 px-1 py-2 text-center"
                >
                  BF
                </td>

                <td className="border border-slate-600 px-1 py-2 text-right">
                  0.00
                </td>

                <td className="border border-slate-600 px-1 py-2 text-right">
                  0.00
                </td>

                <td className="border border-slate-600 px-1 py-2 text-right">
                  0.00
                </td>

                <td className="border border-slate-600 px-2 py-2">
                  Pending balance starts from zero
                </td>
              </tr>

              {/* Pending Rows */}

              {ledgerData.pendingData.map((item, index) => {
                const vendorInfo = getVendorInfo(item);

                return (
                  <tr key={`pending-${item?.id ?? index}`}>
                    <td className="border border-slate-600 px-1 py-2 text-center">
                      {index + 1}
                    </td>

                    <td className="border border-slate-600 px-1 py-2 text-center">
                      {item?.companyName || "N/A"}
                    </td>

                    <td className="border border-slate-600 px-1 py-2 text-center">
                      <div className="vendor-main-name text-[12px] font-bold">
                        {vendorInfo.name}
                      </div>

                      <div className="vendor-sub-info mt-1 text-[10px]">
                        {vendorInfo.code}

                        {vendorInfo.phone ? ` - ${vendorInfo.phone}` : ""}
                      </div>
                    </td>

                    <td className="border border-slate-600 px-1 py-2 text-center font-semibold">
                      {item?.voucherNo || "N/A"}
                    </td>

                    <td className="border border-slate-600 px-1 py-2 text-center">
                      {item?.voucherType || "PaymentPayable"}
                    </td>

                    <td className="border border-slate-600 px-1 py-2 text-center">
                      {item?.voucherDate
                        ? dayjs(item.voucherDate).format("MMM D, YYYY")
                        : "N/A"}
                    </td>

                    <td className="border border-slate-600 px-1 py-2 text-right">
                      {nf(item?.debit)}
                    </td>

                    <td className="border border-slate-600 px-1 py-2 text-right">
                      {nf(item?.credit)}
                    </td>

                    <td className="border border-slate-600 px-1 py-2 text-right font-bold">
                      {nf(item?.runningBalance)}
                    </td>

                    <td className="border border-slate-600 px-2 py-2">
                      <div>{item?.note || "N/A"}</div>

                      <div className="mt-1 text-[10px] font-bold">
                        Status: {item?.statusName || "Pending"}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>

            <tfoot>
              <tr className="font-bold">
                <td
                  colSpan={6}
                  className="border border-slate-600 px-1 py-2 text-right"
                >
                  Pending Total
                </td>

                <td className="border border-slate-600 px-1 py-2 text-right">
                  {nf(pendingDebit)}
                </td>

                <td className="border border-slate-600 px-1 py-2 text-right">
                  {nf(pendingCredit)}
                </td>

                <td className="border border-slate-600 px-1 py-2 text-right">
                  {nf(pendingNet)}
                </td>

                <td className="border border-slate-600 px-2 py-2">
                  Pending Net
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {/* ================================================================
          FINAL BALANCE SUMMARY
      ================================================================= */}

      <div className="print-section final-summary-text mt-5 grid grid-cols-3 border border-slate-600 text-[13px] font-bold">
        <div className="border-r border-slate-600 px-3 py-3">
          Approved End Balance: <span>{nf(approvedEndBalance)}</span>
        </div>

        <div className="border-r border-slate-600 px-3 py-3 text-center">
          Pending Net (Credit - Debit): <span>{nf(pendingNet)}</span>
        </div>

        <div className="px-3 py-3 text-right">
          Final Balance: <span>{nf(finalBalance)}</span>
        </div>
      </div>

      {/* ================================================================
          SIGNATURE
      ================================================================= */}

      <div className="mt-16 grid grid-cols-3 gap-16 text-center text-[12px]">
        <div>
          <div className="border-black border-t pt-2">Prepared By</div>
        </div>

        <div>
          <div className="border-black border-t pt-2">Checked By</div>
        </div>

        <div>
          <div className="border-black border-t pt-2">Authorized By</div>
        </div>
      </div>
    </div>
  );
};

/*
|--------------------------------------------------------------------------
| Info Item
|--------------------------------------------------------------------------
*/
const InfoItem = ({ label, value }) => {
  return (
    <div className="border-b border-r border-slate-600 px-3 py-2 text-[12px]">
      <span className="font-bold">{label}:</span> <span>{value || "N/A"}</span>
    </div>
  );
};

/*
|--------------------------------------------------------------------------
| Summary Item
|--------------------------------------------------------------------------
*/
const SummaryItem = ({ label, value, important = false }) => {
  return (
    <div
      className={`summary-box border-b border-r border-slate-600 px-2 py-2 text-center ${
        important ? "font-bold" : ""
      }`}
    >
      <div className="text-[10.5px] font-semibold">{label}</div>

      <div className="mt-1 text-[12px] font-bold">{value}</div>
    </div>
  );
};

export default PrintVendorLedger;