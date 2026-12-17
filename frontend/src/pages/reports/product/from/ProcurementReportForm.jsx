import React, { useState, useEffect } from "react";
import { InputField, SelectField } from "@/components/ui/FromField";
import ReportCard from "@/pages/reports/ReportCard";
import { useGlobalData } from "@/context/GlobalDataContext";
import { todayDate } from "@/utils/dateOnly";
// import MainPrint from "@/pages/reports/print/MainPrint";

const reportConfig = {
  pr_po_cycle: {
    title: "PR to PO Cycle & Progress",
    fields: [
      "Company",
      "Department",
      "Requester",
      "PO Number",
      "PR Number",
      "Status",
      "From Date",
      "To Date",
    ],
    apiType: "purchase_requisitions", // maps to context endpoint keys
    columns: [
      "PR Number",
      "PO Number",
      "Department",
      "Requester",
      "Requisition Date",
      "PO Amount",
      "Status",
    ],
  },
  quotation_comparison: {
    title: "Quotation Comparison Report",
    fields: [
      "Company",
      "Vendor",
      "Quotation No",
      "PR Number",
      "Comparison Status",
      "From Date",
      "To Date",
    ],
    apiType: "quotations",
    columns: [
      "Quotation No",
      "PR Number",
      "Vendor Name",
      "Total Items",
      "Quoted Value",
      "Evaluation Status",
    ],
  },
  outstanding_po: {
    title: "Outstanding & Overdue PO",
    fields: [
      "Company",
      "Vendor",
      "PO Number",
      "PO Status",
      "Due Status",
      "From Date",
      "To Date",
    ],
    apiType: "purchase_orders",
    columns: [
      "PO Number",
      "Vendor Name",
      "Order Date",
      "Delivery Due Date",
      "Ordered Value",
      "Overdue Days",
      "Status",
    ],
  },
  pr_aging: {
    title: "PR Aging Report",
    fields: [
      "Company",
      "Department",
      "Requester",
      "PR Number",
      "Age Bucket",
      "Status",
      "From Date",
      "To Date",
    ],
    apiType: "purchase_requisitions",
    columns: [
      "PR Number",
      "Department",
      "Date Created",
      "Pending Hours/Days",
      "Current Handler",
      "Age Bucket",
      "Status",
    ],
  },
};

