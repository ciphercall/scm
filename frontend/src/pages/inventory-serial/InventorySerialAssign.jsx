import { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import {
  ArrowPathIcon,
  ClipboardDocumentCheckIcon,
  CubeIcon,
  MapPinIcon,
  Squares2X2Icon,
} from "@heroicons/react/24/outline";
import {
  ScmAccessScopeNotice,
  ScmActionButton,
  ScmPageHeader,
  ScmSearchableSelect,
} from "@/components/scm";
import { ScmDetailItem } from "@/components/scm/ScmDetailParts";
import { useGlobalData } from "@/context/GlobalDataContext";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import InventorySerialService from "@/services/InventorySerialService";
import { ensureSelectedSectorOption, filterSectorOptionsByAccess } from "@/utils/scmSectorAccess";
import InventorySerialAssignGrid from "./InventorySerialAssignGrid";
import { TONE_CLASSES, holderTypeLabel } from "./inventorySerialConstants";

const serialService = new InventorySerialService();

const lineKeyOf = (line) => `${line.lineType}:${line.id}`;

const filterCls =
  "h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 " +
  "hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50";

const StepCard = ({ step, eyebrow, icon: Icon, title, description, disabled = false, children }) => (
  <section
    className={`rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_20px_45px_-34px_rgba(15,23,42,0.45)] transition-opacity dark:border-slate-700/80 dark:bg-slate-900 ${
      disabled ? "opacity-50" : ""
    }`}
  >
    <div className="mb-3 flex items-start gap-3">
      {typeof step === "number" ? (
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-sm font-bold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
          {step}
        </span>
      ) : null}
      <div className="min-w-0">
        {eyebrow ? (
          <p className="mb-0.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">
            {eyebrow}
          </p>
        ) : null}
        <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
          {Icon ? <Icon className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" /> : null}
          {title}
        </h2>
        {description && <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">{description}</p>}
      </div>
    </div>
    {children}
  </section>
);

/**
 * Entity serial assignment workspace:
 * sector -> product -> assigned stock lines -> per-item serial grid.
 * Route: /inventory-serial-create
 */
export default function InventorySerialAssign() {
  const { user } = useSelector((state) => state.auth);
  const goBack = usePrefetchNavigate();
  const { sectorData = [], fetchData } = useGlobalData() || {};

  const [sectorId, setSectorId] = useState("");
  const [products, setProducts] = useState([]);
  const [productsLoading, setProductsLoading] = useState(false);
  const [productId, setProductId] = useState("");

  const [lines, setLines] = useState([]);
  const [linesLoading, setLinesLoading] = useState(false);
  const [linesError, setLinesError] = useState("");
  const [lineSearch, setLineSearch] = useState("");
  const [selectedLine, setSelectedLine] = useState(null);
  const [gridDirty, setGridDirty] = useState(false);

  useEffect(() => {
    if (!fetchData) return;
    fetchData("sectors");
  }, [fetchData]);

  const sectorOptions = useMemo(
    () =>
      ensureSelectedSectorOption(
        filterSectorOptionsByAccess(
          (sectorData || []).map((item) => ({
            value: item.value ?? item.id,
            label: item.label ?? item.name,
          })),
          user,
        ),
        sectorId,
      ),
    [sectorData, user, sectorId],
  );

  // Sector -> assignable products.
  useEffect(() => {
    setProductId("");
    setProducts([]);
    setLines([]);
    setSelectedLine(null);

    if (!sectorId) return undefined;

    let active = true;
    setProductsLoading(true);

    serialService
      .getAssignableProducts({ sectorId })
      .then((rows) => {
        if (active) setProducts(rows);
      })
      .catch((err) => {
        if (active) {
          setProducts([]);
          toast.error(err?.response?.data?.message || "Could not load serial-tracked products for this sector.");
        }
      })
      .finally(() => {
        if (active) setProductsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [sectorId]);

  // Product -> assigned stock lines.
  useEffect(() => {
    setLines([]);
    setSelectedLine(null);

    if (!sectorId || !productId) return undefined;

    let active = true;
    setLinesLoading(true);
    setLinesError("");

    serialService
      .getStockLines({ sectorId, productId })
      .then((rows) => {
        if (active) setLines(rows);
      })
      .catch((err) => {
        if (active) setLinesError(err?.response?.data?.message || "Could not load the assigned stock lines.");
      })
      .finally(() => {
        if (active) setLinesLoading(false);
      });

    return () => {
      active = false;
    };
  }, [sectorId, productId]);

  useEffect(() => {
    setGridDirty(false);
  }, [selectedLine]);

  const productOptions = useMemo(
    () =>
      (products || []).map((product) => ({
        value: String(product.productId),
        label: product.productName || `Product #${product.productId}`,
        productCode: product.productCode,
        lineCount: product.lineCount,
        itemCount: product.itemCount,
        serialisedCount: product.serialisedCount,
        missingCount: product.missingCount,
      })),
    [products],
  );

  const visibleLines = useMemo(() => {
    const needle = lineSearch.trim().toLowerCase();
    if (!needle) return lines;

    return lines.filter((line) =>
      [line.holderName, line.batchNo, line.lotNo, holderTypeLabel(line.custodyType)]
        .some((value) => String(value || "").toLowerCase().includes(needle)),
    );
  }, [lines, lineSearch]);

  const stats = useMemo(
    () =>
      lines.reduce(
        (acc, line) => ({
          lines: acc.lines + 1,
          items: acc.items + (line.totalItems || 0),
          assigned: acc.assigned + (line.serialsAssigned || 0),
          missing: acc.missing + (line.serialsMissing || 0),
        }),
        { lines: 0, items: 0, assigned: 0, missing: 0 },
      ),
    [lines],
  );

  const refreshAfterAssign = useCallback(async () => {
    if (!sectorId || !productId) return;

    try {
      const [rows, nextProducts] = await Promise.all([
        serialService.getStockLines({ sectorId, productId }),
        serialService.getAssignableProducts({ sectorId }),
      ]);

      setLines(rows);
      setProducts(nextProducts);
      setSelectedLine((previous) =>
        previous ? rows.find((line) => lineKeyOf(line) === lineKeyOf(previous)) || null : null,
      );
    } catch {
      // The grid already reported the assignment; a failed refresh just leaves stale counters.
    }
  }, [sectorId, productId]);

  const selectLine = (line) => {
    const currentKey = selectedLine ? lineKeyOf(selectedLine) : null;

    if (currentKey && currentKey !== lineKeyOf(line) && gridDirty) {
      const proceed = window.confirm(
        "You have entered serial numbers that are not saved yet. Switch lines anyway?",
      );
      if (!proceed) return;
    }

    setSelectedLine(line);
  };

  const reloadLines = async () => {
    if (!sectorId || !productId) return;

    setLinesLoading(true);
    setLinesError("");

    try {
      setLines(await serialService.getStockLines({ sectorId, productId }));
    } catch (err) {
      setLinesError(err?.response?.data?.message || "Could not load the assigned stock lines.");
    } finally {
      setLinesLoading(false);
    }
  };

  const selectedSectorLabel =
    sectorOptions.find((option) => String(option.value) === String(sectorId))?.label || null;
  const selectedProduct = productOptions.find((option) => option.value === productId);

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-4 sm:p-6">
      <ScmPageHeader
        title="Assign serial numbers"
        subtitle="Pick a sector and product, choose an entity's stock line, then give each item its serial number."
        backLink="/inventory-serials"
      >
        <ScmActionButton
          icon="heroicons:check"
          label="Done"
          variant="secondary"
          onClick={() => goBack("/inventory-serials")}
        />
      </ScmPageHeader>

      {sectorData.length > 0 && sectorOptions.length === 0 ? (
        <ScmAccessScopeNotice
          title="No sector access"
          message="This account is not linked to any sector, so serial assignment is unavailable. Ask an administrator to grant sector access."
        />
      ) : null}

      {/* Setup: sector and product pickers side by side. */}
      <div className="grid items-start gap-4 md:grid-cols-2">
        <StepCard
          step={1}
          eyebrow="Step 1"
          icon={MapPinIcon}
          title="Sector"
          description="Only stock held by entities inside this sector is shown."
        >
          <ScmSearchableSelect
            inputId="assign-sector"
            value={sectorId}
            onChange={(value) => setSectorId(value)}
            options={sectorOptions}
            placeholder="Select a sector"
            isDisabled={sectorOptions.length === 0}
          />
        </StepCard>

        <StepCard
          step={2}
          eyebrow="Step 2"
          icon={CubeIcon}
          title="Product"
          description="Only products marked for serial-number tracking with assigned stock appear here."
          disabled={!sectorId}
        >
          <ScmSearchableSelect
            inputId="assign-product"
            value={productId}
            onChange={(value) => setProductId(value)}
            options={productOptions}
            placeholder={
              !sectorId
                ? "Select a sector first"
                : productsLoading
                  ? "Loading products..."
                  : productOptions.length
                    ? "Search a product"
                    : "No serial-tracked product has assigned stock in this sector"
            }
            isDisabled={!sectorId || productsLoading || productOptions.length === 0}
            formatOptionLabel={(option) => (
              <span className="flex w-full items-center justify-between gap-3">
                <span className="min-w-0">
                  <span className="block truncate font-medium text-slate-800 dark:text-slate-100">{option.label}</span>
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400">ID: {option.productCode}</span>
                </span>
                {typeof option.itemCount === "number" ? (
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${
                      option.missingCount > 0 ? TONE_CLASSES.amber : TONE_CLASSES.green
                    }`}
                  >
                    {option.serialisedCount}/{option.itemCount} serialised
                  </span>
                ) : null}
              </span>
            )}
          />
        </StepCard>
      </div>

      {/* Workspace: stock lines and the serial grid beside a context rail. */}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.55fr)_320px]">
        <div className="min-w-0 space-y-4">
          <StepCard
            step={3}
            eyebrow="Step 3"
            icon={Squares2X2Icon}
            title="Assigned stock lines"
            description="Every entity holding this product in the selected sector. Choose a line to serialise its items."
            disabled={!sectorId || !productId}
          >
            {!sectorId || !productId ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Select a sector and a product to see the assigned stock lines.
              </p>
            ) : (
              <>
                <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
                  <div className="ml-auto flex items-center gap-2">
                    <input
                      type="search"
                      value={lineSearch}
                      onChange={(event) => setLineSearch(event.target.value)}
                      placeholder="Filter by holder, batch or lot"
                      aria-label="Filter assigned stock lines"
                      className={`${filterCls} w-64`}
                    />
                    <button
                      type="button"
                      onClick={reloadLines}
                      disabled={linesLoading}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <ArrowPathIcon className={`h-3.5 w-3.5 ${linesLoading ? "animate-spin" : ""}`} aria-hidden="true" />
                      Reload
                    </button>
                  </div>
                </div>

                {linesError && (
                  <p role="alert" className="mb-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">
                    {linesError}
                  </p>
                )}

                <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
                  <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-700">
                    <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800/70 dark:text-slate-400">
                      <tr>
                        <th scope="col" className="px-4 py-2.5 font-medium">Held by</th>
                        <th scope="col" className="px-4 py-2.5 font-medium">Batch / Lot</th>
                        <th scope="col" className="px-4 py-2.5 font-medium">Quantity</th>
                        <th scope="col" className="px-4 py-2.5 font-medium">Serials</th>
                        <th scope="col" className="px-4 py-2.5 font-medium">Source</th>
                        <th scope="col" className="px-4 py-2.5 text-right font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {linesLoading && (
                        <tr>
                          <td colSpan={6} className="px-4 py-10 text-center text-slate-500">Loading assigned stock lines...</td>
                        </tr>
                      )}

                      {!linesLoading && visibleLines.length === 0 && (
                        <tr>
                          <td colSpan={6} className="px-4 py-10 text-center">
                            <p className="font-medium text-slate-900 dark:text-slate-100">
                              {lines.length === 0 ? "No assigned stock for this product" : "No line matches this filter"}
                            </p>
                            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                              {lines.length === 0
                                ? "Issue or assign stock to an entity first, then come back to serialise the items."
                                : "Clear the filter to see all lines."}
                            </p>
                          </td>
                        </tr>
                      )}

                      {!linesLoading &&
                        visibleLines.map((line) => {
                          const key = lineKeyOf(line);
                          const isSelected = selectedLine ? lineKeyOf(selectedLine) === key : false;
                          const percent = line.totalItems > 0
                            ? Math.round((line.serialsAssigned / line.totalItems) * 100)
                            : 0;

                          return (
                            <tr
                              key={key}
                              className={isSelected ? "bg-emerald-50/70 dark:bg-emerald-500/10" : "hover:bg-slate-50 dark:hover:bg-slate-800/50"}
                            >
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-2">
                                  <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${TONE_CLASSES.blue}`}>
                                    {holderTypeLabel(line.custodyType)}
                                  </span>
                                  <span className="font-medium text-slate-900 dark:text-slate-100">
                                    {line.holderName || `#${line.holderId}`}
                                  </span>
                                </div>
                              </td>
                              <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                                <span className="block">{line.batchNo || "—"}</span>
                                {line.lotNo ? <span className="block text-xs text-slate-500 dark:text-slate-400">Lot {line.lotNo}</span> : null}
                              </td>
                              <td className="px-4 py-3 tabular-nums text-slate-700 dark:text-slate-300">
                                {line.balanceQty} {line.uom || ""}
                              </td>
                              <td className="px-4 py-3">
                                <div className="min-w-[9rem]">
                                  <div className="flex items-center justify-between text-xs">
                                    <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                                      {line.serialsAssigned}/{line.totalItems}
                                    </span>
                                    {line.serialsMissing > 0 ? (
                                      <span className="text-amber-700 dark:text-amber-400">{line.serialsMissing} missing</span>
                                    ) : (
                                      <span className="text-emerald-700 dark:text-emerald-400">complete</span>
                                    )}
                                  </div>
                                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                                    <div
                                      className={`h-full rounded-full transition-all ${line.serialsMissing > 0 ? "bg-amber-500" : "bg-emerald-600"}`}
                                      style={{ width: `${percent}%` }}
                                    />
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                                {line.sourceDocumentNo ? <span className="block">{line.sourceDocumentNo}</span> : null}
                                {line.assignedAt ? <span className="block">{line.assignedAt}</span> : null}
                                {!line.sourceDocumentNo && !line.assignedAt ? "—" : null}
                              </td>
                              <td className="px-4 py-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => selectLine(line)}
                                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 ${
                                    isSelected
                                      ? "bg-emerald-700 text-white"
                                      : "border border-emerald-600 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-500 dark:text-emerald-300 dark:hover:bg-emerald-500/10"
                                  }`}
                                >
                                  <ClipboardDocumentCheckIcon className="h-3.5 w-3.5" aria-hidden="true" />
                                  {isSelected ? "Selected" : line.serialsMissing > 0 ? "Serialise" : "Review"}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </StepCard>

          {selectedLine && (
            <StepCard
              step={4}
              eyebrow="Step 4"
              icon={ClipboardDocumentCheckIcon}
              title="Serial numbers"
              description="Rows already showing a serial number are locked. Fill the empty rows; blanks are saved as unassigned."
            >
              <InventorySerialAssignGrid
                key={lineKeyOf(selectedLine)}
                line={selectedLine}
                service={serialService}
                productId={productId}
                onDirtyChange={setGridDirty}
                onAssigned={refreshAfterAssign}
              />
            </StepCard>
          )}
        </div>

        <aside className="min-w-0 space-y-4">
          <StepCard
            eyebrow="Context"
            title="Selection summary"
            description="The current sector, product and chosen stock line."
          >
            <dl className="grid gap-x-4 gap-y-3">
              <ScmDetailItem label="Sector" value={selectedSectorLabel} />
              <ScmDetailItem
                label="Product"
                value={selectedProduct ? `${selectedProduct.label} · ID: ${selectedProduct.productCode}` : null}
              />
              {selectedLine && (
                <>
                  <ScmDetailItem
                    label="Held by"
                    value={`${holderTypeLabel(selectedLine.custodyType)} · ${
                      selectedLine.holderName || `#${selectedLine.holderId}`
                    }`}
                  />
                  <ScmDetailItem
                    label="Batch / lot"
                    value={
                      [selectedLine.batchNo, selectedLine.lotNo ? `Lot ${selectedLine.lotNo}` : null]
                        .filter(Boolean)
                        .join(" · ") || null
                    }
                  />
                  <ScmDetailItem
                    label="Quantity"
                    value={`${selectedLine.balanceQty}${selectedLine.uom ? ` ${selectedLine.uom}` : ""}`}
                  />
                  <ScmDetailItem
                    label="Serialised"
                    value={`${selectedLine.serialsAssigned}/${selectedLine.totalItems}`}
                  />
                </>
              )}
            </dl>
          </StepCard>

          <StepCard
            eyebrow="Activity"
            title="Sector activity"
            description="Totals across the assigned stock lines."
          >
            {!sectorId || !productId ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Select a sector and a product to see activity.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: "Lines", value: stats.lines },
                  { label: "Items", value: stats.items },
                  { label: "Serialised", value: stats.assigned },
                  { label: "Missing serials", value: stats.missing },
                ].map((tile) => (
                  <div
                    key={tile.label}
                    className={`rounded-xl px-3 py-2.5 ring-1 ring-inset ${
                      tile.label === "Missing serials" && tile.value > 0
                        ? TONE_CLASSES.amber
                        : TONE_CLASSES.slate
                    }`}
                  >
                    <p className="text-[10px] font-bold uppercase tracking-tight opacity-70">
                      {tile.label}
                    </p>
                    <p className="mt-0.5 text-lg font-black leading-tight tabular-nums text-slate-900 dark:text-slate-100">
                      {linesLoading ? "-" : tile.value}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </StepCard>
        </aside>
      </div>
    </div>
  );
}
