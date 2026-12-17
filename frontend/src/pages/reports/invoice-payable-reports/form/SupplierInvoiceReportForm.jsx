import React, { useCallback, useEffect, useMemo, useState } from "react";
import ScmTabbedPdfReportForm from "@/components/reports/ScmTabbedPdfReportForm";
import SupplierInvoiceReportService from "@/services/SupplierInvoiceReportService";
import CompanyService from "@/services/CompanyService";
import VendorService from "@/services/VendorService";
import ScmVendorService from "@/services/ScmVendorService";
import { toast } from "react-toastify";
import {
  SUPPLIER_INVOICE_CONFIG,
  emptySupplierInvoiceFilters,
} from "@/pages/reports/invoice-payable-reports/config";


const reportService = new SupplierInvoiceReportService();
const OPTION_FIELDS = ["invoiceNo", "poNo", "grnNo", "vendor"];

// ---------------------------------------------------------------------------
// Vendor Ledger Summary: one Sales-ledger call per vendor (x company), run a few at a time.
// ---------------------------------------------------------------------------
async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  const workers = Array.from(
    { length: Math.min(limit, items.length) },
    async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    },
  );
  await Promise.all(workers);
  return out;
}

const unwrapList = (res) =>
  Array.isArray(res)
    ? res
    : Array.isArray(res?.data)
      ? res.data
      : Array.isArray(res?.data?.data)
        ? res.data.data
        : [];

async function loadVendorLedgerSummary(filters) {
  const { companyId, vendorType, vendor, zeroRows, fromDate, toDate } = filters;
  const vendorService = new VendorService();
  const scmVendorService = new ScmVendorService();

  const companyList = unwrapList(await new CompanyService().getAll());
  const companies = companyId
    ? companyList.filter((c) => String(c.id) === String(companyId))
    : companyList;
  const companyName = (id) => {
    const c = companyList.find((x) => String(x.id) === String(id));
    return c?.nameEn || c?.name || `Company #${id}`;
  };

  const vendorsRaw = unwrapList(
    await vendorService.getSelector({ status: "active", limit: 5000 }),
  );
  const needle = String(vendor || "")
    .trim()
    .toLowerCase();
  const vendors = vendorsRaw
    .filter((v) => String(v?.status || "").toLowerCase() === "active")
    .map((v) => ({
      id: Number(v.id),
      code: v.vendor_code || v.vendorCode || "",
      name:
        v.display_name || v.displayName || v.legal_name || v.legalName || "N/A",
      type: String(
        v.vendor_category || v.profileCategory || "local",
      ).toLowerCase(),
      ledgerId: Number(v.sales_ledger_id || v.salesLedgerId || 0),
    }))
    .filter((v) => Number.isInteger(v.id) && v.id > 0)
    .filter((v) => !vendorType || v.type === String(vendorType).toLowerCase())
    .filter(
      (v) =>
        !needle ||
        v.name.toLowerCase().includes(needle) ||
        v.code.toLowerCase().includes(needle),
    );

  // The selector may not carry the ledger id; fetch it from the vendor record when missing.
  await mapLimit(
    vendors.filter((v) => !v.ledgerId),
    6,
    async (v) => {
      try {
        const detail = await vendorService.getOne(v.id);
        v.ledgerId = Number(
          detail?.sales_ledger_id || detail?.salesLedgerId || 0,
        );
      } catch {
        v.ledgerId = 0;
      }
    },
  );

  const jobs = [];
  vendors
    .filter((v) => v.ledgerId > 0)
    .forEach((v) => {
      (companies.length ? companies : [{ id: undefined }]).forEach((c) =>
        jobs.push({ v, companyId: c.id }),
      );
    });

  let failed = 0;
  const results = await mapLimit(jobs, 6, async ({ v, companyId: cid }) => {
    try {
      const r = await scmVendorService.vendorLedgerReport({
        ledgerId: v.ledgerId,
        companyId: cid,
        vendorType: vendorType || undefined,
        fromDate,
        toDate,
      });
      const s = r.summary;
      return {
        id: `${cid ?? "all"}-${v.id}`,
        companyName: cid ? companyName(cid) : "All Companies",
        vendorCode: v.code,
        vendorName: v.name,
        openingBalance: s.openingBalance,
        previousDebit: s.previousDebit,
        previousCredit: s.previousCredit,
        previousBalance: s.previousBalance,
        periodDebit: s.periodDebit,
        periodCredit: s.periodCredit,
        // Payable ledger: debit = payment made, credit = bill raised.
        totalDebit: s.previousDebit + s.periodDebit,
        totalCredit: s.previousCredit + s.periodCredit,
        closingBalance: s.closingBalance,
      };
    } catch {
      failed += 1;
      return null;
    }
  });

  if (failed)
    toast.warn(`${failed} vendor ledger request(s) failed and were left out.`);

  const nonZero = (r) =>
    [
      "openingBalance",
      "previousDebit",
      "previousCredit",
      "previousBalance",
      "periodDebit",
      "periodCredit",
      "closingBalance",
    ].some((k) => Math.abs(Number(r[k]) || 0) > 0.004);

  const sorted = results
    .filter(Boolean)
    .filter((r) => zeroRows === "all" || nonZero(r))
    .sort(
      (a, b) =>
        a.companyName.localeCompare(b.companyName) ||
        a.vendorName.localeCompare(b.vendorName),
    );

  // Group by company: label on the first row, a "Total" row after the last row of each company.
  const SUM_KEYS = [
    "openingBalance",
    "previousDebit",
    "previousCredit",
    "previousBalance",
    "periodDebit",
    "periodCredit",
    "totalDebit",
    "totalCredit",
    "closingBalance",
  ];
  const out = [];
  let i = 0;
  while (i < sorted.length) {
    let j = i;
    while (j < sorted.length && sorted[j].companyName === sorted[i].companyName)
      j += 1;
    const group = sorted.slice(i, j);
    const name = group[0].companyName;
    group.forEach((r, k) =>
      out.push({ ...r, companyLabel: k === 0 ? name : "\u00A0" }),
    ); // nbsp: cellText turns "" into "-"
    const totals = {};
    SUM_KEYS.forEach((key) => {
      totals[key] = group.reduce((t, r) => t + (Number(r[key]) || 0), 0);
    });
    out.push({
      id: `subtotal-${name}`,
      isSubtotal: true,
      companyName: name,
      companyLabel: "\u00A0",
      vendorCode: "\u00A0",
      vendorName: `Total - ${name}`,
      ...totals,
    });
    i = j;
  }
  return out;
}

