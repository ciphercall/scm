import React, { useEffect, useMemo, useState } from "react";
import { ScmSearchableSelect, UomSelect } from "@/components/scm";
import { normalizeUomFromApi, resolveDefaultUomId } from "@/utils/uomUtils";
import { createDraftItem } from "@/helpers/draftItemKeys";
import { formatProductOptionLabel, resolveProductUnitCostFromCatalog } from "@/utils/scmProduct";
import ProductService from "@/services/ProductService";
import RepairOrderService from "@/services/RepairOrderService";

const productService = new ProductService();
const repairOrderService = new RepairOrderService();

const CONTROL = "h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";
const TH = "px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300";

const STATUS_BADGES = {
  reserved: "bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300",
  consumed: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  cancelled: "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400",
};

const emptyMaterial = {
  id: null,
  repairOrderItemId: "",
  productId: "",
  quantity: 1,
  uomId: "",
  uomName: "",
  conversionFactor: 1,
  unitCost: 0,
  batchNo: "",
  remarks: "",
  status: "reserved",
};

export const createMaterialRow = (overrides = {}) => createDraftItem(emptyMaterial, overrides, {
  prefix: "repair-material",
  stableFields: ["id"],
});

// Normalized API material -> editable row
export const materialToRow = (material = {}) => createMaterialRow({
  id: material.id || null,
  repairOrderItemId: material.repairOrderItemId ? String(material.repairOrderItemId) : "",
  productId: material.productId ? String(material.productId) : "",
  quantity: material.quantity || 1,
  ...normalizeUomFromApi(material),
  unitCost: material.unitCost || 0,
  batchNo: material.batchNo || "",
  remarks: material.remarks || "",
  status: material.status || "reserved",
});

const formatMoney = (value) => `৳${Number(value || 0).toLocaleString()}`;

/**
 * Editable list of materials used by a repair.
 * `onChange` must be a React setState-style function (it is called with an updater function).
 */
