import React, { useEffect, useMemo, useState } from "react";

import ReactSelect from "react-select";
import Flatpickr from "react-flatpickr";
import dayjs from "dayjs";

import { toast } from "react-toastify";
import Button from "@/components/ui/Button";
import CompanyService from "@/services/CompanyService";
import ScmVendorService from "@/services/ScmVendorService";
import VendorService from "@/services/VendorService";

/*
|--------------------------------------------------------------------------
| Vendor Type Options
|--------------------------------------------------------------------------
*/
const TYPE_OPTIONS = [
  {
    label: "Local",
    value: "local",
  },
  {
    label: "Fixed",
    value: "fixed",
  },
  {
    label: "Foreign",
    value: "foreign",
  },
];

/*
|--------------------------------------------------------------------------
| Empty Report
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

  reportData: [],

  /*
   * Pending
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

///
const EMPTY_WORKFLOW_DATA = {
  vendor: null,

  summary: {
    poCount: 0,
    qcCount: 0,
    grnCount: 0,
  },

  poDetails: [],
  qcDetails: [],
  grnDetails: [],
};
///

const VendorLedgerIndex = () => {
  /*
  |--------------------------------------------------------------------------
  | Company
  |--------------------------------------------------------------------------
  */
  const [companies, setCompanies] = useState([]);

  const [company, setCompany] = useState(null);

  /*
  |--------------------------------------------------------------------------
  | Vendor Type
  |--------------------------------------------------------------------------
  */
  const [vendorType, setVendorType] = useState(TYPE_OPTIONS[0]);

  /*
  |--------------------------------------------------------------------------
  | Vendor
  |--------------------------------------------------------------------------
  */
  const [vendors, setVendors] = useState([]);

  const [vendor, setVendor] = useState(null);

  /*
  |--------------------------------------------------------------------------
  | Date
  |--------------------------------------------------------------------------
  */
  const [fromDate, setFromDate] = useState(
    dayjs().startOf("month").format("YYYY-MM-DD"),
  );

  const [toDate, setToDate] = useState(dayjs().format("YYYY-MM-DD"));

  /*
  |--------------------------------------------------------------------------
  | Report
  |--------------------------------------------------------------------------
  */
  const [ledgerData, setLedgerData] = useState(EMPTY_LEDGER_DATA);

  const [vendorLoading, setVendorLoading] = useState(false);

  const [reportLoading, setReportLoading] = useState(false);

  const [searched, setSearched] = useState(false);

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
  | Vendor Row Information
  |--------------------------------------------------------------------------
  */
  const getRowVendorInfo = (item) => {
    const name =
      item?.vendorName ||
      item?.legalName ||
      item?.displayName ||
      ledgerData?.vendor?.legalName ||
      ledgerData?.vendor?.displayName ||
      vendor?.legalName ||
      "N/A";

    const code =
      item?.vendorCode ||
      ledgerData?.vendor?.vendorCode ||
      vendor?.vendorCode ||
      "";

    const phone =
      item?.vendorPhone ||
      item?.phone ||
      ledgerData?.vendor?.phone ||
      vendor?.phone ||
      "";

    return {
      name,
      code,
      phone,
    };
  };

  /*
  |--------------------------------------------------------------------------
  | Companies
  |--------------------------------------------------------------------------
  */
  const getCompanies = async () => {
    try {
      const companyData = await new CompanyService().getAll();

      const options = (Array.isArray(companyData) ? companyData : []).map(
        (item) => ({
          label: item?.nameEn || item?.name || `Company #${item?.id}`,

          value: item?.id,
        }),
      );

      setCompanies(options);
    } catch (error) {
      console.error(error);

      toast.error("Failed to load companies.");
    }
  };

  /*
  |--------------------------------------------------------------------------
  | Vendors
  |--------------------------------------------------------------------------
  */

