import { useEffect, useMemo, useState, useCallback, useRef, Fragment } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { Icon } from "@iconify/react";
import {
  ScmAccessScopeNotice,
  ScmPageHeader,
  ScmDetailSection,
} from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import { LabelField, SearchableSelect } from "@/components/ui/FromField";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import ProductService from "@/services/ProductService";
import StockTransferService from "@/services/StockTransferService";
import StockReceiveService from "@/services/StockReceiveService";
import StockService from "@/services/StockService";
import SectorService, { sectorCodeOf, sectorLabel } from "@/services/SectorService";
import SalesService from "@/services/SalesService";
import { createDraftItem } from "@/helpers/draftItemKeys";
import { allSectorsForForms } from "@/utils/scmLocation";
import { filterSectorOptionsByAccess } from "@/utils/scmSectorAccess";
import { formatProductOptionLabel, getProductBaseName } from "@/utils/scmProduct";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import DatePicker from "@/components/scm/DatePicker";

import { todayDate } from "@/utils/dateOnly";

const productService = new ProductService();
const stockTransferService = new StockTransferService();
const stockReceiveService = new StockReceiveService();
const stockService = new StockService();
const sectorService = new SectorService();
const salesService = new SalesService();

const FORM_CONTROL_CLASS =
  "h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";
const TEXTAREA_CLASS =
  "min-h-[96px] w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";
const READ_ONLY_CLASS =
  "flex h-[30px] items-center rounded border border-slate-200 bg-slate-50 px-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200";

const emptyItem = {
  id: null,
  productId: "",
  transferQty: "0",
  requestedQty: "0",
  receiveQty: "0",
  deviationQty: "0",
  unitCost: "0",
  totalCost: "0",
  batchNo: "",
  lotNo: "",
  serialNumbers: [],
  uom: "",
};

const createStockReceiveItem = (overrides = {}) =>
  createDraftItem(emptyItem, overrides, {
    prefix: "stock-receive-item",
    stableFields: ["id"],
  });

function today() {
  return todayDate();
}

function SummaryCard({ label, value, note, tone = "slate", className = "" }) {
  const toneClasses = {
    slate:
      "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/70",
    cyan: "border-cyan-200 bg-cyan-50/70 dark:border-cyan-500/20 dark:bg-cyan-500/10",
    emerald:
      "border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/20 dark:bg-emerald-500/10",
    amber:
      "border-amber-200 bg-amber-50/70 dark:border-amber-500/20 dark:bg-amber-500/10",
  };

  return (
    <div
      className={`rounded-3xl border px-4 py-4 shadow-sm ${toneClasses[tone] || toneClasses.slate} ${className}`}
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white truncate">
        {value}
      </p>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{note}</p>
    </div>
  );
}

function FieldGroup({ label, required = false, children }) {
  return (
    <div>
      <LabelField required={required} className="pb-1.5">
        {label}
      </LabelField>
      {children}
    </div>
  );
}

// ---- Transfer details card helpers -------------------------------------
// Driver is stored as one string like "Nashir-01618702110" (name + phone).
// Split a trailing phone number off so each shows in its own field.
function parseDriverInfo(raw) {
  const text = String(raw || "").trim();
  if (!text) return { name: "", phone: "" };

  const match = text.match(/^(.*?)[\s\-:,(]*(\+?\d{7,15})\)?\s*$/);
  if (!match) return { name: text, phone: "" };

  return { name: match[1].trim(), phone: match[2] };
}

function formatDateTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);

  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function formatMoney(value) {
  return Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function titleCase(value) {
  return String(value || "")
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function InfoItem({ icon, label, value, mono = false }) {
  const display =
    value === null || value === undefined || value === "" ? "-" : value;

  return (
    <div className="flex min-w-0 items-start gap-2.5">
      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
        <Icon icon={icon} className="text-sm" />
      </span>
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
          {label}
        </p>
        <p
          title={String(display)}
          className={`mt-0.5 truncate text-sm font-semibold text-slate-800 dark:text-slate-100 ${
            mono ? "font-mono" : ""
          }`}
        >
          {display}
        </p>
      </div>
    </div>
  );
}

function SourceTransferCard({ value, note, info, className = "" }) {
  return (
    <div
      className={`rounded-3xl border border-slate-200 bg-white px-4 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-950/70 ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
          Source transfer
        </p>
        {info?.status ? (
          <span className="rounded-full border border-cyan-200 bg-cyan-50 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-700 dark:border-cyan-500/20 dark:bg-cyan-500/10 dark:text-cyan-300">
            {info.status}
          </span>
        ) : null}
      </div>
      <p className="mt-2 truncate text-2xl font-semibold text-slate-900 dark:text-white">
        {value}
      </p>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{note}</p>

      {info ? (
        <>
          <div className="mt-3 grid grid-cols-5 gap-x-4 gap-y-3 border-t border-slate-200 pt-3 dark:border-slate-800 xl:grid-cols-6">
            <InfoItem icon="heroicons:user" label="Requested by" value={info.requestedBy} />
            <InfoItem icon="heroicons:truck" label="Transport type" value={info.transportType} />
            <InfoItem icon="heroicons:hashtag" label="Vehicle no" value={info.vehicleNo} mono />
            <InfoItem icon="heroicons:identification" label="Driver name" value={info.driverName} />
            <InfoItem icon="heroicons:phone" label="Driver phone" value={info.driverPhone} mono />
            <InfoItem icon="heroicons:user-group" label="Labour group" value={info.labourGroup} />
            <InfoItem icon="heroicons:users" label="Labour name" value={info.labourName} />
            <InfoItem icon="heroicons:banknotes" label="Labour bill" value={info.labourBill} mono />
            <InfoItem icon="heroicons:check-badge" label="Approved by" value={info.approvedBy} />
            <InfoItem icon="heroicons:clock" label="Dispatched at" value={info.dispatchedAt} />
            <InfoItem icon="heroicons:building-library" label="Account head" value={info.accountHead} />
            <InfoItem icon="heroicons:document-text" label="Request no" value={info.requestNo} mono />
            <InfoItem icon="heroicons:shield-exclamation" label="Quarantine no" value={info.quarantineNo} mono />

            <div className="col-span-2 flex min-w-0 items-start gap-2.5">
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                <Icon icon="heroicons:chat-bubble-bottom-center-text" className="text-sm" />
              </span>
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                  Remarks
                </p>
                <p className="mt-0.5 line-clamp-2 whitespace-pre-line break-words text-sm font-semibold text-slate-800 dark:text-slate-100">
                  {info.remarks || "-"}
                </p>
              </div>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}

// Read-only transfer dispatch serial numbers; no receiving-side edits.
function parseDispatchedSerials(raw) {
  const value = Array.isArray(raw) ? raw : String(raw ?? "").split(/[,\r\n]+/);
  return [...new Set(value.map((v) => String(v ?? "").trim()).filter(Boolean))];
}

function TransferSerialReadOnly({ serials = [], breakdown = [] }) {
  if (!serials.length) return null;
  return (
    <details className="mt-2 rounded-lg border border-sky-200 bg-sky-50/60 px-2 py-1.5 text-xs dark:border-sky-800 dark:bg-sky-950/20">
      <summary className="cursor-pointer select-none font-semibold text-sky-800 dark:text-sky-200">
        Serial No (read only) · {serials.length} dispatched
      </summary>
      <div className="mt-2 max-h-40 overflow-y-auto space-y-1" aria-label="Dispatched serial numbers">
        {breakdown.length > 1 ? breakdown.map((leg, i) => (
          <div key={`${leg.id ?? i}`} className="border-t border-sky-100 pt-1 dark:border-sky-900">
            <div className="mb-1 text-[10px] font-semibold text-slate-500">Batch: {leg.batchNo || "—"}</div>
            <div className="flex flex-wrap gap-1">
              {parseDispatchedSerials(leg.serialNo).map((sn) => (
                <span key={sn} className="rounded bg-white px-1.5 py-0.5 font-mono text-slate-700 dark:bg-slate-900 dark:text-slate-200">{sn}</span>
              ))}
            </div>
          </div>
        )) : (
          <div className="flex flex-wrap gap-1">
            {serials.map((sn) => (
              <span key={sn} className="rounded bg-white px-1.5 py-0.5 font-mono text-slate-700 dark:bg-slate-900 dark:text-slate-200">{sn}</span>
            ))}
          </div>
        )}
      </div>
    </details>
  );
}

function formatQty(value) {
  return Number(value || 0).toLocaleString(undefined, {
    maximumFractionDigits: 4,
  });
}

function formatTransferDate(value) {
  if (!value) return "-";

  const date = String(value).slice(0, 10);
  const [year, month, day] = date.split("-");

  if (!year || !month || !day) return value;

  return `${day}/${month}/${year}`;
}

// Product `unit`/`uom` frequently comes through as an eager-loaded relation
// object (e.g. { id, name }) rather than a plain string, which crashes React
// if it's ever rendered directly. Always resolve it down to a display string.
function getProductUnitLabel(product = {}) {
  const fromObject = (value) => {
    if (value && typeof value === "object") {
      return value.name || value.shortName || value.label || value.symbol || "";
    }
    if (typeof value === "string") {
      return value.trim();
    }
    return "";
  };

  return fromObject(product?.unit) || fromObject(product?.uom) || "pcs";
}

function buildProductOption(product = {}) {
  return {
    value: String(product.id),
    label: formatProductOptionLabel(product),
    unit: getProductUnitLabel(product),
    raw: product,
  };
}

// Rich label for the product dropdown option/selected value:
// **Name(Id)** in bold/colored, followed by -category-subcategory in a
// smaller, non-bold, muted style. Mirrors the treatment used in
// ProductRequestForm.jsx / PurchaseOrderForm.jsx.
function renderProductOptionLabel(option = {}) {
  const product = option?.raw || option;

  const category = product?.category?.name || product?.categoryName || "";
  const subCategory =
    product?.subCategory?.subCategoryName ||
    product?.subCategoryName ||
    "";
  const code =
    product?.productId ||
    product?.sku ||
    product?.productCode ||
    product?.code ||
    "";

  let baseName = String(getProductBaseName(product) || "").trim();
  if (code && baseName.includes(code)) {
    baseName = baseName.replace(code, "").trim();
  }
  baseName = baseName.replace(/[-()]+$/g, "").trim();

  const meta = [category, subCategory].filter(Boolean).join("-");

  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1">
      <span className="font-bold text-orange-600 dark:text-orange-400">
        {baseName}
        {code ? `(${code})` : ""}
      </span>
      {meta ? (
        <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
          -{meta}
        </span>
      ) : null}
    </span>
  );
}

// near buildProductOption()
function mergeProducts(base, extra) {
  const byId = new Map(base.map((p) => [String(p.id), p]));
  extra.forEach((p) => {
    if (p?.id !== undefined && p?.id !== null) byId.set(String(p.id), p);
  });
  return Array.from(byId.values());
}

async function backfillMissingProducts(productIds, currentProducts, setProducts) {
  const have = new Set(currentProducts.map((p) => String(p.id)));
  const missing = [...new Set(productIds)].filter(
    (pid) => pid && !have.has(String(pid)),
  );
  if (missing.length === 0) return;

  const fetched = (
    await Promise.all(missing.map((pid) => productService.getOne(pid).catch(() => null)))
  ).filter(Boolean);

  if (fetched.length) {
    setProducts((current) => mergeProducts(current, fetched));
  }
}


const OUTSIDE_LABOUR_UNLOAD_ID = 1;

// Unload By group — 1: Outside Labour, 2: Employee, 3: Inside Labour.
// unloadBy is stored as unsignedBigInteger on the backend, so this
// comparison (and any other check against it) is done numerically.
const unloadByGroupOptions = [
  { value: "1", label: "Outside Labour" },
  { value: "2", label: "Employee" },
  { value: "3", label: "Inside Labour" },
];

function isOutsideLabourUnload(unloadBy) {
  return Number(unloadBy) === OUTSIDE_LABOUR_UNLOAD_ID;
}

// Demo billing head options — placeholder until this form is wired up to
// AccountLedgerNameService like the Stock Transfer form's Account Head field.
const billingHeadOptions = [
  { value: "1", label: "Transport & Logistics" },
  { value: "2", label: "Labour & Wages" },
  { value: "3", label: "Miscellaneous Expenses" },
];

export default function StockReceiveForm() {
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { id } = useParams();
  const { user } = useSelector((state) => state.auth);
  const isEditMode = Boolean(id);
  const [searchParams] = useSearchParams();
  // /stock-receive-create?transferId=… — the transfer details page links
  // straight here instead of prompting for receive quantities on its own.
  const deepLinkTransferId = !isEditMode ? searchParams.get("transferId") : null;
  // The transfer currently linked to the form, kept even when the per-sector
  // list fetch can't return it (deep link, edit mode, > limit rows).
  const pinnedTransferRef = useRef(null);
  const [labourInfo, setLabourInfo] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  // Lines received above the dispatched qty, awaiting user confirmation.
  const [excessConfirm, setExcessConfirm] = useState(null);
  const [contextSyncing, setContextSyncing] = useState(false);
  const [linesSyncing, setLinesSyncing] = useState(false);
  const [stockLoading, setStockLoading] = useState(false);
  const [error, setError] = useState("");

  const [transfers, setTransfers] = useState([]);
  const [openReceiveByTransferId, setOpenReceiveByTransferId] = useState({});
  const [sectors, setSectors] = useState([]);
  const [products, setProducts] = useState([]);
  const [sourceStock, setSourceStock] = useState([]);

  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canCreate = authorizationService.canRender(
    [permissions.stockReceive.create],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.stockReceive.update],
    user?.permissions || [],
  );
  const canSubmit = isEditMode ? canUpdate : canCreate;

  const getInitialFormState = () => ({
    transferId: "",
    receiveSectorId: "",
    invoiceNo: "",
    invoiceDate: today(),
    unloadBy: "",
    labourId: "",
    labourBill: "0",
    isLabourBill: false,
    billingHead: "",
    remarks: "",
  });

  const [form, setForm] = useState(() => getInitialFormState());

  const [items, setItems] = useState([createStockReceiveItem()]);

  async function loadReferenceData() {
    const [sectorList, productList, labourList, existingReceives] =
      await Promise.all([
        sectorService.getSectorFilterList(),
        productService.getSelector({ status: "approved" }),
        salesService.getLabourInfoList(),
        stockReceiveService.getAll({ limit: 1000 }),
      ]);

    const existingReceiveRows =
      existingReceives.items || existingReceives.data?.data || [];

    // Only an unapproved receive actually blocks a transfer — it can still
    // be edited, so the picker points at it instead of silently swallowing
    // the transfer. Cancelled/approved/received rows never hide anything.
    const openReceiveByTransferId = existingReceiveRows
      .filter((row) => {
        const status = String(row.status || "").toLowerCase();
        return status === "draft" || status === "pending";
      })
      .filter((row) => !isEditMode || String(row.id) !== String(id))
      .reduce((map, row) => {
        const transferId = row.transferId ?? row.transfer?.id;

        if (transferId === undefined || transferId === null) {
          return map;
        }

        const key = String(transferId);

        if (!map[key]) {
          map[key] = {
            id: row.id,
            invoiceNo: row.invoiceNo || "",
            status: row.status,
          };
        }

        return map;
      }, {});

    return {
      sectors: sectorService.normalizeList(sectorList),
      products: productService.normalizeList(productList),
      labourInfo: labourList,
      openReceiveByTransferId,
    };
  }

  // Transfers are fetched per receive sector: only transfers whose status
  // still allows receiving (in_transit / partially_received) and whose
  // destination is this sector can be received here. Filtering server-side
  // stops the 100-row page limit from silently truncating a company-wide
  // list, and keeps partially received transfers continuable.
  async function loadTransfers(sectorId) {
    if (!sectorId) {
      return [];
    }

    const transferList = await stockTransferService.getAll({
      receivable: 1,
      toSectorId: sectorId,
      limit: 100,
    });

    return transferList.items || transferList.data?.data || [];
  }

  async function loadSourceSnapshot(sectorId) {
    if (!sectorId) {
      setSourceStock([]);
      return;
    }

    setStockLoading(true);

    try {
      const snapshot = await stockService.getCurrentSnapshot({ sectorId, stockPool: "available" });
      setSourceStock(Array.isArray(snapshot) ? snapshot : []);
    } catch {
      setSourceStock([]);
    } finally {
      setStockLoading(false);
    }
  }

  useEffect(() => {
    let active = true;

    async function loadForm() {
      if (!canSubmit) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setError("");

      try {
        const [references, existingRecord] = await Promise.all([
          loadReferenceData(),
          isEditMode ? stockReceiveService.getOne(id) : Promise.resolve(null),
        ]);

        if (!active) return;

        setOpenReceiveByTransferId(references.openReceiveByTransferId || {});
        setSectors(references.sectors);
        setProducts(references.products);
        setLabourInfo(references.labourInfo || []);

        // /stock-receive-create?transferId=… — preselect the transfer the
        // details page linked, provided it is still receivable and its
        // destination sector is one this user can receive into.
        if (deepLinkTransferId) {
          try {
            const linkedTransfer = await stockTransferService.getOne(
              deepLinkTransferId,
            );

            if (!active) return;

            const accessibleSectorIds = new Set(
              filterSectorOptionsByAccess(
                allSectorsForForms(references.sectors),
                user,
              ).map((sector) => String(sector.id)),
            );
            const targetSectorId = linkedTransfer?.toSectorId
              ? String(linkedTransfer.toSectorId)
              : "";

            if (!linkedTransfer?.canReceive) {
              toast.error("This transfer can no longer be received.");
            } else if (
              !targetSectorId ||
              !accessibleSectorIds.has(targetSectorId)
            ) {
              toast.error(
                "You do not have access to the destination sector of this transfer.",
              );
            } else {
              pinnedTransferRef.current = linkedTransfer;
              setFormValue("receiveSectorId", targetSectorId);
              setFormValue("transferId", String(linkedTransfer.id));
            }
          } catch (linkError) {
            toast.error(
              stockTransferService.getErrorMessage(
                linkError,
                "Failed to open the linked transfer.",
              ),
            );
          }
        }

        if (existingRecord) {
          setForm({
            transferId: existingRecord.transferId
              ? String(existingRecord.transferId)
              : "",
           receiveSectorId: existingRecord.destinationStore?.id
              ? String(existingRecord.destinationStore.id)
              : "",
            invoiceNo: existingRecord.invoiceNo || "",
            invoiceDate: existingRecord.invoiceDate || today(),
            unloadBy: existingRecord.unloadBy
              ? String(existingRecord.unloadBy)
              : "",
            labourId: existingRecord.labourId
              ? String(existingRecord.labourId)
              : "",
            labourBill: String(existingRecord.labourBill || 0),
            isLabourBill: Boolean(existingRecord.isLabourBill),
            billingHead: existingRecord.billingHead
              ? String(existingRecord.billingHead)
              : "",
            remarks: existingRecord.remarks || "",
          });

          // The stock_receive_details row only stores transferQty
          // (dispatchedQty), not the original requestedQty, so pull it
          // from the transfer's dispatch line for the live deviation
          // recalculation to use.
          const editTransfer = existingRecord.transferId
            ? await stockTransferService
                .getOne(existingRecord.transferId)
                .catch(() => null)
            : null;

          if (editTransfer) {
            pinnedTransferRef.current = editTransfer;
          }
          const requestedQtyByProduct = new Map(
            (editTransfer?.items || []).map((it) => [
              String(it.productId),
              Number(it.requestedQty ?? it.dispatchedQty ?? 0),
            ]),
          );

          const editTransferItems = editTransfer?.items || [];
          const resolveEditTransferItem = (receiveItem) => {
            const byId = editTransferItems.find((line) =>
              String(line.id) === String(receiveItem.transferItemId ?? "__missing__")
            );
            if (byId) return byId;
            const matches = editTransferItems.filter((line) =>
              String(line.productId) === String(receiveItem.productId)
            );
            return matches.length === 1 ? matches[0] : null;
          };
          setItems(
            existingRecord.items?.length || existingRecord.details?.length
              ? existingRecord.items.map((item) =>
                  createStockReceiveItem({
                    id: item.id,
                    productId: item.productId ? String(item.productId) : "",
                    transferQty: String(item.transferQty || 0),
                    requestedQty: String(
                      requestedQtyByProduct.get(String(item.productId)) ??
                        item.transferQty ??
                        0,
                    ),
                    receiveQty: String(item.receiveQty || 0),
                    deviationQty: String(item.deviationQty || 0),
                    unitCost: String(item.unitCost || 0),
                    totalCost: String(item.totalCost || 0),
                    batchNo: item.batchNo || "",
                    lotNo: item.lotNo || "",
                    transferItemId: item.transferItemId ?? resolveEditTransferItem(item)?.id ?? null,
                    serialNumbers: parseDispatchedSerials(resolveEditTransferItem(item)?.serialNo ?? resolveEditTransferItem(item)?.serialNumbers),
                   uomId: item.uomId ? String(item.uomId) : "",
                  }),
                )
              : [createStockReceiveItem()],
          );
        }
      } catch (loadError) {
        if (active) {
          setError(
            stockReceiveService.getErrorMessage(
              loadError,
              "Failed to load the stock receive form.",
            ),
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadForm().catch(() => undefined);
    return () => {
      active = false;
    };
  }, [canSubmit, id, isEditMode]);

  // Receive sector is now the primary field — it's fixed to the sectors the
  // current user is assigned to (see receiveSectorOptions below). The Source
  // transfer field is filtered to only the in-transit transfers dispatched
  // TO that sector (see transferOptions), so if the sector changes to one
  // that no longer matches the selected transfer, clear the transfer and
  // everything derived from it.
  useEffect(() => {
    if (!form.receiveSectorId) {
      setFormValue("transferId", "");
      setItems([createStockReceiveItem()]);
      setExpandedDestinationBatches({});
      return;
    }

    const transfer = transfers.find(
      (t) => String(t.id) === String(form.transferId),
    );

    if (
      transfer &&
      String(transfer.toSectorId) !== String(form.receiveSectorId)
    ) {
      setFormValue("transferId", "");
      setItems([createStockReceiveItem()]);
      setExpandedDestinationBatches({});
    }
  }, [form.receiveSectorId, transfers]);

  useEffect(() => {
    if (!form.transferId) {
      // Source transfer was cleared — the receive lines belonged to the
      // previous transfer's dispatch, so they're no longer valid. Reset
      // everything that was derived from it.
      setItems([createStockReceiveItem()]);
      setExpandedDestinationBatches({});
      return;
    }

    if (!isEditMode) {
      loadTransferItems().catch(() => undefined);
    }
  }, [form.transferId, transfers, isEditMode]);

const loadTransferItems = useCallback(async () => {
  try {
    const listedTransfer = transfers.find(
      (t) => String(t.id) === String(form.transferId),
    );
    // List responses may omit stock_transfer_items.serialNo; load the full
    // transfer detail so the receiver sees exactly what was dispatched.
    const detailed = await stockTransferService.getOne(form.transferId);
    const transfer = detailed?.data?.items ? detailed.data :
      detailed?.items ? detailed :
      detailed?.data?.data?.items ? detailed.data.data : listedTransfer;

    if (!transfer?.items?.length) {
      setItems([createStockReceiveItem()]);
      return;
    }

    // A product dispatched across multiple batches can arrive as several
    // transfer-item rows sharing the same productId — merge those into a
    // single receive line instead of one row per batch, and keep the
    // batch/lot breakdown so it's still visible in the line (see the
    // batchCount / batchBreakdown rendering below).
    const groupedByProduct = new Map();

    for (const item of transfer.items) {
      const key = String(item.productId);
      const existing = groupedByProduct.get(key);

      if (!existing) {
        groupedByProduct.set(key, {
          productId: key,
          dispatchedQty: Number(item.dispatchedQty || 0),
          requestedQty: Number(item.requestedQty ?? item.dispatchedQty ?? 0),
          unitCost: Number(item.unitCost || 0),
          uomId: item.uomId ? String(item.uomId) : "",
          batches: [
            {
              // The originating stock_transfer_items row id — required so
              // a merged multi-batch line can be split back into its
              // underlying per-batch detail rows on submit (see
              // handleSubmit), each pointing at the correct dispatch line.
              id: item.id,
              batchNo: item.batchNo || "",
              lotNo: item.lotNo || "",
              qty: Number(item.dispatchedQty || 0),
              serialNo: item.serialNo ?? item.serialNumbers ?? "",
            },
          ],
        });
        continue;
      }

      existing.dispatchedQty += Number(item.dispatchedQty || 0);
      existing.requestedQty += Number(
        item.requestedQty ?? item.dispatchedQty ?? 0,
      );
      existing.batches.push({
        id: item.id,
        batchNo: item.batchNo || "",
        lotNo: item.lotNo || "",
        qty: Number(item.dispatchedQty || 0),
        serialNo: item.serialNo ?? item.serialNumbers ?? "",
      });
    }

    const receiveItems = Array.from(groupedByProduct.values()).map(
      (grouped) => {
        const batchCount = grouped.batches.length;

        return createStockReceiveItem({
          productId: grouped.productId,
          transferQty: grouped.dispatchedQty,
          requestedQty: grouped.requestedQty,
          receiveQty: grouped.dispatchedQty,
          deviationQty: "0",
          unitCost: String(grouped.unitCost),
          totalCost: String(grouped.dispatchedQty * grouped.unitCost),
          uomId: grouped.uomId,
          // Single-batch lines keep the plain batchNo/lotNo tags as
          // before. A merged multi-batch line has no single batchNo/lotNo
          // to show, so it carries batchCount + the full breakdown for
          // the "from N batches" note instead.
          batchNo: batchCount === 1 ? grouped.batches[0].batchNo : "",
          lotNo: batchCount === 1 ? grouped.batches[0].lotNo : "",
          // Single-batch lines map 1:1 onto one stock_transfer_items row,
          // so the transferItemId is known up front. Merged multi-batch
          // lines don't have a single one — batchBreakdown carries all of
          // them instead, and handleSubmit splits the line back apart.
          transferItemId: batchCount === 1 ? grouped.batches[0].id : null,
          serialNumbers: parseDispatchedSerials(
            grouped.batches.flatMap((batch) => parseDispatchedSerials(batch.serialNo))
          ),
          batchCount,
          batchBreakdown: batchCount > 1 ? grouped.batches : undefined,
        });
      },
    );

    setItems(
      receiveItems.length ? receiveItems : [createStockReceiveItem()],
    );

    backfillMissingProducts(
      receiveItems.map((it) => it.productId),
      products,
      setProducts,
    );
  } catch (err) {
    console.error("Failed to load transfer items:", err);
  }
}, [form.transferId, transfers]);

  useEffect(() => {
    loadSourceSnapshot(form.receiveSectorId).catch(() => undefined);
  }, [form.receiveSectorId]);

  // Refetch the transfer options whenever the receive sector changes —
  // options are scoped server-side to transfers dispatched TO that sector
  // whose status still allows receiving.
  useEffect(() => {
    if (!form.receiveSectorId) {
      setTransfers([]);
      return undefined;
    }

    let cancelled = false;

    loadTransfers(form.receiveSectorId)
      .then((rows) => {
        if (!cancelled) {
          setTransfers(rows);
        }
      })
      .catch(() => {
        if (cancelled) return;

        setTransfers([]);
        toast.error("Failed to load transfers for the selected sector.");
      });

    return () => {
      cancelled = true;
    };
  }, [form.receiveSectorId]);

  // Keep the linked transfer in the options even when the per-sector fetch
  // didn't return it (deep link, edit mode, or a result beyond the page
  // limit) so the derived lines and validations keep working.
  useEffect(() => {
    const pinned = pinnedTransferRef.current;

    if (!pinned || !form.transferId) return;

    if (String(pinned.id) !== String(form.transferId)) return;

    if (transfers.some((transfer) => String(transfer.id) === String(pinned.id))) {
      return;
    }

    setTransfers((previous) => [...previous, pinned]);
  }, [transfers, form.transferId]);


 
const transferOptions = useMemo(
  () =>
    transfers
      .filter((transfer) => {
        // A transfer with an unapproved receive is hidden so two parallel
        // receives can't be created for the same dispatch — the hint note
        // under the field links to that receive instead.
        const openReceive = openReceiveByTransferId[String(transfer.id)];

        return (
          !openReceive || String(transfer.id) === String(form.transferId)
        );
      })
      .filter(
        (transfer) =>
          !form.receiveSectorId ||
          String(transfer.toSectorId) === String(form.receiveSectorId),
      )
      .map((transfer) => ({
        value: String(transfer.id),

        label: `${
          transfer.transferNo || `TR-${transfer.id}`
        } • ${formatTransferDate(transfer.transferDate)} • ${
          transfer.fromSectorName || transfer.fromSector || "Source"
        } → ${
          transfer.toSectorName || transfer.toSector || "Destination"
        }${
          transfer.status === "partially_received"
            ? " • Partially Received"
            : ""
        }`,

        transferDate: transfer.transferDate,
        raw: transfer,
      })),
  [transfers, openReceiveByTransferId, form.transferId, form.receiveSectorId],
);

// Transfers hidden from the picker because an unapproved receive already
// exists for them — surfaced under the field with a link so an operator is
// never left guessing why a transfer they expect is missing.
const openReceiveHints = useMemo(
  () =>
    transfers
      .filter((transfer) => openReceiveByTransferId[String(transfer.id)])
      .filter((transfer) => String(transfer.id) !== String(form.transferId))
      .map((transfer) => {
        const openReceive = openReceiveByTransferId[String(transfer.id)];

        return {
          transferId: String(transfer.id),
          transferNo: transfer.transferNo || `TR-${transfer.id}`,
          receiveId: openReceive.id,
          receiveNo: openReceive.invoiceNo,
        };
      })
      .slice(0, 3),
  [transfers, openReceiveByTransferId, form.transferId],
);


  const labourIdOptions = useMemo(() => {
  return (labourInfo || []).map((labour) => ({
    value: String(labour.id ?? labour.value),
    label: labour.labourName || labour.label || `Labour ${labour.id}`,
  }));
}, [labourInfo]);

  const isOutsideLabourSelected = isOutsideLabourUnload(form.unloadBy);

  const receiveSectorOptions = useMemo(
    () =>
      filterSectorOptionsByAccess(allSectorsForForms(sectors), user).map(
        (sector) => ({
          value: String(sector.id),
          // `Name (SectorCode)` — the code is HRM-assigned and read-only.
          label: sectorLabel(
            { ...sector, name: sector.name || sector.salesPointName },
            `Sector ${sector.id}`,
          ),
          code: sectorCodeOf(sector),
        }),
      ),
    [sectors, user],
  );

  const productOptions = useMemo(
    () => products.map((product) => buildProductOption(product)),
    [products],
  );

  const sourceStockByProductId = useMemo(
    () =>
      sourceStock.reduce((map, entry) => {
        map[String(entry.productId)] = entry;
        return map;
      }, {}),
    [sourceStock],
  );

  // Group destination stock snapshot rows by productId with multiple batches
 
  const destinationStockByProduct = useMemo(
    () =>
      sourceStock.reduce((acc, entry) => {
        const key = String(entry.productId);
        if (!acc[key]) acc[key] = [];
        acc[key].push(entry);
        return acc;
      }, {}),
    [sourceStock],
  );

  const [expandedDestinationBatches, setExpandedDestinationBatches] = useState({});

  const toggleDestinationBatch = (productId) => {
    setExpandedDestinationBatches((prev) => ({
      ...prev,
      [productId]: !prev[productId],
    }));
  };

  // const transferName = useMemo(
  //   () =>
  //     transferOptions.find((entry) => entry.value === form.transferId)?.label ||
  //     "Transfer pending",
  //   [transferOptions, form.transferId],
  // );


const selectedTransfer = useMemo(
  () =>
    transfers.find(
      (transfer) => String(transfer.id) === String(form.transferId),
    ) || null,
  [transfers, form.transferId],
);

const transferName = useMemo(() => {
  if (!selectedTransfer) return "Transfer pending";

  return (
    selectedTransfer.transferNo ||
    `TR-${selectedTransfer.id}`
  );
}, [selectedTransfer]);

const transferDetails = useMemo(() => {
  if (!selectedTransfer) {
    return "Select the in-transit dispatch to receive against.";
  }

  const from =
    selectedTransfer.fromSectorName ||
    selectedTransfer.fromSector ||
    "Source";

  const to =
    selectedTransfer.toSectorName ||
    selectedTransfer.toSector ||
    "Destination";

  const date = formatTransferDate(selectedTransfer.transferDate);

  const itemCount =
    selectedTransfer.totals?.items ??
    selectedTransfer.items?.length ??
    0;

  const qty =
    selectedTransfer.totals?.qty ??
    selectedTransfer.items?.reduce(
      (sum, item) => sum + Number(item.dispatchedQty || 0),
      0,
    ) ??
    0;

  return `Date: ${date} • ${from} → ${to} • ${itemCount} item${
    Number(itemCount) === 1 ? "" : "s"
  } • ${formatQty(qty)} qty`;
}, [selectedTransfer]);

  const transferInfo = useMemo(() => {
    if (!selectedTransfer) return null;

    const driver = parseDriverInfo(selectedTransfer.driverName);
    const loadById = selectedTransfer.loadBy ?? selectedTransfer.labourId;
    const labour =
      loadById !== null && loadById !== undefined && loadById !== ""
        ? (labourInfo || []).find(
            (entry) => String(entry.id ?? entry.value) === String(loadById),
          )
        : null;
    const labourBill = Number(selectedTransfer.labourBill || 0);

    return {
      status: titleCase(selectedTransfer.status),
      requestedBy: selectedTransfer.requestedByName,
      transportType: titleCase(selectedTransfer.transportType),
      vehicleNo: selectedTransfer.vehicleNo,
      driverName: driver.name,
      driverPhone: driver.phone,
      labourGroup: selectedTransfer.labourGroupName,
      labourName:
        labour?.labourName ||
        labour?.label ||
        selectedTransfer.loadByName ||
        selectedTransfer.labourName ||
        "",
      labourBill: labourBill > 0 ? formatMoney(labourBill) : "",
      approvedBy: selectedTransfer.audit?.approvedBy,
      dispatchedAt: formatDateTime(selectedTransfer.audit?.dispatchedAt),
      accountHead: selectedTransfer.accountHeadName,
      requestNo: selectedTransfer.requestNo,
      quarantineNo: selectedTransfer.quarantineNo,
      remarks:
        selectedTransfer.remarks ||
        selectedTransfer.note ||
        selectedTransfer.notes ||
        "",
    };
  }, [selectedTransfer, labourInfo]);

  const receiveSectorName = useMemo(
    () =>
      receiveSectorOptions.find((entry) => entry.value === form.receiveSectorId)
        ?.label || "Destination pending",
    [receiveSectorOptions, form.receiveSectorId],
  );

  const validItemCount = useMemo(
    () =>
      items.filter((item) => item.productId && Number(item.receiveQty) >= 0)
        .length,
    [items],
  );

  const totalReceiveQty = useMemo(
    () => items.reduce((sum, item) => sum + Number(item.receiveQty || 0), 0),
    [items],
  );

  const totalDeviationQty = useMemo(
    () => items.reduce((sum, item) => sum + Number(item.deviationQty || 0), 0),
    [items],
  );

  function setFormValue(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

 function updateLine(index, key, value) {
  setItems((current) => {
    const next = [...current];
    const oldItem = next[index];
    next[index] = { ...oldItem, [key]: value };

    if (key === "receiveQty" || key === "transferQty") {
      const transferQty = Number(key === "transferQty" ? value : oldItem.transferQty || 0);
      const receiveQty = Number(key === "receiveQty" ? value : oldItem.receiveQty || 0);
      // Signed deviation vs the transferred qty:
      // negative = received less, positive = received more.
      next[index].deviationQty = String(receiveQty - transferQty);

      next[index].totalCost = String(
        receiveQty * Number(oldItem.unitCost || 0),
      );
    }

    if (key === "unitCost") {
      const receiveQty = Number(oldItem.receiveQty || 0);
      next[index].totalCost = String(receiveQty * Number(value || 0));
    }

    return next;
  });
}


  function appendLine(prefill = {}) {
    setItems((current) => [...current, createStockReceiveItem(prefill)]);
  }

  function addProductFromSnapshot(entry) {
    setItems((current) => {
      const next = [...current];
      const emptyIndex = next.findIndex((item) => !item.productId);
      const payload = {
        productId: String(entry.productId),
        transferQty: String(entry.availableQty || 0),
        receiveQty: "0",
        deviationQty: String(entry.availableQty || 0),
        unitCost: String(entry.unitCost || 0),
        totalCost: "0",
        uom: entry.unit || "units",
      };

      if (emptyIndex >= 0) {
        next[emptyIndex] = { ...next[emptyIndex], ...payload };
        return next;
      }

      return [...next, createStockReceiveItem(payload)];
    });
  }

  async function syncContextSection() {
    setContextSyncing(true);
    setError("");

    try {
      const references = await loadReferenceData();
      setOpenReceiveByTransferId(references.openReceiveByTransferId || {});
      setSectors(references.sectors);
      setProducts(references.products);
      setTransfers(await loadTransfers(form.receiveSectorId));
      toast.success("Receive context refreshed.");
    } catch (syncError) {
      const message = stockReceiveService.getErrorMessage(
        syncError,
        "Failed to refresh receive context.",
      );
      setError(message);
      toast.error(message);
    } finally {
      setContextSyncing(false);
    }
  }

  async function syncLinesSection() {
    setLinesSyncing(true);
    setError("");

    try {
      const [productList, snapshot] = await Promise.all([
        productService.getSelector({ status: "approved" }),
        form.receiveSectorId
          ? stockService.getCurrentSnapshot({ sectorId: form.receiveSectorId, stockPool: "available" })
          : Promise.resolve([]),
      ]);
      setProducts(productService.normalizeList(productList));
      setSourceStock(Array.isArray(snapshot) ? snapshot : []);
      toast.success("Receive products and destination stock refreshed.");
    } catch (syncError) {
      const message = stockReceiveService.getErrorMessage(
        syncError,
        "Failed to refresh receive lines.",
      );
      setError(message);
      toast.error(message);
    } finally {
      setLinesSyncing(false);
    }
  }

  async function handleSubmit(acknowledgeExcess = false) {
    if (!canSubmit) {
      toast.error(
        `You do not have permission to ${isEditMode ? "update" : "create"} stock receives.`,
      );
      return;
    }

    if (!user?.id) {
      toast.error(
        "The current user session is missing the id required for receive actions.",
      );
      return;
    }

    if (!form.transferId || !form.receiveSectorId || !form.invoiceDate) {
      toast.error(
        "Transfer reference, receive sector, and invoice date are required.",
      );
      return;
    }

    // A line with batchCount > 1 represents several stock_transfer_items
    // rows (separate batches of the same product) merged for display. The
    // backend validates/credits/syncs quantities per transfer item, not
    // per product, so a merged line has to be split back into one detail
    // row per underlying batch before it's sent — each carrying its own
    // transferItemId and a share of the line's total receiveQty.
    function expandLine(item) {
      const productId = Number(item.productId);
      const unitCost = Number(item.unitCost);

      if (!item.batchCount || item.batchCount <= 1 || !item.batchBreakdown?.length) {
        return [
          {
            productId,
            transferItemId: item.transferItemId ?? null,
            transferQty: Number(item.transferQty),
            receiveQty: Number(item.receiveQty),
            deviationQty: Number(item.deviationQty),
            unitCost,
            totalCost: Number(item.totalCost),
            batchNo: item.batchNo || null,
            lotNo: item.lotNo || null,
          },
        ];
      }

      const totalDispatched = item.batchBreakdown.reduce(
        (sum, batch) => sum + Number(batch.qty || 0),
        0,
      );
      const totalReceive = Number(item.receiveQty);
      let remaining = totalReceive;

      // Split proportional to each batch's share of the dispatched total —
      // this defaults to giving each batch exactly its own dispatchedQty
      // in the common full-receipt case (totalReceive === totalDispatched),
      // and prorates cleanly for partial/over receipts. The last batch
      // absorbs any rounding remainder so the split sums exactly.
      return item.batchBreakdown.map((batch, index) => {
        const isLast = index === item.batchBreakdown.length - 1;
        const rawShare = totalDispatched > 0
          ? (Number(batch.qty || 0) / totalDispatched) * totalReceive
          : 0;
        const share = isLast
          ? remaining
          : Math.round(rawShare * 10000) / 10000;
        remaining -= share;

        return {
          productId,
          transferItemId: batch.id,
          transferQty: Number(batch.qty || 0),
          receiveQty: share,
          deviationQty: share - Number(batch.qty || 0),
          unitCost,
          totalCost: share * unitCost,
          batchNo: batch.batchNo || null,
          lotNo: batch.lotNo || null,
        };
      });
    }

    const validItems = items
      .filter((item) => item.productId && Number(item.receiveQty) >= 0)
      .flatMap(expandLine);

    if (validItems.length === 0) {
      toast.error("Add at least one receive line with product and quantity.");
      return;
    }

    // Receiving more than was dispatched is allowed, but the user has to
    // confirm it first. Compare per displayed line (merged batches included).
    if (acknowledgeExcess !== true) {
      const excessLines = items
        .filter((item) => item.productId)
        .map((item) => {
          const dispatched = Number(item.transferQty || 0);
          const received = Number(item.receiveQty || 0);
          const product = productOptions.find(
            (option) => String(option.value) === String(item.productId),
          );
          return {
            key: item.key ?? item.productId,
            name: product?.label || `Product #${item.productId}`,
            dispatched,
            received,
            excess: received - dispatched,
          };
        })
        .filter((line) => line.excess > 0.0001);

      if (excessLines.length > 0) {
        setExcessConfirm(excessLines);
        return;
      }
    }

    setSaving(true);
    setError("");

    try {
      const payload = {
        transferId: Number(form.transferId),
        receiveStore: Number(form.receiveSectorId),   // was receiveSectorId
        receiveHead: Number(user.id),                  // was receivedBy
        invoiceDate: form.invoiceDate,
        unloadBy: form.unloadBy ? Number(form.unloadBy) : null,
        labourId: isOutsideLabourSelected && form.labourId
          ? Number(form.labourId)
          : null,
        labourBill: isOutsideLabourSelected ? Number(form.labourBill) : 0,
        isLabourBill: isOutsideLabourSelected
          ? Boolean(form.isLabourBill)
          : false,
        billingHead: form.billingHead ? Number(form.billingHead) : null,
        remark: form.remarks || null,                  // was remarks
        details: validItems,
        acknowledgeExcess: acknowledgeExcess === true,
      };

      if (isEditMode) {
        await stockReceiveService.update(id, payload);
      } else {
        await stockReceiveService.create(payload);
      }
      toast.success(
        isEditMode
          ? "Stock receive updated successfully."
          : "Stock receive created successfully.",
      );

      prefetchNavigate("/stock-receives", {
        source: "save-stock-receive",
      });
    } catch (saveError) {
      // Backend found excess the form couldn't see (e.g. qty already
      // received against this transfer item) — ask the user the same way.
      const excessMessage = saveError?.response?.data?.errors?.excess_receive?.[0];
      if (excessMessage && acknowledgeExcess !== true) {
        setExcessConfirm([{ backendMessage: excessMessage }]);
        return;
      }

      const message = stockReceiveService.getErrorMessage(
        saveError,
        `Unable to ${isEditMode ? "update" : "create"} the stock receive.`,
      );
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  function handleReset() {
    if (isEditMode) {
      setError("");
      navigate(0);
      return;
    }

    setForm(getInitialFormState());
    setItems([createStockReceiveItem()]);
    setSourceStock([]);
    setExpandedDestinationBatches({});
    setError("");
  }

  if (!canSubmit) {
    return (
      <ScmAccessScopeNotice
        title={`Stock receive ${isEditMode ? "update" : "create"} not allowed`}
        message={`This account does not have stock-receive ${isEditMode ? "update" : "create"} permission, so the receive form is unavailable.`}
      />
    );
  }

  if (loading) {
    return (
      <div className="space-y-4 pb-24">
        <div className="h-12 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-700" />
        <div className="h-28 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-700" />
        <div className="h-[520px] animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-700" />
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-28">
      <ScmPageHeader
        title={isEditMode ? "Update Stock Receive" : "Create Stock Receive"}
        subtitle="Match transfer dispatch items, record actual receipts, track deviations, and complete warehouse movements."
        backLink="/stock-receives"
      />

      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
          <Icon
            icon="heroicons:exclamation-triangle"
            className="mt-0.5 shrink-0 text-base"
          />
          <span>{error}</span>
        </div>
      )}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SourceTransferCard
          value={transferName}
          note={transferDetails}
          info={transferInfo}
          className="sm:col-span-4 xl:row-span-4"
        />
        {/* <SummaryCard
          label="Destination sector"
          value={receiveSectorName}
          note="Stock will be credited to this receiving sector."
          tone="cyan"
          className="sm:col-span-2"
        />
        <SummaryCard
          label="Receive lines"
          value={validItemCount}
          note="Only lines with product and receive quantity count."
          tone="emerald"
        />
        <SummaryCard
          label="Receive qty"
          value={formatQty(totalReceiveQty)}
          note={`Deviation: ${formatQty(totalDeviationQty)} units`}
          tone={Math.abs(totalDeviationQty) > 0 ? "amber" : "slate"}
        /> */}
      </section>

      <div className="grid gap-5 xl:grid-cols-[380px_1fr]">
        <div className="space-y-5">
          <ScmDetailSection
            title="Receive settings"
            subtitle="Link to source transfer dispatch and configure receiving sector with invoice details."
            onSync={syncContextSection}
            syncing={contextSyncing}
            syncDisabled={contextSyncing || saving}
            syncLabel="Refresh receive context"
          >
            <div className="space-y-4">
              <FieldGroup label="Receive sector" required>
                <SearchableSelect
                  options={receiveSectorOptions}
                  value={form.receiveSectorId}
                  onChange={(event) =>
                    setFormValue("receiveSectorId", event.target.value)
                  }
                  placeholder="Select destination sector"
                />
              </FieldGroup>

              <FieldGroup label="Source transfer" required>
                <SearchableSelect
                  options={transferOptions}
                  value={form.transferId}
                  onChange={(event) =>
                    setFormValue("transferId", event.target.value)
                  }
                  placeholder={
                    form.receiveSectorId
                      ? "Select transfer dispatched to this sector"
                      : "Select a receive sector first"
                  }
                  disabled={!form.receiveSectorId}
                />
                {form.receiveSectorId && (
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Only transfers dispatched to this sector that are still
                    awaiting receipt are listed.
                  </p>
                )}
                {openReceiveHints.length > 0 && (
                  <div className="mt-2 space-y-1">
                    {openReceiveHints.map((hint) => (
                      <p
                        key={hint.transferId}
                        className="text-xs text-amber-600 dark:text-amber-400"
                      >
                        {hint.transferNo} already has a receive in progress —{" "}
                        <Link
                          to={`/stock-receive-update/${hint.receiveId}`}
                          className="font-medium underline"
                        >
                          Open {hint.receiveNo || `receive #${hint.receiveId}`}
                        </Link>
                      </p>
                    ))}
                  </div>
                )}
              </FieldGroup>

              <div className="grid gap-4 sm:grid-cols-2">
                {isEditMode && form.invoiceNo && (
                  <FieldGroup label="Invoice no">
                    <div className={READ_ONLY_CLASS}>{form.invoiceNo}</div>
                  </FieldGroup>
                )}

                <FieldGroup label="Receive date" required>
                  <DatePicker
                    id="invoice_date"
                    value={form.invoiceDate || ""}
                    placeholder="DD/MM/YYYY"
                    onChange={(dateStr) => setFormValue("invoiceDate", dateStr)}
                    className={FORM_CONTROL_CLASS}
                  />
                </FieldGroup>
              </div>

              <div className="grid gap-4 sm:grid-cols-1 xl:grid-cols-1">
                <FieldGroup label="Unload by">
                  <SearchableSelect
                  name="unloadBy"
                    options={unloadByGroupOptions}
                    onChange={(e) => {
                      const nextUnloadBy = e.target.value;

                      setForm((prev) => ({
                        ...prev,
                        unloadBy: nextUnloadBy,
                        // Labour ID / Labour Bill only apply to Outside
                        // Labour — clear them when switching away so a
                        // stale value can't be submitted silently.
                        ...(isOutsideLabourUnload(nextUnloadBy)
                          ? {}
                          : { labourId: "", labourBill: "0", isLabourBill: false }),
                      }));
                    }}
                    value={form.unloadBy ? String(form.unloadBy): ""}
                    placeholder="Select unload by"
                  />
                </FieldGroup>

                {isOutsideLabourSelected && (
                  <FieldGroup label="Labour ID">
                    <SearchableSelect
                      options={labourIdOptions}
                      value={form.labourId}
                      onChange={(event) =>
                        setFormValue("labourId", event.target.value)
                      }
                      placeholder="Select labour"
                    />
                  </FieldGroup>
                )}
              </div>
              {isOutsideLabourSelected && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <FieldGroup label="Labour bill">
                    <input
                      type="number"
                      step="0.01"
                      value={form.labourBill}
                      onChange={(event) =>
                        setFormValue("labourBill", event.target.value)
                      }
                      className={FORM_CONTROL_CLASS}
                    />
                  </FieldGroup>

                  <div className="flex items-center pt-2">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={form.isLabourBill}
                        onChange={(event) =>
                          setFormValue("isLabourBill", event.target.checked)
                        }
                        className="h-4 w-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        Bill to contractor
                      </span>
                    </label>
                  </div>
                </div>
              )}

              <FieldGroup label="Billing head">
                <SearchableSelect
                  options={billingHeadOptions}
                  value={form.billingHead}
                  onChange={(event) =>
                    setFormValue("billingHead", event.target.value)
                  }
                  placeholder="Select billing head"
                />
              </FieldGroup>

              <FieldGroup label="Remarks">
                <textarea
                  value={form.remarks}
                  onChange={(event) =>
                    setFormValue("remarks", event.target.value)
                  }
                  className={TEXTAREA_CLASS}
                  placeholder="Delivery conditions, damages, or special notes..."
                />
              </FieldGroup>
            </div>
          </ScmDetailSection>

         
        </div>

        <ScmDetailSection
          title="Receive lines"
          subtitle="Record actual quantities received against dispatched amounts with automatic deviation calculation."
          onSync={syncLinesSection}
          syncing={linesSyncing}
          syncDisabled={linesSyncing || saving}
          syncLabel="Refresh receive lines"
        >
          <div className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-100">
            Receive quantities auto-calculate deviation from transfer dispatch and show live destination stock status.
          </div>

          {/* SCROLLABLE SPREADSHEET CONTAINER FOR HUGE DATA MOVEMENTS */}
          <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900/40 overflow-hidden">
            <div className="max-h-[550px] overflow-y-auto overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs min-w-[800px]">
                <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 shadow-[0_1px_0_0_rgba(226,232,240,0.8)] dark:shadow-[0_1px_0_0_rgba(51,65,85,0.8)]">
                  <tr>
                    <th className="p-3 text-slate-600 dark:text-slate-300 font-semibold w-[220px]">Product</th>
                    <th className="p-3 text-slate-600 dark:text-slate-300 font-semibold w-[120px]">Destination Stock</th>
                    <th className="p-3 text-slate-600 dark:text-slate-300 font-semibold w-[100px]">Dispatched Qty</th>
                    <th className="p-3 text-slate-600 dark:text-slate-300 font-semibold w-[85px]">Receive Qty</th>
                    <th className="p-3 text-slate-600 dark:text-slate-300 font-semibold w-[100px]">Deviation</th>
                    <th className="p-3 text-slate-600 dark:text-slate-300 font-semibold w-[130px]">Unit Cost</th>
                    <th className="p-3 text-center w-12"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {items.map((item, index) => {
                    const selectedStock = sourceStockByProductId[String(item.productId)];
                    const transferQty = Number(item.transferQty || 0);
                    const receiveQty = Number(item.receiveQty || 0);
                    const deviationQty = Number(item.deviationQty || 0);
                    const significantDeviation = Math.abs(deviationQty) > 0.01;

                    return (
                      <tr 
                        key={item.clientKey} 
                        className={`hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors ${significantDeviation ? "bg-amber-50/20 dark:bg-amber-500/5" : ""}`}
                      >
                        {/* PRODUCT CELL */}
                        <td className="p-2.5">
                          <SearchableSelect
                            options={productOptions}
                            value={item.productId}
                            formatOptionLabel={renderProductOptionLabel}
                            onChange={(event) => {
                              const productId = event.target.value;
                              const selectedProduct = productOptions.find(
                                (p) => String(p.value) === String(productId),
                              );
                              updateLine(index, "productId", productId);
                              if (selectedProduct) {
                                updateLine(index, "uom", selectedProduct.unit || "pcs");
                              }
                            }}
                            placeholder="Select product"
                          />

                          {/* COMPACT BATCH & LOT PAIR — moved below product.
                              Only rendered when a value already exists (e.g.
                              inherited from the dispatch), shown as plain
                              read-only text (same muted style as "units On
                              Hand"). Nothing is shown when empty — no manual
                              entry here. */}
                          {/* {(item.batchNo || item.lotNo) && (
                            <div className="mt-1.5 flex items-center gap-2 px-1">
                              {item.batchNo && (
                                <span
                                  className="truncate text-[10px] font-medium text-slate-400"
                                  title={`Batch: ${item.batchNo}`}
                                >
                                  Batch:{" "}
                                  <span className="font-mono text-slate-600 dark:text-slate-300">
                                    {item.batchNo}
                                  </span>
                                </span>
                              )}
                              {item.lotNo && (
                                <span
                                  className="truncate text-[10px] font-medium text-slate-400"
                                  title={`Lot: ${item.lotNo}`}
                                >
                                  Lot:{" "}
                                  <span className="font-mono text-slate-600 dark:text-slate-300">
                                    {item.lotNo}
                                  </span>
                                </span>
                              )}
                            </div>
                          )} */}

                          {item.batchCount > 1 ? (
                            <div className="mt-1.5 px-1">
                              <span
                                className="truncate text-[10px] font-medium text-amber-600 dark:text-amber-400"
                                title={item.batchBreakdown
                                  ?.map((b) => `${b.batchNo || "—"}: ${b.qty}`)
                                  .join(", ")}
                              >
                                From {item.batchCount} batches
                              </span>
                            </div>
                          ) : (
                            (item.batchNo || item.lotNo) && (
                              <div className="mt-1.5 flex items-center gap-2 px-1">
                                {item.batchNo && (
                                  <span
                                    className="truncate text-[10px] font-medium text-slate-400"
                                    title={`Batch: ${item.batchNo}`}
                                  >
                                    Batch:{" "}
                                    <span className="font-mono text-slate-600 dark:text-slate-300">
                                      {item.batchNo}
                                    </span>
                                  </span>
                                )}
                                {item.lotNo && (
                                  <span
                                    className="truncate text-[10px] font-medium text-slate-400"
                                    title={`Lot: ${item.lotNo}`}
                                  >
                                    Lot:{" "}
                                    <span className="font-mono text-slate-600 dark:text-slate-300">
                                      {item.lotNo}
                                    </span>
                                  </span>
                                )}
                              </div>
                            )
                          )}
                          <TransferSerialReadOnly
                            serials={item.serialNumbers || []}
                            breakdown={item.batchBreakdown || []}
                          />
                        </td>

                        {/* LIVE STOCK SNAPSHOT CELL (Mirrors StockIssueForm concept) */}
                        <td className="p-2.5">
                          {item.productId ? (
                            <div className="flex flex-col px-1">
                              <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
                                {selectedStock ? formatQty(selectedStock.availableQty) : "0"}
                              </span>
                              <span className="text-[10px] text-slate-400 font-medium truncate">
                                {item.uom || "units"} On Hand
                              </span>
                            </div>
                          ) : (
                            <span className="text-slate-400 text-[11px] italic px-1">No item</span>
                          )}
                        </td>

                        {/* DISPATCHED QTY */}
                        <td className="p-2.5">
                          <div className="h-[30px] flex items-center justify-end font-mono text-right font-medium text-slate-600 dark:text-slate-400 bg-slate-50/60 dark:bg-slate-900/40 rounded px-2 border border-transparent">
                            {formatQty(transferQty)}
                          </div>
                        </td>

                        {/* RECEIVE QTY INPUT */}
                        <td className="p-2.5">
                          <input
                            type="number"
                            min="0"
                            step="0.0001"
                            value={item.receiveQty}
                            onChange={(event) =>
                              updateLine(index, "receiveQty", event.target.value)
                            }
                            className={`${FORM_CONTROL_CLASS} text-right font-mono font-semibold text-emerald-600 ${significantDeviation ? "border-amber-400 bg-amber-50/50 dark:bg-amber-900/10 focus:border-amber-500" : ""}`}
                          />
                        </td>

                        {/* LIVE DEVIATION */}
                        <td className="p-2.5">
                          <div
                            className={`h-[30px] flex items-center justify-end font-mono text-right font-bold rounded px-2 border ${
                              significantDeviation 
                                ? "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-400" 
                                : "border-transparent bg-slate-50/60 dark:bg-slate-900/40 text-slate-500"
                            }`}
                          >
                            {deviationQty > 0 ? "+" : ""}{formatQty(deviationQty)}
                          </div>
                        </td>

                        {/* UNIT COST */}
                        <td className="p-2.5">
                          <input
                            type="number"
                            step="0.01"
                            value={item.unitCost}
                            onChange={(event) =>
                              updateLine(index, "unitCost", event.target.value)
                            }
                            className={`${FORM_CONTROL_CLASS} text-right font-mono`}
                          />
                        </td>

                        {/* ACTIONS */}
                        <td className="p-2.5 text-center">
                          <button
                            type="button"
                            disabled={items.length <= 1}
                            onClick={() =>
                              setItems((current) =>
                                current.filter((entry) => entry.clientKey !== item.clientKey)
                              )
                            }
                            className="text-slate-400 hover:text-rose-500 disabled:opacity-30 disabled:hover:text-slate-400 transition-colors p-1"
                            title="Remove Line"
                          >
                            <Icon icon="heroicons:trash" className="text-base" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mt-3.5">
            <button
              type="button"
              onClick={() => appendLine()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300"
            >
              <Icon icon="heroicons:plus-circle" className="text-sm" />
              Add Receive Line
            </button>
          </div>
        </ScmDetailSection>
      </div>

      {/* STICKY BOTTOM ACTION FOOTER BAR */}
      <div className="sticky bottom-0 z-20 rounded-2xl border border-slate-200/80 bg-white/95 px-5 py-3.5 shadow-[0_-8px_32px_-8px_rgba(15,23,42,0.15)] backdrop-blur-sm dark:border-slate-700/60 dark:bg-slate-900/95">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
              <Icon
                icon="heroicons:clipboard-document-list"
                className="text-base text-emerald-500"
              />
              <span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {validItemCount}
                </span>{" "}
                active line{validItemCount !== 1 ? "s" : ""}
              </span>
            </div>
            <div className="hidden h-4 w-px bg-slate-200 dark:bg-slate-700 sm:block" />
            <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
              <Icon
                icon="heroicons:scale"
                className="text-sm text-emerald-500"
              />
              <span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                  {formatQty(totalReceiveQty)}
                </span>{" "}
                received
              </span>
            </div>
            <div className="hidden h-4 w-px bg-slate-200 dark:bg-slate-700 xl:block" />
            <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 xl:block">
              <Icon
                icon="heroicons:exclamation-triangle"
                className={`text-sm ${Math.abs(totalDeviationQty) > 0.01 ? "text-amber-500" : "text-slate-400"}`}
              />
              <span>
                <span
                  className={`font-bold ${Math.abs(totalDeviationQty) > 0.01 ? "text-amber-600 dark:text-amber-400" : "text-slate-500"}`}
                >
                  {formatQty(totalDeviationQty)}
                </span>{" "}
                deviation
              </span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <ScmActionButton
              label="Cancel"
              variant="secondary"
              onClick={() =>
                prefetchNavigate("/stock-receives", { source: "action-button" })
              }
              disabled={saving}
            />
            <ScmActionButton
              icon="heroicons:arrow-path"
              label="Reset"
              variant="danger"
              onClick={handleReset}
              disabled={saving}
            />
            <ScmActionButton
              icon="heroicons:check"
              label={
                saving
                  ? "Saving..."
                  : isEditMode
                    ? "Update Receive"
                    : "Save Receive"
              }
              variant="primary"
              onClick={() => handleSubmit()}
              disabled={!canSubmit || saving}
            />
          </div>
        </div>
      </div>

      {excessConfirm && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white p-5 shadow-xl dark:bg-slate-900">
            <div className="flex items-center gap-2 text-amber-600">
              <Icon icon="heroicons:exclamation-triangle" className="h-6 w-6" />
              <h3 className="text-base font-semibold">
                Receiving more than transferred
              </h3>
            </div>

            <div className="mt-3 space-y-2 text-sm text-slate-700 dark:text-slate-200">
              {excessConfirm.map((line, index) =>
                line.backendMessage ? (
                  <p key={index}>{line.backendMessage}</p>
                ) : (
                  <p key={line.key ?? index}>
                    <span className="font-semibold">{line.name}</span>: dispatched{" "}
                    {formatQty(line.dispatched)}, receiving{" "}
                    {formatQty(line.received)} —{" "}
                    <span className="font-semibold text-amber-600">
                      {formatQty(line.excess)} more
                    </span>{" "}
                    than transferred.
                  </p>
                ),
              )}
              <p className="pt-1 font-medium">Do you want to receive all?</p>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                className="rounded border border-slate-300 px-4 py-1.5 text-sm dark:border-slate-600"
                onClick={() => setExcessConfirm(null)}
              >
                No, let me edit
              </button>
              <button
                type="button"
                className="rounded bg-green-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-green-700"
                onClick={() => {
                  setExcessConfirm(null);
                  handleSubmit(true);
                }}
              >
                Yes, receive all
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}