export default function RepairMaterialsEditor({
  rows = [],
  onChange,
  products = [],
  repairItems = [],
  canEdit = true,
  canReadPrice = true,
  disabled = false,
  stockQuarantineEntryId = null, // form: source quarantine entry
  stockRepairOrderId = null,     // details: saved repair order
}) {
  const [stock, setStock] = useState({ sectorName: "", byProduct: {}, loading: false, failed: false });

  // Re-query only when the set of selected products (or the source) changes.
  const productKey = [...new Set(rows.map((row) => row.productId).filter(Boolean).map(String))].sort().join(",");

  useEffect(() => {
    if (!productKey || (!stockQuarantineEntryId && !stockRepairOrderId)) {
      setStock({ sectorName: "", byProduct: {}, loading: false, failed: false });
      return undefined;
    }

    let active = true;
    setStock((current) => ({ ...current, loading: true, failed: false }));

    repairOrderService
      .getMaterialStock({
        quarantineEntryId: stockQuarantineEntryId,
        repairOrderId: stockRepairOrderId,
        productIds: productKey.split(","),
      })
      .then((result) => {
        if (active) setStock({ sectorName: result.sectorName, byProduct: result.byProduct, loading: false, failed: false });
      })
      .catch(() => {
        if (active) setStock((current) => ({ ...current, loading: false, failed: true }));
      });

    return () => { active = false; };
  }, [productKey, stockQuarantineEntryId, stockRepairOrderId]);

  const hasStockSource = Boolean(stockQuarantineEntryId || stockRepairOrderId);

  // Free stock in the row's own UOM, plus whether the row asks for more than is free.
  const stockFor = (row) => {
    const info = stock.byProduct[String(row.productId)];
    if (!row.productId || !info) return null;

    const factor = Number(row.conversionFactor) || 1;
    const free = info.freeQty / factor;
    const needed = Number(row.quantity || 0);
    const inactive = row.status && row.status !== "reserved";

    return { ...info, free, needed, short: !inactive && needed > free + 0.0001 };
  };
  const productOptions = useMemo(
    () => products.map((product) => ({ value: String(product.id), label: formatProductOptionLabel(product), raw: product })),
    [products],
  );

  const itemOptions = useMemo(
    () => repairItems
      .filter((item) => item.id)
      .map((item) => ({ value: String(item.id), label: item.productName || item.product?.productName || `Item ${item.id}` })),
    [repairItems],
  );

  const showItemColumn = itemOptions.length > 0;
  const editable = canEdit && !disabled;

  const patchRow = (clientKey, patch) => onChange((current) => current.map((row) => (
    row.clientKey === clientKey ? { ...row, ...patch } : row
  )));

  const handleProductChange = async (row, productId) => {
    if (!productId) {
      patchRow(row.clientKey, { productId: "", uomId: "", uomName: "", conversionFactor: 1, unitCost: 0 });
      return;
    }

    const product = products.find((entry) => String(entry.id) === String(productId));
    const normalizedUom = normalizeUomFromApi(product || {});

    patchRow(row.clientKey, {
      productId,
      uomId: resolveDefaultUomId(product),
      uomName: normalizedUom.uomName,
      conversionFactor: 1,
    });

    const unitCost = await resolveProductUnitCostFromCatalog(product, productId, productService);
    patchRow(row.clientKey, { unitCost });
  };

  const handleUomChange = async (row, value, option) => {
    let nextFactor = 1;

    if (option?.conversionFactor) {
      nextFactor = Number(option.conversionFactor) || 1;
    } else if (row.productId && value) {
      try {
        const options = await productService.getUnitOptions(row.productId, { usage: "repair" });
        nextFactor = Number(options.find((entry) => String(entry.id) === String(value))?.conversionFactor ?? 1) || 1;
      } catch (error) {
        console.error("Failed to load UOM conversion factor:", error);
      }
    }

    const previousFactor = Number(row.conversionFactor) || 1;
    const baseCost = (Number(row.unitCost) || 0) / previousFactor;

    patchRow(row.clientKey, {
      uomId: value,
      conversionFactor: nextFactor,
      unitCost: Number((baseCost * nextFactor).toFixed(4)),
    });
  };

  const total = rows
    .filter((row) => row.status !== "cancelled")
    .reduce((sum, row) => sum + Number(row.quantity || 0) * Number(row.unitCost || 0), 0);

  return (
    <div>
      {hasStockSource && (
        <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
          {stock.failed
            ? "Could not load stock for the quarantine sector."
            : stock.sectorName
              ? <>Materials are issued from <span className="font-semibold text-slate-700 dark:text-slate-200">{stock.sectorName}</span>. Free stock = available stock minus quantities already reserved on other repair orders.</>
              : stock.loading ? "Checking stock..." : "Select a quarantine entry to see available stock."}
        </p>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
        <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-700">
          <thead className="bg-slate-100 dark:bg-slate-700/50">
            <tr>
              <th className={`${TH} text-left`}>#</th>
              <th className={`${TH} text-left`}>Material</th>
              <th className={`${TH} text-right`}>Qty</th>
              {hasStockSource && <th className={`${TH} text-right`}>In stock</th>}
              <th className={`${TH} text-left`}>UOM</th>
              {canReadPrice && <th className={`${TH} text-right`}>Unit cost</th>}
              {canReadPrice && <th className={`${TH} text-right`}>Total</th>}
              {showItemColumn && <th className={`${TH} text-left`}>Used on</th>}
              <th className={`${TH} text-left`}>Remarks</th>
              <th className={`${TH} text-left`}>Status</th>
              {editable && <th className={`${TH} text-right`}>Action</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-700/50 dark:bg-slate-800">
            {rows.length === 0 && (
              <tr>
                <td colSpan={14} className="px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  No materials added for this repair.
                </td>
              </tr>
            )}

            {rows.map((row, index) => {
              const locked = !editable || (row.status && row.status !== "reserved");
              const product = products.find((entry) => String(entry.id) === String(row.productId));
              const lineTotal = Number(row.quantity || 0) * Number(row.unitCost || 0);

              return (
                <tr key={row.clientKey}>
                  <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{index + 1}</td>
                  <td className="min-w-[320px] px-4 py-3">
                    {locked ? (
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        {product ? formatProductOptionLabel(product) : row.productId}
                      </span>
                    ) : (
                      <ScmSearchableSelect
                        value={row.productId}
                        onChange={(value) => handleProductChange(row, value)}
                        options={productOptions}
                        placeholder="Select material"
                        isClearable
                      />
                    )}
                  </td>
                  <td className="min-w-[100px] px-4 py-3">
                    {locked ? (
                      <span className="block text-right">{Number(row.quantity || 0).toLocaleString()}</span>
                    ) : (
                      <input
                        type="number"
                        min="0.0001"
                        step="0.0001"
                        value={row.quantity}
                        onChange={(event) => patchRow(row.clientKey, { quantity: event.target.value })}
                        className={`${CONTROL} text-right`}
                      />
                    )}
                  </td>
                  {hasStockSource && (
                    <td className="min-w-[120px] px-4 py-3 text-right text-xs">
                      {(() => {
                        const info = stockFor(row);
                        if (!row.productId) return <span className="text-slate-400">-</span>;
                        if (!info) return <span className="text-slate-400">{stock.loading ? "..." : "-"}</span>;
                        const fmt = (value) => Number(value.toFixed(4)).toLocaleString();
                        return (
                          <div className={info.short ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"}>
                            <p className="font-semibold">{fmt(info.free)} {row.uomName || ""}</p>
                            {info.short ? (
                              <p>Short by {fmt(info.needed - info.free)}</p>
                            ) : info.reservedQty > 0 ? (
                              <p className="text-slate-400">{fmt(info.reservedQty / (Number(row.conversionFactor) || 1))} reserved elsewhere</p>
                            ) : null}
                          </div>
                        );
                      })()}
                    </td>
                  )}
                  <td className="min-w-[110px] px-4 py-3">
                    {locked || !row.productId ? (
                      <span className="text-xs text-slate-600 dark:text-slate-300">{row.uomName || "-"}</span>
                    ) : (
                      <UomSelect
                        value={row.uomId}
                        onChange={(value, option) => handleUomChange(row, value, option)}
                        productId={row.productId}
                        usage="repair"
                      />
                    )}
                  </td>
                  {canReadPrice && (
                    <td className="min-w-[110px] px-4 py-3">
                      {locked ? (
                        <span className="block text-right">{formatMoney(row.unitCost)}</span>
                      ) : (
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={row.unitCost}
                          onChange={(event) => patchRow(row.clientKey, { unitCost: event.target.value })}
                          className={`${CONTROL} text-right`}
                        />
                      )}
                    </td>
                  )}
                  {canReadPrice && (
                    <td className="px-4 py-3 text-right text-emerald-600">{formatMoney(lineTotal)}</td>
                  )}
                  {showItemColumn && (
                    <td className="min-w-[180px] px-4 py-3">
                      {locked ? (
                        <span className="text-xs text-slate-600 dark:text-slate-300">
                          {itemOptions.find((option) => option.value === String(row.repairOrderItemId))?.label || "Whole order"}
                        </span>
                      ) : (
                        <ScmSearchableSelect
                          value={row.repairOrderItemId}
                          onChange={(value) => patchRow(row.clientKey, { repairOrderItemId: value || "" })}
                          options={itemOptions}
                          placeholder="Whole order"
                          isClearable
                        />
                      )}
                    </td>
                  )}
                  <td className="min-w-[150px] px-4 py-3">
                    {locked ? (
                      <span className="text-xs text-slate-500 dark:text-slate-400">{row.remarks || "-"}</span>
                    ) : (
                      <input
                        value={row.remarks}
                        onChange={(event) => patchRow(row.clientKey, { remarks: event.target.value })}
                        className={CONTROL}
                        placeholder="Optional note"
                      />
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_BADGES[row.status || "reserved"] || STATUS_BADGES.reserved}`}>
                      {row.id ? (row.status || "reserved") : "new"}
                    </span>
                  </td>
                  {editable && (
                    <td className="px-4 py-3 text-right">
                      {locked ? (
                        <span className="text-xs text-slate-400">Locked</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onChange((current) => current.filter((entry) => entry.clientKey !== row.clientKey))}
                          className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 dark:bg-rose-900/20 dark:text-rose-300 dark:hover:bg-rose-900/40"
                        >
                          Remove
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        {editable ? (
          <button
            type="button"
            onClick={() => onChange((current) => [...current, createMaterialRow()])}
            className="rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:bg-emerald-900/20 dark:text-emerald-300 dark:hover:bg-emerald-900/40"
          >
            + Add material
          </button>
        ) : <span />}
        {canReadPrice && (
          <p className="text-xs text-slate-500 dark:text-slate-400">Material cost: {formatMoney(total)}</p>
        )}
      </div>
    </div>
  );
}