export default function ProcurementReportForm({ activeTab }) {
  const { fetchData, companiesData, departmentsData, vendorData, loading } =
    useGlobalData();

  const config = reportConfig[activeTab] || {
    title: "Procurement Report",
    fields: [],
    columns: ["Data Column"],
    apiType: "purchase_requisitions",
  };

  // Component local visibility states
  const [formState, setFormState] = useState({});
  const [showReport, setShowReport] = useState(false);
  const [reportData, setReportData] = useState([]);
  const [landscape, setLandscape] = useState(false);

  // Sync state loops when changing context pages or tabs
  useEffect(() => {
    fetchData("companies");
    fetchData("department");
    fetchData("vendor");

    setShowReport(false);
    setReportData([]);
    setFormState({});
  }, [activeTab, fetchData]);

  const getOptionsForField = (fieldName) => {
    const norm = fieldName.toLowerCase();
    if (norm.includes("company")) return companiesData || [];
    if (norm.includes("department")) return departmentsData || [];
    if (norm.includes("vendor")) return vendorData || [];
    return [];
  };

  const handleFieldChange = (fieldKey, value) => {
    setFormState((prev) => ({ ...prev, [fieldKey]: value }));
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const response = await fetchData(config.apiType);
    setReportData(Array.isArray(response) ? response : []);
    setShowReport(true);
  };

  const handleReset = () => {
    setFormState({});
    setReportData([]);
    setShowReport(false);
  };

  // Compile specific string meta contexts for printable sheets
  const selectedCompObj = companiesData?.find(
    (c) => c.value === formState.company,
  );
  const selectedDeptObj = departmentsData?.find(
    (d) => d.value === formState.department,
  );

  const metaPrintInfo = {
    company: selectedCompObj
      ? selectedCompObj.label
      : "Supply Chain",
    sector: selectedDeptObj
      ? `Department: ${selectedDeptObj.label}`
      : "All Operations Departments",
    date: formState.from_date || todayDate(),
    title: config.title,
    columns: config.columns,
    activeTab: activeTab,
  };

  return (
    <div className="space-y-6">
      <ReportCard data={reportData} title={config.title} activeTab={activeTab}>
        <form onSubmit={handleSearch} className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            {config.fields.map((field) => {
              const fieldKey = field.toLowerCase().replace(/\s+/g, "_");
              if (field.toLowerCase().includes("date")) {
                return (
                  <div key={field} className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-gray-400">
                      {field}
                    </label>
                    <InputField
                      type="date"
                      value={formState[fieldKey] || ""}
                      onChange={(e) =>
                        handleFieldChange(fieldKey, e.target.value)
                      }
                      className="focus:ring-orange-200"
                    />
                  </div>
                );
              }
              return (
                <div key={field} className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-gray-400">
                    {field}
                  </label>
                  <SelectField
                    placeholder={`Select ${field}`}
                    options={getOptionsForField(field)}
                    value={formState[fieldKey] || ""}
                    onChange={(e) =>
                      handleFieldChange(
                        fieldKey,
                        e?.target ? e.target.value : e,
                      )
                    }
                    className="focus:ring-orange-200"
                  />
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              className="rounded-md bg-orange-600 px-5 py-2 text-sm font-medium text-white transition hover:bg-orange-700"
            >
              Search
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="rounded-md bg-slate-700 px-5 py-2 text-sm font-medium text-gray-200 transition hover:bg-slate-600"
            >
              Reset
            </button>
          </div>
        </form>
      </ReportCard>

      {/* --- Screen Table Display Grid --- */}
      {showReport && (
        <div className="rounded-lg border border-slate-800 bg-slate-900 p-4 shadow-xl">
          {/* <div className="flex justify-between items-center mb-4 border-b border-slate-800 pb-3">
            <h3 className="text-md font-medium text-white">Report Grid View</h3>
            
            <MainPrint 
              data={reportData} 
              selectedSector={metaPrintInfo} 
              poweredBy="চালান"
              landscape={landscape}
              setLandscape={setLandscape}
            />
          </div> */}

          {loading ? (
            <div className="py-10 text-center text-gray-400">
              Loading Procurement Matrices...
            </div>
          ) : (
            <div className="overflow-x-auto rounded-md border border-slate-800">
              <table className="w-full text-left text-sm text-gray-300">
                <thead className="bg-slate-800 text-xs font-semibold uppercase text-gray-400">
                  <tr>
                    {config.columns.map((col, idx) => (
                      <th key={idx} className="px-4 py-3">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 bg-slate-900/50 font-mono text-xs">
                  {reportData.length === 0 ? (
                    <tr>
                      <td
                        colSpan={config.columns.length}
                        className="py-12 text-center font-medium text-slate-500"
                      >
                        ⚠️ No data found matching selection metrics.
                      </td>
                    </tr>
                  ) : (
                    reportData.map((row, idx) => (
                      <tr
                        key={row.id || idx}
                        className="transition hover:bg-slate-800/30"
                      >
                        {/* Dynamic cell render depending on the active procurement tab type */}
                        {activeTab === "pr_po_cycle" && (
                          <>
                            <td className="px-4 py-3 font-sans font-medium text-indigo-400">
                              {row.prNo || "PR-2026-00" + (idx + 1)}
                            </td>
                            <td className="px-4 py-3">
                              {row.poNo || "PO-2026-00" + (idx + 1)}
                            </td>
                            <td className="px-4 py-3 font-sans text-gray-400">
                              {row.departmentName || "Operations"}
                            </td>
                            <td className="px-4 py-3 font-sans">
                              {row.requesterName || "SCM Planner"}
                            </td>
                            <td className="px-4 py-3">
                              {row.requisitionDate || "2026-06-15"}
                            </td>
                            <td className="px-4 py-3 text-emerald-400">
                              {row.poAmount || "0.00"}
                            </td>
                            <td className="px-4 py-3 font-sans">
                              <span className="rounded bg-slate-800 px-2 py-0.5 text-amber-400">
                                In-Progress
                              </span>
                            </td>
                          </>
                        )}
                        {activeTab === "quotation_comparison" && (
                          <>
                            <td className="px-4 py-3 font-sans font-medium text-indigo-400">
                              {row.quotationNo || "QTN-902" + idx}
                            </td>
                            <td className="px-4 py-3">
                              {row.prNo || "PR-2026-104"}
                            </td>
                            <td className="px-4 py-3 font-sans text-white">
                              {row.vendorName || "Global Logistics Corp"}
                            </td>
                            <td className="px-4 py-3 text-center">
                              {row.totalItems || "12"}
                            </td>
                            <td className="px-4 py-3 text-emerald-400">
                              {row.quotedValue || "45,000.00"}
                            </td>
                            <td className="px-4 py-3 font-sans">
                              <span className="rounded bg-slate-800 px-2 py-0.5 text-emerald-400">
                                Evaluated
                              </span>
                            </td>
                          </>
                        )}
                        {activeTab === "outstanding_po" && (
                          <>
                            <td className="px-4 py-3 font-sans font-medium text-indigo-400">
                              {row.poNo || "PO-4091" + idx}
                            </td>
                            <td className="px-4 py-3 font-sans text-white">
                              {row.vendorName || "Premium Feed Mills"}
                            </td>
                            <td className="px-4 py-3">
                              {row.orderDate || "2026-05-10"}
                            </td>
                            <td className="px-4 py-3 text-rose-400">
                              {row.deliveryDueDate || "2026-06-01"}
                            </td>
                            <td className="px-4 py-3 text-amber-500">
                              {row.orderedValue || "120,000.00"}
                            </td>
                            <td className="px-4 py-3 text-center font-bold text-rose-500">
                              {row.overdueDays || "19 Days"}
                            </td>
                            <td className="px-4 py-3 font-sans">
                              <span className="rounded bg-rose-950 px-2 py-0.5 text-rose-400">
                                Overdue
                              </span>
                            </td>
                          </>
                        )}
                        {activeTab === "pr_aging" && (
                          <>
                            <td className="px-4 py-3 font-sans font-medium text-indigo-400">
                              {row.prNo || "PR-708" + idx}
                            </td>
                            <td className="px-4 py-3 font-sans text-gray-400">
                              {row.departmentName || "Hatchery Wing"}
                            </td>
                            <td className="px-4 py-3">
                              {row.createdAt || "2026-06-02"}
                            </td>
                            <td className="px-4 py-3 text-amber-400">
                              {row.pendingDuration || "5 Days"}
                            </td>
                            <td className="px-4 py-3 font-sans">
                              {row.currentHandler || "Procurement HOD"}
                            </td>
                            <td className="px-4 py-3 text-center">
                              <span className="rounded bg-amber-950 px-1.5 py-0.5 text-amber-400">
                                3-7 Days
                              </span>
                            </td>
                            <td className="px-4 py-3 font-sans">
                              <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">
                                Pending Review
                              </span>
                            </td>
                          </>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
