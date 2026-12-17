import React, { useState, useEffect, useMemo } from "react";
import { useSelector } from "react-redux";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import {
  InputField,
  SelectField,
  SearchableSelect,
} from "@/components/ui/FromField";
import TransferReceiveMainPrint from "@/pages/reports/transfer-receive/print/MainPrint";
import TransferReceiveReportCharts from "@/pages/reports/transfer-receive/print/TransferReceiveReportCharts";
import TransferReceiveReportService from "@/services/TransferReceiveReportService";
import SalesService from "@/services/SalesService";
import {
  reportConfig,
  FIELD_KEY,
  TEXT_FIELDS,
  MULTI_FIELDS,
  GROUP_BY_OPTIONS,
  INITIAL_FILTERS,
  DOCUMENT_TYPES,
  getColumns,
} from "@/pages/reports/transfer-receive/transferReportConfig";
import { useGlobalData } from "@/context/GlobalDataContext";

const api = new TransferReceiveReportService();
const authorizationService = new AuthorizationService();
const salesService = new SalesService();

const toOptions = (list = []) =>
  list.map((i) => ({ value: String(i.id), label: i.name || `#${i.id}` }));

const LABEL_CLASS = "text-xs font-semibold text-slate-700 dark:text-slate-300";

export default function TransferReceiveReportForm({ activeTab }) {
  const config = reportConfig[activeTab] || {
    title: "Transfer & Receive Report",
    fields: [],
    columns: [],
  };

  const { user } = useSelector((state) => state.auth);
  // Price / amount columns, totals and charts are only for scm_report.price holders.
  const canReadPrice = authorizationService.canRender(
    [permissions.scmReport.price],
    user?.permissions || [],
  );
  const columns = useMemo(
    () => getColumns(activeTab, canReadPrice),
    [activeTab, canReadPrice],
  );

  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [options, setOptions] = useState({
    companies: [],
    sectors: [],
    products: [],
    users: [],
    transferStatuses: [],
    receiveStatuses: [],
  });
  const [reportData, setReportData] = useState([]);
  const [labourPeople, setLabourPeople] = useState([]);
  const [showReport, setShowReport] = useState(false);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [landscape, setLandscape] = useState(true); // transfer tables are wide (11-16 columns)
  const [visibleColumns, setVisibleColumns] = useState({});
  const [viewMode, setViewMode] = useState("table"); // "table" | "chart"

  // ================== LOAD DROPDOWN OPTIONS ==================
  useEffect(() => {
    let active = true;
    api
      .options()
      .then((data) => {
        if (active) setOptions((prev) => ({ ...prev, ...data }));
      })
      .catch((e) => {
        if (active) setError(e.message || "Filter options could not be loaded");
      });
    return () => {
      active = false;
    };
  }, []);

  // Same master list as StockTransferForm and StockReceiveForm.
  useEffect(() => {
    let active = true;
    salesService
      .getLabourInfoList()
      .then((rows) => {
        const list = Array.isArray(rows)
          ? rows
          : (rows?.data?.data ?? rows?.data ?? []);
        if (active) setLabourPeople(Array.isArray(list) ? list : []);
      })
      .catch((err) => console.error("Cannot load labour names", err));
    return () => {
      active = false;
    };
  }, []);

  const labourNameById = useMemo(
    () =>
      new Map(
        labourPeople.map((person) => [
          String(person.id ?? person.value),
          person.labourName ||
            person.label ||
            person.name ||
            `Labour #${person.id ?? person.value}`,
        ]),
      ),
    [labourPeople],
  );

  // ================== RESET ON TAB CHANGE ==================
  useEffect(() => {
    setShowReport(false);
    setReportData([]);
    setFilters(INITIAL_FILTERS);
    setViewMode("table");
    setError("");
    setVisibleColumns(Object.fromEntries(columns.map((col) => [col, true])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  const set = (key, value) => setFilters((prev) => ({ ...prev, [key]: value }));

  const toggleColumn = (col) => {
    setVisibleColumns((prev) => ({
      ...prev,
      [col]: prev[col] === false ? true : false,
    }));
  };

  // inside the component
  const { fetchData, companiesData, sectorData } = useGlobalData();

  useEffect(() => {
    fetchData("companies");
    fetchData("sectors");
  }, [fetchData]);

  const uniqueOptions = (list = []) => {
    const seen = new Set();
    return list
      .map((i) => ({
        value: String(i.value ?? i.id),
        label: i.label ?? i.name ?? i.nameEn ?? `#${i.value ?? i.id}`,
        companyId: i.companyId,
      }))
      .filter((o) => !seen.has(o.value) && seen.add(o.value));
  };

  const companyOptions = useMemo(
    () => uniqueOptions(companiesData),
    [companiesData],
  );

  const sectorOptions = useMemo(() => {
    const seen = new Set();
    return (sectorData || [])
      .filter(
        (s) =>
          !filters.company_id ||
          String(s.companyId) === String(filters.company_id),
      )
      .map((s) => ({
        value: String(s.value ?? s.id),
        label: s.label ?? s.name,
      }))
      .filter((o) => !seen.has(o.value) && seen.add(o.value));
  }, [sectorData, filters.company_id]);

  const userOptions = useMemo(() => toOptions(options.users), [options.users]);

  const getOptionsForField = (field) => {
    switch (field) {
      case "Company":
        return companyOptions;
      case "From Sector":
      case "To Sector":
        return sectorOptions;
      case "Product":
        return toOptions(options.products);
      case "Status":
        return (
          activeTab === "receives"
            ? options.receiveStatuses
            : activeTab === "receive_labour"
              ? options.receiveStatuses
              : options.transferStatuses
        ).map((x) => ({ value: x, label: x }));
      case "Document Type":
        return DOCUMENT_TYPES;
      case "Labour":
        return (options.labours || [])
          .filter((item) => {
            const type =
              activeTab === "receive_labour" ? "receive" : "transfer";
            return String(item.value).startsWith(`${type}:`);
          })
          .map((item) => {
            const labourId = String(item.value).split(":")[1];
            return {
              ...item,
              label: labourNameById.get(labourId) || item.label,
            };
          });
      case "Group By":
        return GROUP_BY_OPTIONS;
      case "Requested By":
      case "Approved By":
      case "Dispatched By":
      case "Received By":
        return userOptions;
      default:
        return [];
    }
  };

  const handleFieldChange = (key, value) => {
    if (key === "document_type") {
      setFilters((prev) => ({
        ...prev,
        document_type: value,
        labour_ref: "",
        status: "",
      }));
      return;
    }
    if (key === "company_id") {
      // sectors depend on the company
      setFilters((prev) => ({
        ...prev,
        company_id: value,
        from_sector_ids: [],
        to_sector_ids: [],
      }));
      return;
    }
    set(key, value);
  };

  // ================== SEARCH / RESET ==================
  const handleSearch = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setSearching(true);
    setError("");
    try {
      const data = await api[activeTab]({ ...filters });
      const rows = Array.isArray(data) ? data : [];
      setReportData(
        ["transfer_labour", "receive_labour"].includes(activeTab)
          ? rows.map((row) => {
              const id =
                activeTab === "transfer_labour" ? row.loadBy : row.labourId;
              return {
                ...row,
                labourName:
                  id != null && id !== ""
                    ? labourNameById.get(String(id)) ||
                      row.labourName ||
                      `Labour #${id}`
                    : "-",
              };
            })
          : rows,
      );
      setShowReport(true);
    } catch (ex) {
      setError(
        ex.response?.data?.message || ex.message || "Report could not load",
      );
    } finally {
      setSearching(false);
    }
  };

  const handleReset = () => {
    setFilters(INITIAL_FILTERS);
    setReportData([]);
    setShowReport(false);
    setViewMode("table");
    setError("");
  };

  const labourTotals = useMemo(() => {
    const seen = new Set();
    let transfer = 0;
    let receive = 0;
    for (const row of reportData) {
      const kind = row.documentType;
      if (!["transfer", "receive"].includes(kind)) continue;
      const key = `${kind}:${row.documentId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (kind === "transfer") transfer += Number(row.labourBill) || 0;
      else receive += Number(row.labourBill) || 0;
    }
    return { transfer, receive, grand: transfer + receive };
  }, [reportData]);
  const formatBill = (n) =>
    (Number(n) || 0).toLocaleString("en-BD", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  // ================== PRINT HEADER INFO ==================
  const selectedCompany = companyOptions.find(
    (c) => String(c.value) === String(filters.company_id),
  );

  const filtersSummary = useMemo(
    () =>
      config.fields
        .map((field) => {
          const key = FIELD_KEY[field];
          const raw = filters[key];

          if (MULTI_FIELDS.includes(field)) {
            if (!raw?.length) return null;
            const names = raw.map(
              (id) =>
                sectorOptions.find((s) => String(s.value) === String(id))
                  ?.label || id,
            );
            return { label: field, value: names.join(", ") };
          }
          if (field === "Differences Only") {
            return raw
              ? { label: "Show", value: "Differences / Pending only" }
              : null;
          }
          if (!raw) return null;
          if (
            field.toLowerCase().includes("date") ||
            TEXT_FIELDS.includes(field)
          ) {
            return { label: field, value: raw };
          }
          const match = getOptionsForField(field).find(
            (o) => String(o.value) === String(raw),
          );
          return { label: field, value: match?.label || raw };
        })
        .filter(Boolean),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filters, config.fields, sectorOptions, options, activeTab],
  );

  const today = new Date().toISOString().slice(0, 10);
  const barcodeValue = `TRF-${activeTab.toUpperCase()}-${(
    filters.from_date || today
  ).replace(/-/g, "")}`;

  const companyName =
    selectedCompany?.label || "Supply Chain";

  const metaPrintInfo = {
    company: companyName,
    sector: "Stock Transfer & Receive Audit",
    date: today,
    title: config.title,
    columns,
    canReadPrice,
    activeTab,
    filtersSummary,
    barcodeValue,
  };

  // ================== RENDER ==================
  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900/60">
        <h4 className="mb-4 text-sm font-semibold text-slate-900 dark:text-white">
          {config.title}
        </h4>

        <form onSubmit={handleSearch} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {config.fields.map((field) => {
              const key = FIELD_KEY[field];

              // ---- multi-select sectors ----
              if (MULTI_FIELDS.includes(field)) {
                const selected = filters[key] || [];
                return (
                  <div key={field} className="flex flex-col gap-1">
                    <label className={LABEL_CLASS}>
                      {field} (Multi Select)
                    </label>
                    <SearchableSelect
                      name={key}
                      options={sectorOptions}
                      value={selected}
                      isMultiple={true}
                      isSearchable={true}
                      isClearable={true}
                      closeMenuOnSelect={false}
                      placeholder={`Search & Select ${field}s`}
                      onChange={(event) => set(key, event.target.value || [])}
                    />
                    {selected.length > 0 && (
                      <span className="text-[11px] text-emerald-700 dark:text-emerald-400">
                        {selected.length} sector(s) selected
                      </span>
                    )}
                  </div>
                );
              }

              // ---- dates ----
              if (field.toLowerCase().includes("date")) {
                return (
                  <div key={field} className="flex flex-col gap-1">
                    <label className={LABEL_CLASS}>{field}</label>
                    <InputField
                      type="date"
                      value={filters[key] || ""}
                      onChange={(e) => set(key, e.target.value)}
                      className="focus:ring-orange-200"
                    />
                  </div>
                );
              }

              // ---- free-text ----
              if (TEXT_FIELDS.includes(field)) {
                return (
                  <div key={field} className="flex flex-col gap-1">
                    <label className={LABEL_CLASS}>{field}</label>
                    <InputField
                      type="text"
                      placeholder={field}
                      value={filters[key] || ""}
                      onChange={(e) => set(key, e.target.value)}
                      className="focus:ring-orange-200"
                    />
                  </div>
                );
              }

              // ---- reconciliation toggle ----
              if (field === "Differences Only") {
                return (
                  <div key={field} className="flex items-end pb-2">
                    <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-orange-600"
                        checked={!!filters[key]}
                        onChange={(e) => set(key, e.target.checked)}
                      />
                      Differences / Pending only
                    </label>
                  </div>
                );
              }

              // ---- single selects ----
              return (
                <div key={field} className="flex flex-col gap-1">
                  <label className={LABEL_CLASS}>{field}</label>
                  <SelectField
                    placeholder={`Select ${field}`}
                    options={getOptionsForField(field)}
                    value={filters[key] || ""}
                    onChange={(e) =>
                      handleFieldChange(key, e?.target ? e.target.value : e)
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
              disabled={searching}
              className="rounded-md bg-orange-600 px-5 py-2 text-sm font-medium text-white transition hover:bg-orange-700 disabled:opacity-60"
            >
              {searching ? "Searching..." : "Search"}
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="rounded-md bg-slate-200 px-5 py-2 text-sm font-medium text-slate-800 transition hover:bg-slate-300 dark:bg-slate-700 dark:text-gray-200 dark:hover:bg-slate-600"
            >
              Reset
            </button>
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}
        </form>
      </div>

      {showReport && (
        <div className="space-y-4">
          {(activeTab === "transfer_labour" ||
            activeTab === "receive_labour") && (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {[
                ["Documents", reportData.length],
                ...(canReadPrice
                  ? [
                      [
                        activeTab === "transfer_labour"
                          ? "Transfer Labour Bill Total"
                          : "Receive Labour Bill Total",
                        activeTab === "transfer_labour"
                          ? labourTotals.transfer
                          : labourTotals.receive,
                      ],
                    ]
                  : []),
              ].map(([label, amount]) => (
                <div
                  key={label}
                  className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900"
                >
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {label}
                  </p>
                  <p className="mt-1 text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {label === "Documents"
                      ? String(amount)
                      : `৳ ${formatBill(amount)}`}
                  </p>
                </div>
              ))}
            </div>
          )}
          {/* Table Report / Chart Report switch — both read `reportData` */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`rounded-md px-4 py-1.5 text-sm font-medium transition ${
                viewMode === "table"
                  ? "bg-orange-600 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              }`}
            >
              Table Report
            </button>
            <button
              type="button"
              onClick={() => setViewMode("chart")}
              className={`rounded-md px-4 py-1.5 text-sm font-medium transition ${
                viewMode === "chart"
                  ? "bg-orange-600 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              }`}
            >
              Chart Report
            </button>
            <span className="ml-auto text-xs text-slate-500 dark:text-slate-400">
              {reportData.length} rows (max {"3,000"})
            </span>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-lg dark:border-slate-800 dark:bg-slate-900">
            {searching ? (
              <div className="py-10 text-center text-slate-500 dark:text-gray-400">
                Loading...
              </div>
            ) : viewMode === "table" ? (
              <TransferReceiveMainPrint
                data={reportData}
                selectedSector={metaPrintInfo}
                poweredBy="transfer-report"
                landscape={landscape}
                setLandscape={setLandscape}
                visibleColumns={visibleColumns}
                onToggleColumn={toggleColumn}
              />
            ) : (
              <TransferReceiveReportCharts
                rows={reportData}
                tab={activeTab}
                companyName={companyName}
                canReadPrice={canReadPrice}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