const getVendors = async () => {
  setVendorLoading(true);

  try {
    const res = await new VendorService().getSelector({
      status: "active",
      limit: 5000,
    });

    const vendorData = Array.isArray(res)
      ? res
      : Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res?.data?.data)
          ? res.data.data
          : [];

    const options = vendorData
      .filter(
        (item) =>
          String(item?.status || "").toLowerCase() === "active"
      )
      .map((item) => {
        const scmVendorId = Number(item?.id);

        const code =
          item?.vendor_code || item?.vendorCode || "N/A";

        const name =
          item?.display_name ||
          item?.displayName ||
          item?.legal_name ||
          item?.legalName ||
          "N/A";

        return {
          // Dropdown uses SCM Vendor ID.
          value: scmVendorId,
          vendorId: scmVendorId,

          label: `${code} - ${name}`,

          vendorCode: code,
          legalName: name,
          phone: item?.phone || "",

          vendorType: String(
            item?.vendor_category ||
            item?.profileCategory ||
            "local"
          ).toLowerCase(),

          companyId: item?.company_id ?? item?.companyId ?? null,
          companyName: item?.companyName || "N/A",

          originalData: item,
        };
      })
      .filter((item) => Number.isInteger(item.value) && item.value > 0);

    setVendors(options);
  } catch (error) {
    console.error(
      "SCM Vendor loading error:",
      error?.response?.data || error
    );

    setVendors([]);
    toast.error("Failed to load SCM vendors.");
  } finally {
    setVendorLoading(false);
  }
};

  //
  const [workflowData, setWorkflowData] = useState(EMPTY_WORKFLOW_DATA);

  const [workflowLoading, setWorkflowLoading] = useState(false);

  const [workflowLoaded, setWorkflowLoaded] = useState(false);
  //

  /*
  |--------------------------------------------------------------------------
  | Initial Load
  |--------------------------------------------------------------------------
  */
  useEffect(() => {
    getCompanies();

    getVendors();
  }, []);

  /*
  |--------------------------------------------------------------------------
  | Company Change
  |--------------------------------------------------------------------------
  */
  useEffect(() => {
    setLedgerData(EMPTY_LEDGER_DATA);

    setSearched(false);
  }, [company]);

  /*
  |--------------------------------------------------------------------------
  | Vendor Type Change
  |--------------------------------------------------------------------------
  */
  useEffect(() => {
    setVendor(null);

    setLedgerData(EMPTY_LEDGER_DATA);

    setWorkflowData(EMPTY_WORKFLOW_DATA);

    setWorkflowLoaded(false);

    setSearched(false);
  }, [vendorType]);

  /*
  |--------------------------------------------------------------------------
  | Vendor Filter
  |--------------------------------------------------------------------------
  */
  const filteredVendors = useMemo(() => {
    let result = [...vendors];

    if (vendorType?.value) {
      const selectedType = String(vendorType.value).toLowerCase();

      result = result.filter((item) => {
        const itemType = String(item?.vendorType || "local").toLowerCase();

        return itemType === selectedType;
      });
    }

    return result;
  }, [vendors, vendorType]);

  /*
  |--------------------------------------------------------------------------
  | Vendor Change
  |--------------------------------------------------------------------------
  */
  const handleVendorChange = (option) => {
    setVendor(option);

    setLedgerData(EMPTY_LEDGER_DATA);

    setWorkflowData(EMPTY_WORKFLOW_DATA);

    setWorkflowLoaded(false);

    setWorkflowLoading(false);

    setSearched(false);
  }

  /*
  |--------------------------------------------------------------------------
  | Search
  |--------------------------------------------------------------------------
  */

const handleSearch = async () => {
  if (!vendor?.vendorId) {
    toast.error("Please select a vendor.");
    return;
  }

  if (!fromDate || !toDate) {
    toast.error("Please select report dates.");
    return;
  }

  if (dayjs(toDate).isBefore(dayjs(fromDate))) {
    toast.error("To Date cannot be before From Date.");
    return;
  }

  setReportLoading(true);
  setWorkflowLoading(true);
  setLedgerData(EMPTY_LEDGER_DATA);
  setWorkflowData(EMPTY_WORKFLOW_DATA);
  setWorkflowLoaded(false);
  setSearched(true);

  const scmVendorId = Number(vendor.vendorId);
  const scmService = new ScmVendorService();

  try {
    // 1. Get individual vendor detail from SCM.
    const vendorDetail = await new VendorService().getOne(
      scmVendorId
    );

    // 2. Get Sales Ledger ID from SCM vendor detail.
    const ledgerId = Number(
      vendorDetail?.sales_ledger_id ||
      vendorDetail?.salesLedgerId ||
      0
    );

    if (!Number.isInteger(ledgerId) || ledgerId <= 0) {
      throw new Error(
        `Sales Ledger ID missing for vendor: ${vendor.vendorCode}`
      );
    }

    // 3. Load Ledger Report from Sales public API.
    const response = await scmService.vendorLedgerReport({
      ledgerId,
      companyId: company?.value || undefined,
      vendorType: vendorType?.value || undefined,
      fromDate: dayjs(fromDate).format("YYYY-MM-DD"),
      toDate: dayjs(toDate).format("YYYY-MM-DD"),
    });

    setLedgerData(response);

    // 4. Load PO/QC/GRN workflow from SCM.
    // Use SCM Vendor ID, not Sales Ledger ID.
  } catch (error) {
    console.error(
      "Vendor Ledger Error:",
      error?.response?.data || error
    );

    setLedgerData(EMPTY_LEDGER_DATA);

    toast.error(
      error?.response?.data?.message ||
      error?.message ||
      "Failed to load Vendor Ledger."
    );
  } finally {
    setReportLoading(false);
  }

  try {
    const workflow = await new ScmVendorService().vendorWorkflow(
  vendor.vendorId,
  company?.value || null
);

setWorkflowData(workflow);
setWorkflowLoaded(true);
  } catch (error) {
    console.error(
      "Vendor Workflow Error:",
      error?.response?.data || error
    );

    setWorkflowData(EMPTY_WORKFLOW_DATA);
    setWorkflowLoaded(false);

    toast.error(
      error?.response?.data?.message ||
      "Failed to load Vendor workflow."
    );
  } finally {
    setWorkflowLoading(false);
  }
};


  /*
  |--------------------------------------------------------------------------
  | Reset
  |--------------------------------------------------------------------------
  */
  const handleReset = () => {
    setCompany(null);

    setVendorType(TYPE_OPTIONS[0]);

    setVendor(null);

    setFromDate(dayjs().startOf("month").format("YYYY-MM-DD"));

    setToDate(dayjs().format("YYYY-MM-DD"));

    setLedgerData(EMPTY_LEDGER_DATA);

    setWorkflowData(EMPTY_WORKFLOW_DATA);

    setWorkflowLoaded(false);

    setWorkflowLoading(false);

    setSearched(false);
  };

  /*
  |--------------------------------------------------------------------------
  | Print
  |--------------------------------------------------------------------------
  */