export default function SupplierInvoiceReportForm({ activeTab }) {
  const [dynamicOptions, setDynamicOptions] = useState({});

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled(
      OPTION_FIELDS.map((k) => reportService.getOptions(k)),
    ).then((results) => {
      if (cancelled) return;
      const next = {};
      results.forEach((r, i) => {
        if (r.status === "fulfilled" && Array.isArray(r.value))
          next[OPTION_FIELDS[i]] = r.value;
      });
      setDynamicOptions(next);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Document-number / vendor fields become searchable dropdowns (text box if loading fails).
  const reportConfig = useMemo(() => {
    const out = {};
    Object.entries(SUPPLIER_INVOICE_CONFIG).forEach(([tab, cfg]) => {
      out[tab] = {
        ...cfg,
        fields: cfg.fields.map((field) => {
          const values = field.dynamicOptions
            ? dynamicOptions[field.dynamicOptions]
            : null;
          if (!values || values.length === 0) return field;
          return {
            ...field,
            type: "select",
            searchable: true,
            options: [
              { label: "All", value: "" },
              ...values.map((v) => ({ label: v, value: v })),
            ],
          };
        }),
      };
    });
    return out;
  }, [dynamicOptions]);

  const getReport = useCallback(async (tab, filters) => {
    const { fromDate, toDate, ...rest } = filters;
    if (tab === "inv_vendor_ledger") {
      const ledgerRows = await loadVendorLedgerSummary(filters);
      let n = 0;
      return {
        rows: ledgerRows.map((row) => ({
          ...row,
          slNo: row.isSubtotal ? "\u00A0" : ++n,
        })),
        summary: {},
        filters,
      };
    }
    const result = await reportService.getReport(tab, {
      ...rest,
      dateFrom: fromDate,
      dateTo: toDate,
      per_page: 5000,
    });
    // slNo stored on the row so it stays continuous across print pages.
    const rows = Array.isArray(result?.rows)
      ? result.rows.map((row, index) => ({ ...row, slNo: index + 1 }))
      : [];
    return { ...result, rows };
  }, []);

  const selectorTypes = useMemo(() => ["companies", "sectors"], []);

  return (
    <ScmTabbedPdfReportForm
      activeTab={activeTab}
      reportConfig={reportConfig}
      emptyFiltersForTab={emptySupplierInvoiceFilters}
      reportService={reportService}
      getReport={getReport}
      selectorTypes={selectorTypes}
    />
  );
}
