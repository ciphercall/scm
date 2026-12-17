import React, { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import Icon from "@/components/ui/Icon";
import { ScmAccessScopeNotice, ScmActionButton, ScmPageHeader, ScmStatusBadge } from "@/components/scm";
import { ScmDetailItem, ScmDetailSection } from "@/components/scm/ScmDetailParts";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import ProductionOutputService from "@/services/ProductionOutputService";
import WorkOrderService from "@/services/WorkOrderService";
import SalesService from "@/services/SalesService";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";

const productionOutputService = new ProductionOutputService();
const workOrderService = new WorkOrderService();
const salesService = new SalesService();

/* ----------------------------- helpers ----------------------------- */

const num = (value) => Number(value) || 0;

const isBlank = (value) => value === undefined || value === null || value === "";

/** First non-blank value among the given keys (handles mapped + raw API field names). */
const pick = (obj, ...keys) => {
  for (const key of keys) {
    if (!isBlank(obj?.[key])) return obj[key];
  }
  return undefined;
};

const dash = (value) => (isBlank(value) ? "-" : value);

const fmtQty = (value) => num(value).toLocaleString(undefined, { maximumFractionDigits: 4 });

const fmtMoney = (value) =>
  `৳${num(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const fmtDate = (value) => {
  if (isBlank(value)) return "-";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString();
};

const fmtDateTime = (value) => {
  if (isBlank(value)) return "-";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
};

const yesNo = (value) => (value === undefined || value === null ? "-" : value ? "Yes" : "No");

/** Accepts a user object ({name, username}), a plain name string, or an id. */
const userLabel = (value, fallbackName) => {
  if (!isBlank(fallbackName)) return fallbackName;
  if (isBlank(value)) return "-";
  if (typeof value === "object") return value.name || value.username || (value.id ? `User #${value.id}` : "-");
  return /^\d+$/.test(String(value)) ? `User #${value}` : String(value);
};

const MOVEMENT_REASON_LABELS = {
  release_fund: "Issued to work order",
  issue_plan: "Issue plan",
  top_up: "Top-up",
  consume_output: "Consumed by output",
  consume_finalize: "Consumed at completion",
  return_to_sector: "Returned to sector",
};

const MOVEMENT_FILTERS = [
  { value: "key", label: "Key movements" },
  { value: "output", label: "This output" },
  { value: "topup", label: "Top-ups" },
  { value: "returns", label: "Returns" },
  { value: "all", label: "All" },
];

const cellBase = "px-3 py-2 text-sm text-slate-700 dark:text-slate-200";