const handlePrint = () => {
  // Get actual Sales Ledger ID from loaded Sales API response.
  const salesLedgerId = Number(ledgerData?.ledger?.id || 0);

  if (!Number.isInteger(salesLedgerId) || salesLedgerId <= 0) {
    toast.error(
      "Sales Ledger ID not found. Please search the report first."
    );
    return;
  }

  const params = new URLSearchParams({
    ledgerId: String(salesLedgerId),
    fromDate: dayjs(fromDate).format("YYYY-MM-DD"),
    toDate: dayjs(toDate).format("YYYY-MM-DD"),
  });

  if (company?.value) {
    params.set("companyId", String(company.value));
  }

  if (vendorType?.value) {
    params.set("vendorType", vendorType.value);
  }

  // Correct route based on your App.jsx
  const printUrl = `/_print/vendor-ledger-print?${params.toString()}`;

  window.open(printUrl, "_blank", "noopener,noreferrer");
};


  /*
  |--------------------------------------------------------------------------
  | Final Balance Color
  |--------------------------------------------------------------------------
  */
  const finalBalance = Number(ledgerData?.pendingSummary?.finalBalance || 0);

  const pendingNet = Number(ledgerData?.pendingSummary?.pendingNet || 0);
  //
  /*
|--------------------------------------------------------------------------
| SCM GRN - only GRNs having items
|--------------------------------------------------------------------------
*/

  const displayGrnDetails = useMemo(() => {
    if (!Array.isArray(workflowData?.grnDetails)) {
      return [];
    }

    return workflowData.grnDetails.filter(
      (grn) => Array.isArray(grn?.items) && grn.items.length > 0,
    );
  }, [workflowData?.grnDetails]);

  /*
|--------------------------------------------------------------------------
| SCM GRN Total Amount - visible GRN only
|--------------------------------------------------------------------------
*/

  const grnTotalAmount = useMemo(() => {
    return displayGrnDetails.reduce(
      (sum, item) => sum + Number(item?.amount || 0),
      0,
    );
  }, [displayGrnDetails]);

  /*
|--------------------------------------------------------------------------
| Same PO Row Span
|--------------------------------------------------------------------------
*/

  const getGrnPoRowSpan = (index) => {
    const currentPo = displayGrnDetails[index]?.poNo;

    // previous row same PO হলে এখানে PO cell render হবে না
    if (index > 0 && displayGrnDetails[index - 1]?.poNo === currentPo) {
      return 0;
    }

    let rowSpan = 1;

    for (let i = index + 1; i < displayGrnDetails.length; i++) {
      if (displayGrnDetails[i]?.poNo === currentPo) {
        rowSpan++;
      } else {
        break;
      }
    }

    return rowSpan;
  };

  return (
    <div>
      <h4>Vendor Ledger</h4>

      {/* ================================================================
          FILTER
      ================================================================= */}

      <div className="my-4 grid grid-cols-1 gap-3 rounded-xl border border-primary-500 p-4 shadow-sm md:grid-cols-5">
        {/* Company */}

        <div>
          <label className="form-label">Company</label>

          <ReactSelect
            className="react-select"
            classNamePrefix="select"
            value={company}
            options={companies}
            onChange={setCompany}
            placeholder="All Companies"
            isClearable
            isSearchable
          />
        </div>

        {/* Vendor Type */}

        <div>
          <label className="form-label">Vendor Type</label>

          <ReactSelect
            className="react-select"
            classNamePrefix="select"
            value={vendorType}
            options={TYPE_OPTIONS}
            onChange={setVendorType}
            placeholder="All Vendor Types"
            isClearable
            isSearchable
          />
        </div>

        {/* Vendor */}

        <div>
          <label className="form-label">Vendor</label>

          <ReactSelect
            className="react-select"
            classNamePrefix="select"
            value={vendor}
            options={filteredVendors}
            onChange={handleVendorChange}
            placeholder={vendorLoading ? "Loading Vendors..." : "Select Vendor"}
            isLoading={vendorLoading}
            isDisabled={vendorLoading}
            isClearable
            isSearchable
            noOptionsMessage={() =>
              vendorLoading ? "Loading Vendors..." : "No Vendor Ledger Found"
            }
          />
        </div>

        {/* From Date */}

        <div>
          <label className="form-label">From Date</label>

          <Flatpickr
            value={fromDate}
            options={{
              dateFormat: "Y-m-d",
            }}
            className="form-control py-2"
            onChange={(selectedDates, dateString) => {
              setFromDate(dateString);
            }}
          />
        </div>

        {/* To Date */}

        <div>
          <label className="form-label">To Date</label>

          <Flatpickr
            value={toDate}
            options={{
              dateFormat: "Y-m-d",
            }}
            className="form-control py-2"
            onChange={(selectedDates, dateString) => {
              setToDate(dateString);
            }}
          />
        </div>

        {/* Buttons */}

        <div className="flex items-center justify-between gap-2 md:col-span-5">
          <div className="flex items-center gap-2">
            <Button
              text="Search"
              icon="heroicons:magnifying-glass"
              className="btn-sm bg-primary-500"
              isLoading={reportLoading}
              disabled={reportLoading}
              onClick={handleSearch}
            />

            <Button
              text="Reset"
              icon="heroicons:arrow-path"
              className="btn-sm bg-danger-500"
              disabled={reportLoading}
              onClick={handleReset}
            />
          </div>

          <Button
            text="Print"
            icon="heroicons:printer"
            className="btn-sm bg-success-500"
            disabled={
                reportLoading ||
                !ledgerData?.ledger?.id
              }
            onClick={handlePrint}
          />
        </div>
      </div>

      {/* ================================================================
          VENDOR INFO
      ================================================================= */}

      {/* {ledgerData?.vendor && (
        <div className="mb-3 rounded-lg border border-blue-300 bg-blue-50 p-3 text-sm text-blue-800 dark:border-blue-700 dark:bg-blue-900/20 dark:text-blue-200">
          <div className="flex flex-wrap gap-x-6 gap-y-1">
            <span>
              <strong>Vendor:</strong>{" "}
              {ledgerData.vendor?.legalName ||
                ledgerData.vendor?.displayName ||
                "N/A"}
            </span>

            <span>
              <strong>Code:</strong> {ledgerData.vendor?.vendorCode || "N/A"}
            </span>

            <span>
              <strong>Company:</strong>{" "}
              {ledgerData.filters?.companyName || "All Companies"}
            </span>
          </div>
        </div>
      )} */}

      {/* ================================================================
          APPROVED SUMMARY
      ================================================================= */}

      {searched && (
        <div className="mb-4 grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-7">
          <SummaryCard
            label="Opening Balance"
            value={nf(ledgerData.summary?.openingBalance)}
            color="slate"
          />

          <SummaryCard
            label="Previous Debit"
            value={nf(ledgerData.summary?.previousDebit)}
            color="red"
          />

          <SummaryCard
            label="Previous Credit"
            value={nf(ledgerData.summary?.previousCredit)}
            color="green"
          />

          <SummaryCard
            label="Previous Balance"
            value={nf(ledgerData.summary?.previousBalance)}
            color="blue"
          />

          <SummaryCard
            label="Period Debit"
            value={nf(ledgerData.summary?.periodDebit)}
            color="red"
          />

          <SummaryCard
            label="Period Credit"
            value={nf(ledgerData.summary?.periodCredit)}
            color="green"
          />

          <SummaryCard
            label="Closing Balance"
            value={nf(ledgerData.summary?.closingBalance)}
            color="amber"
          />
        </div>
      )}

      {/* ================================================================
          APPROVED TRANSACTIONS
      ================================================================= */}

      {searched && (
        <>
          {ledgerData.reportData.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full table-auto border-collapse border border-slate-300 text-sm">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-700">
                    <th className="border border-slate-300 p-2">SL</th>

                    <th className="border border-slate-300 p-2">Company</th>

                    <th className="min-w-[260px] border border-slate-300 p-2">
                      Vendor Name
                    </th>

                    <th className="border border-slate-300 p-2">Voucher No</th>

                    <th className="border border-slate-300 p-2">
                      Voucher Type
                    </th>

                    <th className="border border-slate-300 p-2">Date</th>

                    <th className="border border-slate-300 p-2">Debit</th>

                    <th className="border border-slate-300 p-2">Credit</th>

                    <th className="border border-slate-300 p-2">Balance</th>

                    <th className="border border-slate-300 p-2">Note</th>
                  </tr>
                </thead>

                <tbody>
                  {/* BF */}

                  <tr className="font-semibold">
                    <td
                      colSpan={6}
                      className="border border-slate-300 p-2 text-center"
                    >
                      BF
                    </td>

                    <td className="border border-slate-300 p-2 text-right">
                      0.00
                    </td>

                    <td className="border border-slate-300 p-2 text-right">
                      0.00
                    </td>

                    <td className="border border-slate-300 p-2 text-right text-blue-600">
                      {nf(ledgerData.summary?.previousBalance)}
                    </td>

                    <td className="border border-slate-300 p-2" />
                  </tr>

                  {ledgerData.reportData.map((item, index) => {
                    const vendorInfo = getRowVendorInfo(item);

                    return (
                      <tr key={item?.id ?? index}>
                        <td className="border border-slate-300 p-2 text-center">
                          {index + 1}
                        </td>

                        <td className="border border-slate-300 p-2 text-center">
                          {item?.companyName || "N/A"}
                        </td>

                        <td className="border border-slate-300 p-2 text-center">
                          <div className="font-semibold">{vendorInfo.name}</div>

                          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            {vendorInfo.code && vendorInfo.phone
                              ? `${vendorInfo.code} - ${vendorInfo.phone}`
                              : vendorInfo.code || vendorInfo.phone || "N/A"}
                          </div>
                        </td>

                        <td className="border border-slate-300 p-2 text-center font-medium text-blue-600">
                          {item?.voucherNo || "N/A"}
                        </td>

                        <td className="border border-slate-300 p-2 text-center">
                          {item?.voucherType || "N/A"}
                        </td>

                        <td className="border border-slate-300 p-2 text-center">
                          {item?.voucherDate
                            ? dayjs(item.voucherDate).format("MMM D, YYYY")
                            : "N/A"}
                        </td>

                        <td className="border border-slate-300 p-2 text-right">
                          {nf(item?.debit)}
                        </td>

                        <td className="border border-slate-300 p-2 text-right">
                          {nf(item?.credit)}
                        </td>

                        <td className="border border-slate-300 p-2 text-right font-semibold text-blue-600">
                          {nf(item?.runningBalance)}
                        </td>

                        <td className="border border-slate-300 p-2">
                          {item?.note || "N/A"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>

                <tfoot>
                  <tr className="bg-slate-100 font-bold dark:bg-slate-700">
                    <td
                      colSpan={6}
                      className="border border-slate-300 p-2 text-right"
                    >
                      Total
                    </td>

                    <td className="border border-slate-300 p-2 text-right">
                      {nf(ledgerData.summary?.periodDebit)}
                    </td>

                    <td className="border border-slate-300 p-2 text-right">
                      {nf(ledgerData.summary?.periodCredit)}
                    </td>

                    <td className="border border-slate-300 p-2 text-right text-blue-600">
                      {nf(ledgerData.summary?.closingBalance)}
                    </td>

                    <td className="border border-slate-300 p-2" />
                  </tr>
                </tfoot>
              </table>
            </div>
          ) : !reportLoading ? (
            <div className="rounded-lg border border-slate-300 p-6 text-center text-slate-500">
              No approved Vendor transaction found for the selected period.
            </div>
          ) : null}
        </>
      )}

      {/* ================================================================
          PENDING PAYMENT PAYABLE
      ================================================================= */}

      {searched && (
        <div className="mt-6">
          <h6 className="mb-3 text-center font-semibold">
            Pending / Authorized Payment Payable
          </h6>

          {ledgerData.pendingData?.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full table-auto border-collapse border border-slate-300 text-sm">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-700">
                    <th className="border border-slate-300 p-2">SL</th>

                    <th className="border border-slate-300 p-2">Company</th>

                    <th className="min-w-[260px] border border-slate-300 p-2">
                      Vendor Name
                    </th>

                    <th className="border border-slate-300 p-2">Voucher No</th>

                    <th className="border border-slate-300 p-2">
                      Voucher Type
                    </th>

                    <th className="border border-slate-300 p-2">Date</th>

                    <th className="border border-slate-300 p-2">Debit</th>

                    <th className="border border-slate-300 p-2">Credit</th>

                    <th className="border border-slate-300 p-2">Balance</th>

                    <th className="border border-slate-300 p-2">Note</th>
                  </tr>
                </thead>

                <tbody>
                  {/* Pending BF */}

                  <tr className="font-semibold">
                    <td
                      colSpan={6}
                      className="border border-slate-300 p-2 text-center"
                    >
                      BF
                    </td>

                    <td className="border border-slate-300 p-2 text-right">
                      0.00
                    </td>

                    <td className="border border-slate-300 p-2 text-right">
                      0.00
                    </td>

                    <td className="border border-slate-300 p-2 text-right text-blue-600">
                      0.00
                    </td>

                    <td className="border border-slate-300 p-2" />
                  </tr>

                  {ledgerData.pendingData.map((item, index) => {
                    const vendorInfo = getRowVendorInfo(item);

                    return (
                      <tr key={`pending-${item?.id ?? index}`}>
                        <td className="border border-slate-300 p-2 text-center">
                          {index + 1}
                        </td>

                        <td className="border border-slate-300 p-2 text-center">
                          {item?.companyName || "N/A"}
                        </td>

                        <td className="border border-slate-300 p-2 text-center">
                          <div className="font-semibold">{vendorInfo.name}</div>

                          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            {vendorInfo.code && vendorInfo.phone
                              ? `${vendorInfo.code} - ${vendorInfo.phone}`
                              : vendorInfo.code || vendorInfo.phone || "N/A"}
                          </div>
                        </td>

                        <td className="border border-slate-300 p-2 text-center font-medium text-blue-600">
                          {item?.voucherNo || "N/A"}
                        </td>

                        <td className="border border-slate-300 p-2 text-center">
                          {item?.voucherType || "PaymentPayable"}
                        </td>

                        <td className="border border-slate-300 p-2 text-center">
                          {item?.voucherDate
                            ? dayjs(item.voucherDate).format("MMM D, YYYY")
                            : "N/A"}
                        </td>

                        <td className="border border-slate-300 p-2 text-right">
                          {nf(item?.debit)}
                        </td>

                        <td className="border border-slate-300 p-2 text-right">
                          {nf(item?.credit)}
                        </td>

                        <td
                          className={`border border-slate-300 p-2 text-right font-semibold ${
                            Number(item?.runningBalance || 0) < 0
                              ? "text-red-500"
                              : "text-blue-600"
                          }`}
                        >
                          {nf(item?.runningBalance)}
                        </td>

                        <td className="border border-slate-300 p-2">
                          <div>{item?.note || "N/A"}</div>

                          <div className="mt-1 text-xs text-amber-500">
                            Status: {item?.statusName || "Pending"}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>

                <tfoot>
                  <tr className="bg-slate-100 font-bold dark:bg-slate-700">
                    <td
                      colSpan={6}
                      className="border border-slate-300 p-2 text-right"
                    >
                      Total
                    </td>

                    <td className="border border-slate-300 p-2 text-right">
                      {nf(ledgerData.pendingSummary?.pendingDebit)}
                    </td>

                    <td className="border border-slate-300 p-2 text-right">
                      {nf(ledgerData.pendingSummary?.pendingCredit)}
                    </td>

                    <td
                      className={`border border-slate-300 p-2 text-right ${
                        pendingNet < 0 ? "text-red-500" : "text-green-500"
                      }`}
                    >
                      {nf(pendingNet)}
                    </td>

                    <td className="border border-slate-300 p-2" />
                  </tr>
                </tfoot>
              </table>
            </div>
          ) : (
            <div className="text-sm text-slate-500">
              No pending Payment Payable data available.
            </div>
          )}
        </div>
      )}

      {/* ================================================================
          FINAL SUMMARY
      ================================================================= */}

      {searched && (
        <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-slate-300 p-3 text-sm font-semibold md:grid-cols-3">
          {/* Approved */}

          <div>
            Approved End Balance:{" "}
            <span className="text-blue-500">
              {nf(ledgerData.summary?.closingBalance)}
            </span>
          </div>

          {/* Pending Net */}

          <div className="text-center">
            Pending Net (Credit - Debit):{" "}
            <span
              className={pendingNet < 0 ? "text-red-500" : "text-green-500"}
            >
              {nf(pendingNet)}
            </span>
          </div>

          {/* Final */}

          <div className="text-right">
            Final Balance:{" "}
            <span
              className={finalBalance < 0 ? "text-red-500" : "text-green-500"}
            >
              {nf(finalBalance)}
            </span>
          </div>
        </div>
      )}

      {/* ================================================================
          SCM VENDOR WORKFLOW - COMPACT / BOTTOM
          Loads only after Search button click
      ================================================================= */}

      {searched && vendor && (
        <div className="mt-3 rounded-lg border border-slate-300 p-2 dark:border-slate-700">
          {/* Compact Header */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-sm font-semibold">SCM Vendor Workflow</span>

              <span className="truncate text-xs text-slate-500 dark:text-slate-400">
                {workflowData?.vendor?.vendorCode ||
                  vendor?.vendorCode ||
                  "N/A"}
                {" - "}
                {workflowData?.vendor?.legalName ||
                  workflowData?.vendor?.displayName ||
                  vendor?.legalName ||
                  "N/A"}
                {(workflowData?.vendor?.phone || vendor?.phone) &&
                  ` - ${workflowData?.vendor?.phone || vendor?.phone}`}
              </span>
            </div>

            {workflowLoading ? (
              <div className="flex items-center gap-1.5 text-xs font-medium text-blue-500">
                <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
                Loading...
              </div>
            ) : workflowLoaded ? (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="rounded border border-blue-300 bg-blue-50 px-2 py-1 font-semibold text-blue-700 dark:border-blue-700 dark:bg-blue-900/20 dark:text-blue-300">
                  PO: {workflowData?.summary?.poCount || 0}
                </span>

                <span className="rounded border border-amber-300 bg-amber-50 px-2 py-1 font-semibold text-amber-700 dark:border-amber-700 dark:bg-amber-900/20 dark:text-amber-300">
                  QC: {workflowData?.summary?.qcCount || 0}
                </span>

                <span className="rounded border border-green-300 bg-green-50 px-2 py-1 font-semibold text-green-700 dark:border-green-700 dark:bg-green-900/20 dark:text-green-300">
                  {/* GRN: {workflowData?.summary?.grnCount || 0} */}
                  GRN: {displayGrnDetails.length}
                </span>
                <span className="rounded border border-cyan-300 bg-cyan-50 px-2 py-1 font-semibold text-cyan-700 dark:border-cyan-700 dark:bg-cyan-900/20 dark:text-cyan-300">
                  Total Amount: {nf(grnTotalAmount)}
                </span>
              </div>
            ) : null}
          </div>

          {!workflowLoading && workflowLoaded && (
            <div className="mt-2 space-y-1.5">
              {/* Purchase Orders - collapsed by default */}
              {workflowData?.poDetails?.length > 0 && (
                <details className="overflow-hidden rounded border border-slate-300 dark:border-slate-700">
                  <summary className="cursor-pointer bg-slate-50 px-2 py-1.5 text-xs font-semibold dark:bg-slate-800">
                    Purchase Orders ({workflowData.poDetails.length})
                  </summary>

                  <div className="max-h-[320px] overflow-auto">
                    <table className="w-full border-collapse text-xs">
                      <thead className="sticky top-0 z-[1] bg-slate-100 dark:bg-slate-700">
                        <tr>
                          <th className="border border-slate-300 p-1.5">SL</th>
                          <th className="border border-slate-300 p-1.5">
                            PO No
                          </th>
                          <th className="border border-slate-300 p-1.5">
                            Date
                          </th>
                          <th className="border border-slate-300 p-1.5">
                            Company
                          </th>
                          <th className="border border-slate-300 p-1.5">
                            Sector
                          </th>
                          <th className="border border-slate-300 p-1.5">
                            Amount
                          </th>
                          <th className="border border-slate-300 p-1.5">
                            Status
                          </th>
                        </tr>
                      </thead>

                      <tbody>
                        {workflowData.poDetails.map((item, index) => (
                          <tr key={`workflow-po-${item?.id ?? index}`}>
                            <td className="border border-slate-300 p-1.5 text-center">
                              {index + 1}
                            </td>

                            <td className="border border-slate-300 p-1.5 text-center font-medium text-blue-600">
                              {item?.poNo || "N/A"}
                            </td>

                            <td className="whitespace-nowrap border border-slate-300 p-1.5 text-center">
                              {item?.poDate
                                ? dayjs(item.poDate).format("MMM D, YYYY")
                                : "N/A"}
                            </td>

                            <td className="border border-slate-300 p-1.5">
                              {item?.companyName || "N/A"}
                            </td>

                            <td className="border border-slate-300 p-1.5">
                              {item?.sectorName || "N/A"}
                            </td>

                            <td className="border border-slate-300 p-1.5 text-right font-semibold">
                              {nf(item?.grandTotal)} {item?.currency || ""}
                            </td>

                            <td className="border border-slate-300 p-1.5 text-center capitalize">
                              {item?.status || "N/A"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              )}

              {/* QC Details - collapsed by default */}
              {workflowData?.qcDetails?.length > 0 && (
                <details className="overflow-hidden rounded border border-slate-300 dark:border-slate-700">
                  <summary className="cursor-pointer bg-slate-50 px-2 py-1.5 text-xs font-semibold dark:bg-slate-800">
                    Quality Control ({workflowData.qcDetails.length})
                  </summary>

                  <div className="max-h-[320px] overflow-auto">
                    <table className="w-full border-collapse text-xs">
                      <thead className="sticky top-0 z-[1] bg-slate-100 dark:bg-slate-700">
                        <tr>
                          <th className="border border-slate-300 p-1.5">SL</th>
                          <th className="border border-slate-300 p-1.5">
                            QC No
                          </th>
                          <th className="border border-slate-300 p-1.5">PO</th>
                          <th className="border border-slate-300 p-1.5">
                            Product
                          </th>
                          <th className="border border-slate-300 p-1.5">
                            Received
                          </th>
                          <th className="border border-slate-300 p-1.5">
                            Passed
                          </th>
                          <th className="border border-slate-300 p-1.5">
                            Failed
                          </th>
                          <th className="border border-slate-300 p-1.5">
                            Status
                          </th>
                        </tr>
                      </thead>

                      <tbody>
                        {workflowData.qcDetails.map((item, index) => (
                          <tr key={`workflow-qc-${item?.id ?? index}`}>
                            <td className="border border-slate-300 p-1.5 text-center">
                              {index + 1}
                            </td>

                            <td className="border border-slate-300 p-1.5 text-center font-medium text-blue-600">
                              {item?.inspectionNo || item?.qcNo || "N/A"}
                            </td>

                            <td className="border border-slate-300 p-1.5 text-center">
                              {item?.poNo || "N/A"}
                            </td>

                            <td className="border border-slate-300 p-1.5">
                              <div className="font-medium">
                                {item?.productName || "N/A"}
                              </div>

                              {(item?.productCode || item?.unit) && (
                                <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                  {[item?.productCode, item?.unit]
                                    .filter(Boolean)
                                    .join(" - ")}
                                </div>
                              )}
                            </td>

                            <td className="border border-slate-300 p-1.5 text-right">
                              {nf(item?.receivedQty)}
                            </td>

                            <td className="border border-slate-300 p-1.5 text-right text-green-600">
                              {nf(item?.passedQty)}
                            </td>

                            <td className="border border-slate-300 p-1.5 text-right text-red-500">
                              {nf(item?.failedQty)}
                            </td>

                            <td className="border border-slate-300 p-1.5 text-center capitalize">
                              {item?.result || item?.status || "N/A"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              )}

              {/* GRN Details - collapsed by default */}
              {displayGrnDetails.length > 0 && (
                <details className="overflow-hidden rounded border border-slate-300 dark:border-slate-700">
                  <summary className="cursor-pointer bg-slate-50 px-2 py-1.5 text-xs font-semibold dark:bg-slate-800">
                    Goods Receive / GRN ({displayGrnDetails.length})
                  </summary>

                  <div className="max-h-[320px] overflow-auto">
                    <table className="w-full border-collapse text-xs">
                      <thead className="sticky top-0 z-[1] bg-slate-100 dark:bg-slate-700">
                        <tr>
                          <th className="border border-slate-300 p-1.5">SL</th>
                          <th className="border border-slate-300 p-1.5">
                            GRN No
                          </th>
                          <th className="border border-slate-300 p-1.5">PO</th>
                          <th className="border border-slate-300 p-1.5">
                            Date
                          </th>
                          <th className="border border-slate-300 p-1.5">
                            Company / Sector
                          </th>
                          <th className="border border-slate-300 p-1.5">
                            Amount
                          </th>
                          <th className="border border-slate-300 p-1.5">
                            Received
                          </th>
                          <th className="border border-slate-300 p-1.5">
                            Accepted
                          </th>
                          <th className="border border-slate-300 p-1.5">
                            Rejected
                          </th>
                          <th className="border border-slate-300 p-1.5">
                            Pending QC
                          </th>
                          <th className="border border-slate-300 p-1.5">
                            Invoice
                          </th>
                          <th className="border border-slate-300 p-1.5">
                            Status
                          </th>
                        </tr>
                      </thead>

                      <tbody>
                        {displayGrnDetails.map((item, index) => {
                          const poRowSpan = getGrnPoRowSpan(index);

                          return (
                            <tr key={`workflow-grn-${item?.id ?? index}`}>
                              <td className="border border-slate-300 p-1.5 text-center">
                                {index + 1}
                              </td>

                              <td className="border border-slate-300 p-1.5 text-center font-medium text-blue-600">
                                {item?.grnNo || "N/A"}
                              </td>

                              {/* Same PO will show only once */}
                              {poRowSpan > 0 && (
                                <td
                                  rowSpan={poRowSpan}
                                  className="border border-slate-300 p-1.5 text-center align-middle"
                                >
                                  {item?.poNo || "N/A"}
                                </td>
                              )}

                              <td className="whitespace-nowrap border border-slate-300 p-1.5 text-center">
                                {item?.grnDate
                                  ? dayjs(item.grnDate).format("MMM D, YYYY")
                                  : "N/A"}
                              </td>

                              <td className="border border-slate-300 p-1.5">
                                <div>{item?.companyName || "N/A"}</div>

                                <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                  {item?.sectorName || "N/A"}
                                </div>
                              </td>

                              <td className="border border-slate-300 p-1.5 text-right font-semibold">
                                {nf(item?.amount)}
                              </td>

                              <td className="border border-slate-300 p-1.5 text-right">
                                {nf(item?.receivedQty)}
                              </td>

                              <td className="border border-slate-300 p-1.5 text-right text-green-600">
                                {nf(item?.acceptedQty)}
                              </td>

                              <td className="border border-slate-300 p-1.5 text-right text-red-500">
                                {nf(item?.rejectedQty)}
                              </td>

                              <td className="border border-slate-300 p-1.5 text-right text-amber-500">
                                {nf(item?.pendingQcQty)}
                              </td>

                              <td className="border border-slate-300 p-1.5 text-center">
                                {item?.isInvoiced ? "Invoiced" : "Not Invoiced"}
                              </td>

                              <td className="border border-slate-300 p-1.5 text-center capitalize">
                                {item?.status || "N/A"}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr className="bg-slate-100 font-bold dark:bg-slate-700">
                          <td
                            colSpan={5}
                            className="border border-slate-300 p-1.5 text-right"
                          >
                            Total Amount
                          </td>

                          <td className="border border-slate-300 p-1.5 text-right text-cyan-600">
                            {nf(grnTotalAmount)}
                          </td>

                          <td
                            colSpan={6}
                            className="border border-slate-300 p-1.5"
                          ></td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </details>
              )}

              {workflowData?.poDetails?.length === 0 &&
                workflowData?.qcDetails?.length === 0 &&
                workflowData?.grnDetails?.length === 0 && (
                  <div className="rounded border border-dashed border-slate-300 px-2 py-2 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                    No SCM workflow data found for this Vendor.
                  </div>
                )}
            </div>
          )}

          {!workflowLoading && !workflowLoaded && (
            <div className="mt-2 rounded border border-dashed border-slate-300 px-2 py-2 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
              SCM workflow data could not be loaded.
            </div>
          )}
        </div>
      )}
    </div>
  );
};

/*
|--------------------------------------------------------------------------
| Summary Card
|--------------------------------------------------------------------------
*/
const SummaryCard = ({ label, value, color }) => {
  const colorClasses = {
    slate:
      "border-slate-300 bg-slate-50 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200",

    red: "border-red-300 bg-red-50 text-red-700 dark:border-red-700 dark:bg-red-900/20 dark:text-red-300",

    green:
      "border-green-300 bg-green-50 text-green-700 dark:border-green-700 dark:bg-green-900/20 dark:text-green-300",

    blue: "border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-700 dark:bg-blue-900/20 dark:text-blue-300",

    amber:
      "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-700 dark:bg-amber-900/20 dark:text-amber-300",
  };

  return (
    <div
      className={`rounded-lg border p-3 ${
        colorClasses[color] || colorClasses.slate
      }`}
    >
      <div className="text-xs font-medium">{label}</div>

      <div className="mt-1 text-lg font-bold">{value}</div>
    </div>
  );
};

export default VendorLedgerIndex;