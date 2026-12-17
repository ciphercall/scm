import React, { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import ScmVendorService from "@/services/ScmVendorService";
import VendorService from "@/services/VendorService";

const fmt = (v) =>
  Number(v || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString() : "-");

// Column config per tab. `key` is read from each row (after normalisation).
const TABS = {
  po: {
    label: "Purchase Orders",
    columns: [
      { key: "poNo", label: "PO No" },
      { key: "date", label: "Date", type: "date" },
      { key: "companyName", label: "Company" },
      { key: "sectorName", label: "Sector" },
      { key: "status", label: "Status" },
      { key: "grandTotal", label: "Grand Total", type: "money" },
    ],
  },
  quotation: {
    label: "Quotations",
    columns: [
      { key: "quotationNo", label: "Quotation No" },
      { key: "date", label: "Date", type: "date" },
      { key: "prNo", label: "PR No" },
      { key: "status", label: "Status" },
      { key: "total", label: "Total", type: "money" },
    ],
  },
  qc: {
    label: "QC Inspections",
    columns: [
      { key: "qcNo", label: "QC No" },
      { key: "date", label: "Date", type: "date" },
      { key: "poNo", label: "PO No" },
      { key: "productName", label: "Product" },
      { key: "status", label: "Status" },
    ],
  },
  grn: {
    label: "GRN",
    columns: [
      { key: "grnNo", label: "GRN No" },
      { key: "date", label: "Date", type: "date" },
      { key: "poNo", label: "PO No" },
      { key: "receivedQty", label: "Received", type: "num" },
      { key: "acceptedQty", label: "Accepted", type: "num" },
      { key: "rejectedQty", label: "Rejected", type: "num" },
      { key: "amount", label: "Amount", type: "money" },
      { key: "isInvoiced", label: "Invoiced", type: "bool" },
    ],
  },
  invoice: {
    label: "Invoices",
    columns: [
      { key: "invoiceNo", label: "Invoice No" },
      { key: "date", label: "Date", type: "date" },
      { key: "grnNo", label: "GRN No" },
      { key: "status", label: "Status" },
      { key: "total", label: "Total", type: "money" },
    ],
  },
};

const renderCell = (col, row) => {
  const v = row[col.key];
  if (col.type === "money") return fmt(v);
  if (col.type === "num") return Number(v || 0).toLocaleString();
  if (col.type === "date") return fmtDate(v);
  if (col.type === "bool") return v ? "Yes" : "No";
  return v ?? "-";
};

const BalanceCard = ({ label, value, currency, tone }) => (
  <div className="rounded-xl border border-slate-100 p-4 dark:border-slate-700">
    <p className="text-xs font-medium uppercase text-slate-500 dark:text-slate-300">
      {label}
    </p>
    <p
      className={`mt-1 text-xl font-bold ${tone || "text-slate-800 dark:text-slate-100"}`}
    >
      {fmt(value)} {currency || ""}
    </p>
  </div>
);

const num = (v) => Number(v || 0);

// GRN header rows ("GRN-123") come back with items: [] while their child rows
// ("GRN-123-C1", ...) carry the items. Roll the children up into the header so
// amounts/quantities aren't shown as 0.
const normalizeGrns = (grns = []) =>
  grns
    .map((g) => {
      const children = grns.filter((c) => c.grnNo?.startsWith(`${g.grnNo}-C`));
      const own = (g.items || []).reduce((s, i) => s + num(i.totalAmount), 0);
      const fromChildren = children.reduce((s, c) => s + num(c.amount), 0);
      const ownQty = (g.items || []).reduce(
        (s, i) => s + num(i.receivedQty),
        0,
      );
      return {
        ...g,
        date: g.grnDate || g.created_at,
        amount: own || fromChildren,
        receivedQty: num(g.receivedQty) || ownQty,
        acceptedQty:
          num(g.acceptedQty) ||
          (g.items || []).reduce((s, i) => s + num(i.acceptedQty), 0),
        rejectedQty:
          num(g.rejectedQty) ||
          (g.items || []).reduce((s, i) => s + num(i.rejectedQty), 0),
      };
    })
    // child rows ("-C1", "-C2") are already rolled into their parent above
    .filter(
      (g) =>
        !(
          /-C\d+$/.test(g.grnNo || "") &&
          grns.some((p) => p.grnNo === g.grnNo.replace(/-C\d+$/, ""))
        ),
    );

// poDetails can be empty even when GRNs exist, so fall back to the POs
// embedded in the GRNs (unique by id).
const normalizePos = (pos = [], grns = []) => {
  const map = new Map();
  pos.forEach((p) =>
    map.set(p.id, {
      ...p,
      date: p.poDate || p.created_at,
      companyName: p.companyName || p.company?.nameEn || p.company?.name || "-",
      sectorName: p.sectorName || p.sector?.name || "-",
      grandTotal: num(p.grandTotal),
    }),
  );
  grns.forEach((g) => {
    const p = g.purchase_order;
    if (p && !map.has(p.id)) {
      map.set(p.id, {
        ...p,
        date: p.poDate,
        companyName: g.companyName,
        sectorName: g.sectorName,
        grandTotal: num(p.grandTotal),
      });
    }
  });
  return [...map.values()];
};

const normalizeQuotations = (list = []) =>
  list.map((q) => ({
    ...q,
    date: q.quotationDate || q.created_at,
    prNo: q.purchaseRequisition?.prNo ?? q.prNo ?? "-",
    total: num(q.grandTotal),
  }));

const normalizeQcs = (list = []) =>
  list.map((q) => ({
    ...q,
    date: q.inspectionDate || q.qcDate || q.created_at,
  }));

/**
 * Props:
 *  - vendor: the object from VendorService.getOne (needs id, companyId/company, sales_ledger_id,
 *            openingBalance, default_currency)
 */
export default function VendorActivityPanel({ vendor }) {
  const [tab, setTab] = useState("po");
  const [loading, setLoading] = useState(true);
  const [balance, setBalance] = useState(null);
  const [rows, setRows] = useState({
    po: [],
    quotation: [],
    qc: [],
    grn: [],
    invoice: [],
  });
  const [loadErrors, setLoadErrors] = useState([]);

  // search parameters
  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [status, setStatus] = useState("");
  const EMPTY = { search: "", status: "", fromDate: "", toDate: "" };
  const [draft, setDraft] = useState(EMPTY); // typed values, applied on Search
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const companyId = vendor?.company?.id ?? vendor?.companyId ?? null;

  // Balance comes from the Sales ledger report (same source as the Vendor
  // Ledger report page). The SCM closing-balance route does not exist (404).
  const loadBalance = async (scm) => {
    if (!vendor.sales_ledger_id) return null;
    // Sales rejects ledger lookups when companyId is sent ("Vendor payable
    // ledger not found"), so match the working URL: ledgerId + vendorType only.
    const r = await scm.vendorLedgerReport({
      ledgerId: vendor.sales_ledger_id,
      vendorType: vendor.category,
      fromDate: "2000-01-01",
      toDate: new Date().toISOString().slice(0, 10),
    });
    return {
      opening: r.summary.openingBalance,
      debit: r.summary.periodDebit,
      credit: r.summary.periodCredit,
      current: r.summary.closingBalance,
    };
  };

  const load = async () => {
    setLoading(true);
    const scm = new ScmVendorService();
    const vsvc = new VendorService();

    // Each source loads independently so one failure doesn't blank the rest.
    const [wf, bal, quo, inv, pol] = await Promise.allSettled([
      scm.vendorWorkflow(vendor.id), // no companyId: vendors trade across companies
      loadBalance(scm),
      vsvc.getQuotations(vendor.id, { limit: 100 }),
      vsvc.getInvoices(vendor.id, { limit: 100 }),
      vsvc.getPurchaseOrders(vendor.id, { limit: 100 }),
    ]);

    const next = { po: [], quotation: [], qc: [], grn: [], invoice: [] };
    const errors = [];

    if (wf.status === "fulfilled") {
      const grn = normalizeGrns(wf.value.grnDetails);
      next.grn = grn;
      next.qc = normalizeQcs(wf.value.qcDetails);
    } else errors.push("PO / QC / GRN");

    // The workflow endpoint only lists documents that have not hit the ledger yet,
    // so POs come from the normal PO list too (merged, de-duplicated by id).
    const listPos =
      pol.status === "fulfilled"
        ? pol.value.filter(
            (r) =>
              String(r.vendorId ?? r.vendor?.id ?? vendor.id) ===
              String(vendor.id),
          )
        : [];
    if (pol.status === "rejected") errors.push("Purchase orders");
    next.po = normalizePos(
      [...listPos, ...(wf.status === "fulfilled" ? wf.value.poDetails : [])],
      next.grn,
    );

    if (quo.status === "fulfilled")
      next.quotation = normalizeQuotations(quo.value);
    else errors.push("Quotations");
    if (inv.status === "fulfilled") {
      next.invoice = (inv.value || []).map((i) => ({
        ...i,
        date: i.invoiceDate || i.created_at,
        total: num(i.grandTotal ?? i.totalAmount),
      }));
    } else errors.push("Invoices");

    if (bal.status === "fulfilled" && bal.value) setBalance(bal.value);
    else if (bal.status === "rejected") errors.push("Balance");
    setLoadErrors(errors);

    // latest first
    Object.keys(next).forEach((k) =>
      next[k].sort(
        (a, b) =>
          new Date(b.date || b.createdAt || 0) -
          new Date(a.date || a.createdAt || 0),
      ),
    );
    setRows(next);
    setLoading(false);
  };

  useEffect(() => {
    if (vendor?.id) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vendor?.id]);

  // reset status filter when switching tabs
  useEffect(() => {
    setStatus("");
    setDraft((d) => ({ ...d, status: "" }));
  }, [tab]);

  // go back to page 1 whenever the tab or any search parameter changes
  useEffect(
    () => setPage(1),
    [tab, search, status, fromDate, toDate, pageSize],
  );

  const statusOptions = useMemo(
    () => [...new Set(rows[tab].map((r) => r.status).filter(Boolean))],
    [rows, tab],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows[tab].filter((r) => {
      if (status && r.status !== status) return false;
      const d = r.date ? new Date(r.date) : null;
      if (fromDate && (!d || d < new Date(fromDate))) return false;
      if (toDate && (!d || d > new Date(`${toDate}T23:59:59`))) return false;
      if (!q) return true;
      return TABS[tab].columns.some((c) =>
        String(r[c.key] ?? "")
          .toLowerCase()
          .includes(q),
      );
    });
  }, [rows, tab, search, status, fromDate, toDate]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const startIdx = (currentPage - 1) * pageSize;
  const shown = filtered.slice(startIdx, startIdx + pageSize);

  // page buttons: first, last, and a window around the current page
  const pageNumbers = [];
  for (let n = 1; n <= totalPages; n++) {
    if (n === 1 || n === totalPages || Math.abs(n - currentPage) <= 1) {
      pageNumbers.push(n);
    } else if (pageNumbers[pageNumbers.length - 1] !== "...") {
      pageNumbers.push("...");
    }
  }
  const hasFilters = search || status || fromDate || toDate;
  const applyFilters = () => {
    setSearch(draft.search);
    setStatus(draft.status);
    setFromDate(draft.fromDate);
    setToDate(draft.toDate);
  };
  const clearFilters = () => {
    setDraft(EMPTY);
    setSearch("");
    setStatus("");
    setFromDate("");
    setToDate("");
  };
  const onEnter = (e) => e.key === "Enter" && applyFilters();

  const cur = vendor?.default_currency;
  const current = balance?.current ?? null;

  return (
    <div className="border-t border-slate-100 px-6 py-4 dark:border-slate-700">
      <h4 className="mb-3 text-lg font-semibold text-slate-800 dark:text-slate-100">
        Balance &amp; Latest Activity
      </h4>

      {/* Balances */}
      <div className="mb-4 grid grid-cols-2 gap-4 md:grid-cols-4">
        <BalanceCard
          label="Opening Balance"
          value={balance?.opening ?? vendor?.openingBalance}
          currency={cur}
        />
        <BalanceCard
          label="Total Debit"
          value={balance?.debit}
          currency={cur}
        />
        <BalanceCard
          label="Total Credit"
          value={balance?.credit}
          currency={cur}
        />
        <BalanceCard
          label={
            current < 0
              ? "Current Balance (Payable)"
              : current > 0
                ? "Current Balance (Advance)"
                : "Current Balance"
          }
          value={current}
          currency={cur}
          tone={
            current < 0
              ? "text-red-600"
              : current > 0
                ? "text-green-600"
                : undefined
          }
        />
      </div>
      {!vendor?.sales_ledger_id && (
        <p className="mb-3 text-xs italic text-slate-400">
          No sales ledger linked yet, so current balance is unavailable.
        </p>
      )}

      {loadErrors.length > 0 && (
        <p className="mb-2 text-xs text-amber-600">
          Could not load: {loadErrors.join(", ")}. Check the Network tab for
          these requests.
        </p>
      )}

      {/* Tabs */}
      <div className="mb-3 flex flex-wrap gap-2">
        {Object.entries(TABS).map(([key, t]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
              tab === key
                ? "bg-primary-500 text-white"
                : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
            }`}
          >
            {t.label} ({rows[key].length})
          </button>
        ))}
      </div>

      {/* Search parameters */}
      <div className="mb-3 grid grid-cols-1 gap-3 md:grid-cols-6">
        <input
          className="form-control py-2 md:col-span-2"
          placeholder="Search number, PO, product..."
          value={draft.search}
          onChange={(e) => setDraft({ ...draft, search: e.target.value })}
          onKeyDown={onEnter}
        />
        <select
          className="form-control py-2"
          value={draft.status}
          onChange={(e) => setDraft({ ...draft, status: e.target.value })}
        >
          <option value="">All statuses</option>
          {statusOptions.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <input
          type="date"
          className="form-control py-2"
          value={draft.fromDate}
          onChange={(e) => setDraft({ ...draft, fromDate: e.target.value })}
          onKeyDown={onEnter}
        />
        <input
          type="date"
          className="form-control py-2"
          value={draft.toDate}
          onChange={(e) => setDraft({ ...draft, toDate: e.target.value })}
          onKeyDown={onEnter}
        />
        <div className="flex gap-2">
          <button
            type="button"
            onClick={applyFilters}
            className="flex-1 rounded-lg bg-primary-500 px-3 py-2 text-sm font-semibold text-white hover:bg-primary-600"
          >
            Search
          </button>
          <button
            type="button"
            onClick={clearFilters}
            className="flex-1 rounded-lg bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
          >
            Clear
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-100 dark:border-slate-700">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800">
            <tr>
              {TABS[tab].columns.map((c) => (
                <th
                  key={c.key}
                  className="px-3 py-2 text-left font-semibold text-slate-600 dark:text-slate-300"
                >
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td
                  colSpan={TABS[tab].columns.length}
                  className="p-4 text-center text-slate-400"
                >
                  Loading...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td
                  colSpan={TABS[tab].columns.length}
                  className="p-4 text-center text-slate-400"
                >
                  No records found.
                </td>
              </tr>
            ) : (
              shown.map((r, i) => (
                <tr
                  key={r.id ?? i}
                  className="border-t border-slate-100 dark:border-slate-700"
                >
                  {TABS[tab].columns.map((c) => (
                    <td
                      key={c.key}
                      className="px-3 py-2 text-slate-800 dark:text-slate-100"
                    >
                      {renderCell(c, r)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {!loading && filtered.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-500 dark:text-slate-300">
          <span>
            Showing {startIdx + 1}-{startIdx + shown.length} of{" "}
            {filtered.length}
            {hasFilters && ` (filtered from ${rows[tab].length})`}
          </span>

          <div className="flex flex-wrap items-center gap-2">
            <select
              className="form-control py-1 text-sm"
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
            >
              {[10, 25, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n} / page
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={currentPage === 1}
              onClick={() => setPage(currentPage - 1)}
              className="rounded-md bg-slate-100 px-3 py-1 font-semibold disabled:opacity-40 dark:bg-slate-800"
            >
              Prev
            </button>

            {pageNumbers.map((n, i) =>
              n === "..." ? (
                <span key={`gap-${i}`} className="px-1">
                  ...
                </span>
              ) : (
                <button
                  type="button"
                  key={n}
                  onClick={() => setPage(n)}
                  className={`rounded-md px-3 py-1 font-semibold ${
                    n === currentPage
                      ? "bg-primary-500 text-white"
                      : "bg-slate-100 dark:bg-slate-800"
                  }`}
                >
                  {n}
                </button>
              ),
            )}

            <button
              type="button"
              disabled={currentPage === totalPages}
              onClick={() => setPage(currentPage + 1)}
              className="rounded-md bg-slate-100 px-3 py-1 font-semibold disabled:opacity-40 dark:bg-slate-800"
            >
              Next
            </button>
          </div>
        </div>
      )}
      {!loading &&
        filtered.length === 0 &&
        hasFilters &&
        rows[tab].length > 0 && (
          <button
            className="mt-2 text-sm font-semibold text-primary-500"
            onClick={clearFilters}
          >
            Clear filters ({rows[tab].length} records hidden)
          </button>
        )}
    </div>
  );
}