/** Small local table so we can right-align numbers, highlight rows and add a totals row. */
function DataTable({ columns, rows, footer, emptyText = "No data." }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400">
            {columns.map((column) => (
              <th key={column.label} className={`px-3 py-2 font-semibold ${column.align === "right" ? "text-right" : "text-left"}`}>
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-3 py-6 text-center text-sm text-slate-500">{emptyText}</td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={row.key} className={`border-b border-slate-100 last:border-0 dark:border-slate-800 ${row.className || ""}`}>
                {row.cells.map((cell, index) => (
                  <td key={`${row.key}-${index}`} className={`${cellBase} ${columns[index]?.align === "right" ? "text-right tabular-nums" : ""}`}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
        {footer && (
          <tfoot>
            <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold dark:border-slate-700 dark:bg-slate-800/60">
              {footer.map((cell, index) => (
                <td key={`foot-${index}`} className={`${cellBase} ${columns[index]?.align === "right" ? "text-right tabular-nums" : ""}`}>
                  {cell}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

function Pill({ tone = "amber", children }) {
  const tones = {
    amber: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200",
    rose: "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200",
    emerald: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200",
    slate: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
  };
  return <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${tones[tone]}`}>{children}</span>;
}

/* ----------------------------- page ----------------------------- */

export default function ProductionOutputDetails() {
  const { id } = useParams();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const [record, setRecord] = useState(null);
  const [workOrder, setWorkOrder] = useState(null);
  const [labourMap, setLabourMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionLoading, setActionLoading] = useState(false);
  const [recordSyncing, setRecordSyncing] = useState(false);
  const [sourceSyncing, setSourceSyncing] = useState(false);
  const [movementFilter, setMovementFilter] = useState("key");
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender([permissions.productionOutput.read], user?.permissions || []);
  /** Backend maps reverse to `production_output.update` (no separate reverse permission). */
  const canReverseOutput = authorizationService.canRender([permissions.productionOutput.update], user?.permissions || []);
  const canPrint = authorizationService.canRender([permissions.productionOutput.print], user?.permissions || []);
  // Same permission as ProductionOutputIndex / ProductionOutputForm.
  const canViewSecretName = authorizationService.canRender([permissions.productionOutput.viewSecretName], user?.permissions || []);
  // On by default for permitted users; users without viewSecretName still only see the secretCode.
  const [revealSecretNames, setRevealSecretNames] = useState(true);
  // "name" = material A → Z (default), "desc" = highest required qty first, "asc" = lowest first.
  const [qtySortOrder, setQtySortOrder] = useState("name");

  // Same rules as ProductionOutputIndex / ProductionOutputForm.
  const resolveProductName = (product, fallbackName) => {
    if (!product?.isSecretCode) {
      return fallbackName || product?.productName || "Unknown Product";
    }
    if (canViewSecretName && revealSecretNames) {
      return product?.productName || fallbackName || "Unknown Product";
    }
    return product?.secretCode || "Secret-coded product";
  };

  // Sorts by the name actually shown (secret-coded products sort by their secretCode while masked).
  const sortByRequiredQty = (list = []) => {
    const sortName = (item) => resolveProductName(item.product, item.product?.productName || item.productName);
    const byName = (a, b) => sortName(a).localeCompare(sortName(b), undefined, { numeric: true, sensitivity: "base" });
    return [...list].sort((a, b) => {
      if (qtySortOrder === "name") return byName(a, b);
      const diff = (Number(a.requiredQty) || 0) - (Number(b.requiredQty) || 0);
      // Equal quantities fall back to A → Z so the order stays stable.
      return diff === 0 ? byName(a, b) : qtySortOrder === "desc" ? -diff : diff;
    });
  };

  const renderMaterialName = (item) => {
    const isSecret = !!item.product?.isSecretCode;
    const isRevealed = isSecret && canViewSecretName && revealSecretNames;
    const displayName = resolveProductName(item.product, item.product?.productName || item.productName);
    return (
      <span className="inline-flex flex-wrap items-center gap-1.5">
        {isSecret && (
          <Icon
            icon={isRevealed ? "heroicons:lock-open" : "heroicons:lock-closed"}
            width={13}
            className={isRevealed ? "text-emerald-500" : "text-amber-500"}
            title={isRevealed ? "Real name revealed" : "Secret-coded product"}
          />
        )}
        {displayName}
        {item.isExtraItem && <Pill>Extra</Pill>}
      </span>
    );
  };

  useEffect(() => {
    if (!canRead) {
      setLoading(false);
      return;
    }

    let active = true;

    async function loadRecord() {
      setLoading(true);
      setError("");

      try {
        const nextRecord = await productionOutputService.getOne(id);

        if (active) {
          setRecord(nextRecord);
          setWorkOrder(null);
        }
      } catch (loadError) {
        if (active) {
          setError(productionOutputService.getErrorMessage(loadError, "Failed to load production output details."));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadRecord();

    return () => {
      active = false;
    };
  }, [canRead, id]);

  useEffect(() => {
    if (!record?.workOrderId) {
      setWorkOrder(null);
      return undefined;
    }

    let active = true;

    async function loadWorkOrder() {
      try {
        const nextWorkOrder = await workOrderService.getOne(record.workOrderId);

        if (active) {
          setWorkOrder(nextWorkOrder);
        }
      } catch {
        if (active) {
          setWorkOrder(null);
        }
      }
    }

    loadWorkOrder();

    return () => {
      active = false;
    };
  }, [record?.workOrderId]);

  // Labour names (outputs only store labourId) — same source as ProductionOutputIndex.
  useEffect(() => {
    if (!canRead) return undefined;
    let active = true;
    salesService
      .getLabourInfoList()
      .then((items) => {
        if (!active) return;
        const map = {};
        (items || []).forEach((labour) => {
          map[String(labour.id)] = labour.labourName || labour.label || `Labour #${labour.id}`;
        });
        setLabourMap(map);
      })
      .catch(() => {
        // names are a nicety; falls back to "Labour #id"
      });
    return () => {
      active = false;
    };
  }, [canRead]);

  /* ---- derived data (kept above the early returns so hook order is stable) ---- */

  // Prefer the freshly loaded work order (has local stocks + movements); fall back to the one embedded in the output.
  const wo = workOrder || record?.work_order || record?.workOrder || null;
  const woItems = wo?.items;
  const woLocalStocks = wo?.local_stocks || wo?.localStocks;

  const allMovements = useMemo(() => {
    return (woLocalStocks || [])
      .flatMap((stock) => (stock.movements || []).map((movement) => ({ ...movement, product: stock.product })))
      .sort((a, b) => {
        const timeDiff = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        return timeDiff || num(a.id) - num(b.id);
      });
  }, [woLocalStocks]);

  // Per-material rollup of top-ups, returns and what *this* output consumed.
  const movementTotals = useMemo(() => {
    const totals = {};
    allMovements.forEach((movement) => {
      const key = String(movement.productId);
      if (!totals[key]) totals[key] = { topUp: 0, topUpValue: 0, returned: 0, thisOutput: 0, finalize: 0 };
      const qty = num(movement.qty);
      const value = qty * num(movement.unitCost);
      if (movement.reason === "top_up") {
        totals[key].topUp += qty;
        totals[key].topUpValue += value;
      } else if (movement.reason === "return_to_sector") {
        totals[key].returned += qty;
      } else if (movement.reason === "consume_output" && String(movement.productionOutputId) === String(record?.id)) {
        totals[key].thisOutput += qty;
      } else if (movement.reason === "consume_finalize") {
        totals[key].finalize += qty;
      }
    });
    return totals;
  }, [allMovements, record?.id]);

  const visibleMovements = useMemo(() => {
    return allMovements.filter((movement) => {
      switch (movementFilter) {
        case "output":
          return String(movement.productionOutputId) === String(record?.id);
        case "topup":
          return movement.reason === "top_up";
        case "returns":
          return movement.reason === "return_to_sector";
        case "all":
          return true;
        default:
          return movement.reason !== "issue_plan";
      }
    });
  }, [allMovements, movementFilter, record?.id]);

  if (!canRead) {
    return <ScmAccessScopeNotice title="Production output access required" message="This account does not have production-output read permission, so the output detail screen is hidden." />;
  }

  if (loading) {
    return <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">Loading production output...</div>;
  }

  if (error && !record) {
    return <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-6 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">{error}</div>;
  }

  if (!record) {
    return <div className="py-20 text-center text-slate-500">Production output not found.</div>;
  }

  /* ---- field resolution (works with mapped or raw API field names) ---- */

  const outputCode = pick(record, "code", "outputNo");
  const workOrderCode = pick(record, "workOrderCode") || wo?.workOrderNo;
  const goodQty = num(pick(record, "goodQty"));
  const rejectQty = num(pick(record, "rejectQty"));
  const reworkQty = num(pick(record, "reworkQty"));
  const totalQty = num(pick(record, "quantity", "actualQty", "totalQty")) || goodQty + rejectQty + reworkQty;
  const plannedQty = num(pick(record, "plannedQty") ?? wo?.plannedQty);
  const uomName = pick(record, "uomName", "uom") || record.unit?.name || wo?.uom || "";
  const yieldPct = plannedQty ? Math.round((goodQty / plannedQty) * 100) : 0;
  const unitCost = num(pick(record, "unitCost"));
  const totalCost = num(pick(record, "totalCost"));
  const calculatedUnitCost = goodQty ? totalCost / goodQty : 0;
  const baseGoodQty = num(pick(record, "baseGoodQty")) || goodQty;
  const labourCostPerUnit = num(pick(record, "labourCost"));
  const labourBill = labourCostPerUnit * baseGoodQty;
  const labourId = pick(record, "labourId");
  const labourName = labourId ? labourMap[String(labourId)] || `Labour #${labourId}` : "-";
  const materialCost = !isBlank(wo?.actualMaterialCost) ? num(wo.actualMaterialCost) : 0;
  const overheadCost = num(wo?.actualOverheadCost);
  const finishedProductName = resolveProductName(
    record.product,
    record.product?.productName || record.productName || record.product?.name || "",
  );

  const sortedWorkOrderItems = sortByRequiredQty(woItems || []);
  const extraItems = sortedWorkOrderItems.filter((item) => item.isExtraItem);
  const itemsCostTotal = sortedWorkOrderItems.reduce((sum, item) => sum + num(item.totalCost), 0);

  const topUpRows = Object.entries(movementTotals).filter(([, totals]) => totals.topUp > 0);
  const topUpValueTotal = topUpRows.reduce((sum, [, totals]) => sum + totals.topUpValue, 0);
  const topUpNames = topUpRows
    .map(([productId, totals]) => {
      const item = sortedWorkOrderItems.find((entry) => String(entry.productId) === productId);
      const product = item?.product || allMovements.find((movement) => String(movement.productId) === productId)?.product;
      return `${resolveProductName(product, product?.productName)} (+${fmtQty(totals.topUp)})`;
    })
    .join(", ");

  const costComparison = [
    { key: "material", label: "Material", estimated: wo?.estimatedMaterialCost, actual: wo?.actualMaterialCost },
    { key: "labour", label: "Labour", estimated: wo?.estimatedLaborCost, actual: wo?.actualLaborCost },
    { key: "overhead", label: "Overhead", estimated: wo?.estimatedOverheadCost, actual: wo?.actualOverheadCost },
    { key: "total", label: "Total", estimated: wo?.totalEstimatedCost, actual: wo?.totalActualCost, bold: true },
  ];

  async function refreshOutputRecord() {
    const nextRecord = await productionOutputService.getOne(id);
    setRecord(nextRecord);
    return nextRecord;
  }

  async function refreshSourceWorkOrder(workOrderId = record?.workOrderId) {
    if (!workOrderId) {
      setWorkOrder(null);
      return null;
    }

    const nextWorkOrder = await workOrderService.getOne(workOrderId);
    setWorkOrder(nextWorkOrder);
    return nextWorkOrder;
  }

  async function syncOutputSummarySection() {
    setRecordSyncing(true);
    setError("");

    try {
      await refreshOutputRecord();
    } catch (loadError) {
      const message = productionOutputService.getErrorMessage(loadError, "Failed to refresh production output details.");
      setError(message);
      toast.error(message);
    } finally {
      setRecordSyncing(false);
    }
  }

  async function syncSourceMaterialSection() {
    setSourceSyncing(true);
    setError("");

    try {
      await refreshSourceWorkOrder();
    } catch (loadError) {
      const message = productionOutputService.getErrorMessage(loadError, "Failed to refresh source material details.");
      setError(message);
      toast.error(message);
    } finally {
      setSourceSyncing(false);
    }
  }

  async function handleReverse() {
    if (!canReverseOutput || !record?.id || record.status === "reversed") {
      return;
    }

    setActionLoading(true);
    try {
      const nextRecord = await productionOutputService.reverse(record.id, "Reversed from production output detail screen");
      setRecord(nextRecord);
      toast.success("Production output reversed successfully.");
    } catch (actionError) {
      toast.error(productionOutputService.getErrorMessage(actionError, "Failed to reverse production output."));
    } finally {
      setActionLoading(false);
    }
  }

  const sectorName = (mappedName, relation) => mappedName || relation?.name || "-";
  const productionSector = sectorName(record.sectorName, record.sector);
  const destinationSector = sectorName(
    record.destinationSectorName,
    record.destination_sector || record.destinationSector,
  ) !== "-"
    ? sectorName(record.destinationSectorName, record.destination_sector || record.destinationSector)
    : productionSector;

  return (
    <div>
      <ScmPageHeader title={outputCode} subtitle="Production output detail" backLink="/production-output">
        {canViewSecretName && (
          <ScmActionButton
            icon={revealSecretNames ? "heroicons:eye-slash" : "heroicons:eye"}
            label={revealSecretNames ? "Hide Secret Names" : "Reveal Secret Names"}
            variant="warning"
            onClick={() => setRevealSecretNames((prev) => !prev)}
          />
        )}
        {canReverseOutput && record.status !== "reversed" && (
          <ScmActionButton
            icon="heroicons:arrow-path"
            label={actionLoading ? "Reversing..." : "Reverse output"}
            variant="warning"
            onClick={handleReverse}
            disabled={actionLoading}
            title="Requires production_output.update permission (API-enforced)."
          />
        )}
        {canPrint && <ScmActionButton icon="heroicons:printer" label="Print" variant="secondary" onClick={() => window.print()} />}
      </ScmPageHeader>
      {error && <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">{error}</div>}

      {topUpRows.length > 0 && (
        <div className="mb-6 flex gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-100">
          <Icon icon="heroicons:exclamation-triangle" width={20} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">Top-up material was added to this work order</p>
            <p className="mt-1">
              {topUpNames}. Top-ups are worth {fmtMoney(topUpValueTotal)} in total
              {goodQty ? ` (${fmtMoney(topUpValueTotal / goodQty)} per ${uomName || "unit"} of good output)` : ""} and are counted in the consumed quantity and unit cost below.
              Check the stock movements section to confirm the top-up quantity matches what was actually used.
            </p>
          </div>
        </div>
      )}

      {/* ------------------------------ Output summary ------------------------------ */}
      <ScmDetailSection title="Output summary" className="mb-6" onSync={syncOutputSummarySection} syncing={recordSyncing} syncDisabled={recordSyncing || actionLoading} syncLabel="Sync output summary">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <ScmDetailItem label="Output no" value={dash(outputCode)} />
          <ScmDetailItem label="Work order" value={dash(workOrderCode)} />
          <ScmDetailItem label="Product" value={finishedProductName} />
          <ScmDetailItem label="Status" value={<ScmStatusBadge status={record.status} />} />
          <ScmDetailItem label="Batch no" value={dash(pick(record, "batchNo"))} />
          <ScmDetailItem label="Lot no" value={dash(pick(record, "lotNo"))} />
          <ScmDetailItem label="Posting date" value={fmtDate(pick(record, "outputDate"))} />
          <ScmDetailItem label="Output time" value={dash(pick(record, "outputTime"))} />
          <ScmDetailItem label="Manufacture date" value={fmtDate(pick(record, "manufactureDate"))} />
          <ScmDetailItem label="Expiry date" value={fmtDate(pick(record, "expiryDate"))} />
          <ScmDetailItem label="Production sector" value={productionSector} />
          <ScmDetailItem label="Destination sector" value={destinationSector} />
        </div>
      </ScmDetailSection>

      {/* ------------------------------ Quantities ------------------------------ */}
      <ScmDetailSection title="Quantities" className="mb-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <ScmDetailItem label="Planned qty" value={`${fmtQty(plannedQty)}${uomName ? ` ${uomName}` : ""}`} />
          <ScmDetailItem label="Total produced qty" value={`${fmtQty(totalQty)}${uomName ? ` ${uomName}` : ""}`} />
          <ScmDetailItem label="Good qty" value={`${fmtQty(goodQty)}${uomName ? ` ${uomName}` : ""}`} />
          <ScmDetailItem label="Yield (good ÷ planned)" value={`${yieldPct}%`} />
          <ScmDetailItem label="Reject qty" value={fmtQty(rejectQty)} />
          <ScmDetailItem label="Rework qty" value={fmtQty(reworkQty)} />
          <ScmDetailItem label="Base good qty" value={fmtQty(baseGoodQty)} />
          <ScmDetailItem label="Base total qty" value={fmtQty(pick(record, "baseTotalQty") ?? totalQty)} />
          <ScmDetailItem label="Unit of measure" value={dash(uomName)} />
          <ScmDetailItem label="Conversion factor" value={dash(pick(record, "conversionFactor"))} />
          <ScmDetailItem label="Requires QC" value={yesNo(pick(record, "requiresQc"))} />
          <ScmDetailItem label="QC status" value={isBlank(pick(record, "qcStatus")) ? "-" : <ScmStatusBadge status={record.qcStatus} />} />
        </div>
      </ScmDetailSection>

      {/* ------------------------------ Cost breakdown ------------------------------ */}
      <ScmDetailSection title="Cost breakdown" className="mb-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <ScmDetailItem
            label={`Unit cost${uomName ? ` (per ${uomName})` : ""}`}
            value={unitCost > 0 ? `${fmtMoney(unitCost)}${uomName ? ` / ${uomName}` : ""}` : "-"}
          />
          <ScmDetailItem label="Total cost" value={totalCost > 0 ? fmtMoney(totalCost) : "-"} />
          <ScmDetailItem label="Material cost (work order)" value={materialCost > 0 ? fmtMoney(materialCost) : fmtMoney(itemsCostTotal)} />
          <ScmDetailItem label="Overhead cost (work order)" value={fmtMoney(overheadCost)} />
          <ScmDetailItem label="Labour cost per unit" value={fmtMoney(labourCostPerUnit)} />
          <ScmDetailItem label="Labour bill (cost × good qty)" value={fmtMoney(labourBill)} />
          <ScmDetailItem label="Labour bill output" value={yesNo(pick(record, "isLabourBill"))} />
          <ScmDetailItem label="Labour" value={labourName} />
          <ScmDetailItem label="Product overhead rate" value={isBlank(record.product?.overHeadCost) ? "-" : fmtMoney(record.product.overHeadCost)} />
          <ScmDetailItem label="Product costing method" value={dash(record.product?.costingMethod)} />
          <ScmDetailItem label="Calculated unit cost" value={goodQty ? fmtMoney(calculatedUnitCost) : "-"} />
          <ScmDetailItem label="Formula" value="Total cost ÷ Good qty" />
        </div>

        {wo && (
          <div className="mt-5">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Work order cost: estimated vs actual</p>
            <DataTable
              columns={[
                { label: "Cost type" },
                { label: "Estimated", align: "right" },
                { label: "Actual", align: "right" },
                { label: "Variance", align: "right" },
                { label: "Variance %", align: "right" },
              ]}
              rows={costComparison.map((row) => {
                const estimated = num(row.estimated);
                const actual = num(row.actual);
                const variance = actual - estimated;
                const variancePct = estimated ? (variance / estimated) * 100 : null;
                const overBudget = variance > 0 && variancePct !== null && variancePct > 10;
                return {
                  key: row.key,
                  className: row.bold ? "font-semibold" : "",
                  cells: [
                    row.label,
                    fmtMoney(estimated),
                    fmtMoney(actual),
                    <span key="v" className={overBudget ? "text-rose-600 dark:text-rose-400" : ""}>{fmtMoney(variance)}</span>,
                    <span key="p" className={overBudget ? "text-rose-600 dark:text-rose-400" : ""}>{variancePct === null ? "-" : `${variancePct.toFixed(1)}%`}</span>,
                  ],
                };
              })}
            />
          </div>
        )}
      </ScmDetailSection>

      {/* ------------------------------ Work order ------------------------------ */}
      {wo && (
        <ScmDetailSection title="Work order details" className="mb-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <ScmDetailItem label="Work order no" value={dash(wo.workOrderNo)} />
            <ScmDetailItem label="Status" value={<ScmStatusBadge status={wo.status} />} />
            <ScmDetailItem label="Production type" value={dash(wo.productionType)} />
            <ScmDetailItem label="Priority" value={dash(wo.priority)} />
            <ScmDetailItem label="Planned qty" value={`${fmtQty(wo.plannedQty)}${wo.uom ? ` ${wo.uom}` : ""}`} />
            <ScmDetailItem label="Completed qty" value={fmtQty(wo.completedQty)} />
            <ScmDetailItem label="Rejected qty" value={fmtQty(wo.rejectedQty)} />
            <ScmDetailItem label="Scrap qty" value={fmtQty(wo.scrapQty)} />
            <ScmDetailItem label="Reworked qty" value={fmtQty(wo.reworkedQty)} />
            <ScmDetailItem label="BOM id" value={dash(wo.bomId)} />
            <ScmDetailItem label="Planned start" value={fmtDate(wo.plannedStartDate)} />
            <ScmDetailItem label="Planned end" value={fmtDate(wo.plannedEndDate)} />
            <ScmDetailItem label="Started at" value={fmtDateTime(wo.startedAt)} />
            <ScmDetailItem label="Completed at" value={fmtDateTime(wo.completedAt)} />
            <ScmDetailItem label="Approved at" value={fmtDateTime(wo.approvedAt)} />
            <ScmDetailItem label="Instructions" value={dash(wo.instructions)} />
          </div>
        </ScmDetailSection>
      )}

      <ScmDetailSection title="Stock-affecting consequence" className="mb-6">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Posted output creates finished-goods stock in the output/destination sector immediately and consumes raw materials from the work-order local stock. Reversing the output removes the finished-goods stock and restores the consumed raw materials.
        </p>
      </ScmDetailSection>

      {/* ------------------------------ Source materials ------------------------------ */}
      {sortedWorkOrderItems.length > 0 && (
        <ScmDetailSection title="Source material summary" className="mb-6" onSync={syncSourceMaterialSection} syncing={sourceSyncing} syncDisabled={sourceSyncing || actionLoading} syncLabel="Sync source materials">
          <div className="mb-3 flex justify-end">
            <ScmActionButton
              icon={qtySortOrder === "desc" ? "heroicons:bars-arrow-down" : qtySortOrder === "asc" ? "heroicons:bars-arrow-up" : "heroicons:bars-3-bottom-left"}
              label={qtySortOrder === "desc" ? "Qty: Highest first" : qtySortOrder === "asc" ? "Qty: Lowest first" : "Material: A → Z"}
              variant="secondary"
              onClick={() => setQtySortOrder((prev) => (prev === "name" ? "desc" : prev === "desc" ? "asc" : "name"))}
            />
          </div>
          <DataTable
            columns={[
              { label: "Material" },
              { label: "Required", align: "right" },
              { label: "Allocated", align: "right" },
              { label: "Issued", align: "right" },
              { label: "Consumed", align: "right" },
              { label: "Returned", align: "right" },
              { label: "Top-up", align: "right" },
              { label: "Unit cost", align: "right" },
              { label: "Line cost", align: "right" },
              { label: `Cost / ${uomName || "unit"} output`, align: "right" },
              { label: "% of cost", align: "right" },
            ]}
            rows={sortedWorkOrderItems.map((item) => {
              const totals = movementTotals[String(item.productId)] || {};
              const lineCost = num(item.totalCost);
              const hasTopUp = num(totals.topUp) > 0;
              return {
                key: `mat-${item.id || item.productId}`,
                className: hasTopUp ? "bg-amber-50/70 dark:bg-amber-500/5" : "",
                cells: [
                  renderMaterialName(item),
                  fmtQty(item.requiredQty),
                  fmtQty(item.allocatedQty),
                  fmtQty(item.issuedQty),
                  fmtQty(item.consumedQty),
                  num(item.returnedQty) > 0 ? fmtQty(item.returnedQty) : "-",
                  hasTopUp ? <Pill key="tu">+{fmtQty(totals.topUp)}</Pill> : "-",
                  fmtMoney(item.unitCost),
                  fmtMoney(lineCost),
                  goodQty ? fmtMoney(lineCost / goodQty) : "-",
                  itemsCostTotal ? `${((lineCost / itemsCostTotal) * 100).toFixed(1)}%` : "-",
                ],
              };
            })}
            footer={[
              "Total",
              "",
              "",
              "",
              "",
              "",
              "",
              "",
              fmtMoney(itemsCostTotal),
              goodQty ? fmtMoney(itemsCostTotal / goodQty) : "-",
              "100%",
            ]}
          />
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Required = quantity the work order needs (including top-ups). Consumed is what was drawn from the work-order local stock. Cost / {uomName || "unit"} output = line cost ÷ good qty of this output.
          </p>
        </ScmDetailSection>
      )}

      {/* ------------------------------ Extra items ------------------------------ */}
      {extraItems.length > 0 && (
        <ScmDetailSection title="Extra material items" className="mb-6">
          <div className="overflow-x-auto rounded-xl border border-amber-200 bg-amber-50/60 dark:border-amber-500/30 dark:bg-amber-500/5">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-amber-200/70 text-left text-xs uppercase tracking-wide text-amber-800/80 dark:border-amber-500/20 dark:text-amber-300/80">
                  <th className="px-3 py-2 font-semibold">Product</th>
                  <th className="px-3 py-2 font-semibold text-right">Required Qty</th>
                  <th className="px-3 py-2 font-semibold text-right">Consumed</th>
                  <th className="px-3 py-2 font-semibold text-right">Unit cost</th>
                  <th className="px-3 py-2 font-semibold text-right">Line cost</th>
                  <th className="px-3 py-2 font-semibold">Reason</th>
                  <th className="px-3 py-2 font-semibold">Added by</th>
                  <th className="px-3 py-2 font-semibold">Added at</th>
                </tr>
              </thead>
              <tbody>
                {extraItems.map((item) => (
                  <tr key={item.id || item.productName} className="border-b border-amber-100 last:border-0 dark:border-amber-500/10">
                    <td className="px-3 py-2 font-medium text-slate-700 dark:text-slate-200">{renderMaterialName(item)}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-slate-700 dark:text-slate-200">{fmtQty(item.requiredQty)}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-slate-700 dark:text-slate-200">{fmtQty(item.consumedQty)}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-slate-700 dark:text-slate-200">{fmtMoney(item.unitCost)}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-slate-700 dark:text-slate-200">{fmtMoney(item.totalCost)}</td>
                    <td className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400">{item.extraItemReason || "-"}</td>
                    <td className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400">{userLabel(item.extraItemAddedByUser || item.extraItemAddedBy)}</td>
                    <td className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400">{fmtDateTime(item.extraItemAddedAt || item.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ScmDetailSection>
      )}

      {/* ------------------------------ Stock movements ------------------------------ */}
      {allMovements.length > 0 && (
        <ScmDetailSection title="Work order stock movements" className="mb-6" onSync={syncSourceMaterialSection} syncing={sourceSyncing} syncDisabled={sourceSyncing || actionLoading} syncLabel="Sync stock movements">
          <div className="mb-3 flex flex-wrap gap-2">
            {MOVEMENT_FILTERS.map((filter) => (
              <button
                key={filter.value}
                type="button"
                onClick={() => setMovementFilter(filter.value)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                  movementFilter === filter.value
                    ? "border-slate-800 bg-slate-800 text-white dark:border-slate-200 dark:bg-slate-200 dark:text-slate-900"
                    : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300"
                }`}
              >
                {filter.label}
              </button>
            ))}
          </div>
          <DataTable
            columns={[
              { label: "Date / time" },
              { label: "Material" },
              { label: "Movement" },
              { label: "Direction" },
              { label: "Qty", align: "right" },
              { label: "Unit cost", align: "right" },
              { label: "Value", align: "right" },
              { label: "Batch" },
              { label: "Linked to" },
            ]}
            emptyText="No movements match this filter."
            rows={visibleMovements.map((movement) => {
              const qty = num(movement.qty);
              const value = qty * num(movement.unitCost);
              const isThisOutput = String(movement.productionOutputId) === String(record.id);
              return {
                key: `mv-${movement.id}`,
                className: movement.reason === "top_up" ? "bg-amber-50/70 dark:bg-amber-500/5" : isThisOutput ? "bg-sky-50/60 dark:bg-sky-500/5" : "",
                cells: [
                  fmtDateTime(movement.created_at),
                  resolveProductName(movement.product, movement.product?.productName),
                  <span key="r" className="inline-flex items-center gap-1.5">
                    {MOVEMENT_REASON_LABELS[movement.reason] || movement.reason}
                    {movement.reason === "top_up" && <Pill>Top-up</Pill>}
                  </span>,
                  movement.direction === "in" ? "In" : "Out",
                  fmtQty(qty),
                  isBlank(movement.unitCost) ? "-" : fmtMoney(movement.unitCost),
                  isBlank(movement.unitCost) ? "-" : fmtMoney(value),
                  dash(movement.stock_ledger?.batchNo),
                  isThisOutput ? "This output" : movement.productionOutputId ? `Output #${movement.productionOutputId}` : "-",
                ],
              };
            })}
          />
        </ScmDetailSection>
      )}

      {/* ------------------------------ Audit & remarks ------------------------------ */}
      <ScmDetailSection title="Audit & remarks" className="mb-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <ScmDetailItem label="Produced by" value={userLabel(pick(record, "producedBy"), pick(record, "producedByName"))} />
          <ScmDetailItem label="Verified by" value={userLabel(pick(record, "verifiedBy"), pick(record, "verifiedByName"))} />
          <ScmDetailItem label="Verified at" value={fmtDateTime(pick(record, "verifiedAt"))} />
          <ScmDetailItem label="QC inspection id" value={dash(pick(record, "qcInspectionId"))} />
          <ScmDetailItem label="Created at" value={fmtDateTime(pick(record, "created_at", "createdAt"))} />
          <ScmDetailItem label="Last updated" value={fmtDateTime(pick(record, "updated_at", "updatedAt"))} />
          <ScmDetailItem label="Created by (user id)" value={userLabel(pick(record, "createdBy"))} />
          <ScmDetailItem label="Updated by (user id)" value={userLabel(pick(record, "updatedBy"))} />
        </div>
        <div className="mt-4">
          <ScmDetailItem label="Remarks" value={dash(pick(record, "remarks"))} />
        </div>
      </ScmDetailSection>

      <div className="flex flex-wrap gap-3">
        <ScmActionButton icon="heroicons:x-mark" label="Back" variant="secondary" onClick={() => prefetchNavigate("/production-output", { source: "action-button" })} />
      </div>
    </div>
  );
}