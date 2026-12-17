import React, { useMemo, useState } from "react";
import { ScmAsyncProductSelect, ScmEmptyState } from "@/components/scm";
import Icon from "@/components/ui/Icon";
import useDarkMode from "@/hooks/useDarkMode";
import useProductSelectorSearch from "@/hooks/useProductSelectorSearch";
import {
  MAX_TRACE_PRODUCTS,
  buildProductColorMap,
  fmtCompact,
  fmtCurrency,
  fmtDate,
  nodeTypeMeta,
} from "./stockInsightsUtils";
import StockInsightsFlowMap from "./StockInsightsFlowMap";
import StockInsightsTimeline from "./StockInsightsTimeline";

export default function StockInsightsFlow({ data, loading, pickedProducts, onPickedChange, onOpenMovements }) {
  const [isDark] = useDarkMode();
  const [selectedLink, setSelectedLink] = useState(null);

  const productSearch = useProductSelectorSearch({ minChars: 2, limit: 25 });

  const products = data?.products || [];
  const nodes = data?.nodes || [];
  const links = data?.links || [];
  const timeline = data?.timeline || [];

  const autoMode = !pickedProducts.length;

  const { colorFor } = useMemo(
    () => buildProductColorMap(products, pickedProducts),
    [products, pickedProducts],
  );

  const productNameFor = useMemo(() => {
    const lookup = new Map(products.map((product) => [Number(product.id), product.name]));

    return (productId) => lookup.get(Number(productId)) || "";
  }, [products]);

  const chips = autoMode ? products.slice(0, MAX_TRACE_PRODUCTS) : products;
  const hiddenCount = autoMode ? Math.max(products.length - MAX_TRACE_PRODUCTS, 0) : 0;

  const nodeLabel = (key) => nodes.find((node) => node.key === key)?.label || key;

  const handleAddProduct = (value) => {
    const next = String(value || "").trim();

    if (!next) {
      return;
    }

    const merged = autoMode
      ? [next]
      : Array.from(new Set([...pickedProducts.map(String), next]));

    onPickedChange(merged.slice(0, MAX_TRACE_PRODUCTS));

    if (selectedLink) {
      setSelectedLink(null);
    }
  };

  const handleRemoveProduct = (productId) => {
    const next = pickedProducts.map(String).filter((id) => id !== String(productId));

    onPickedChange(next);
    setSelectedLink(null);
  };

  if (!data) {
    return (
      <ScmEmptyState
        icon="heroicons:share"
        title={loading ? "Building the flow map…" : "No flow data"}
        description={
          loading
            ? "Aggregating product movements across locations."
            : "No product movement matched the current filters and window."
        }
      />
    );
  }

  return (
    <div className="space-y-3">
      <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-800/60">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {chips.length ? (
              chips.map((product, index) => {
                const color = colorFor(product.id);
                const removable = !autoMode;

                return (
                  <span
                    key={product.id}
                    className="inline-flex max-w-[260px] items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-900/60"
                  >
                    <span className="h-2.5 w-2.5 flex-shrink-0 rounded-full" style={{ backgroundColor: color }} />
                    <span className="truncate font-medium text-slate-700 dark:text-slate-200">{product.name}</span>
                    <span className="flex-shrink-0 text-[10px] text-slate-500 dark:text-slate-400">
                      {fmtCompact(product.totalQty)}
                    </span>
                    {removable ? (
                      <button
                        type="button"
                        onClick={() => handleRemoveProduct(product.id)}
                        className="flex-shrink-0 rounded-full p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-600 dark:hover:bg-slate-700"
                        aria-label={`Remove ${product.name}`}
                      >
                        <Icon icon="heroicons:x-mark" className="text-xs" />
                      </button>
                    ) : null}
                  </span>
                );
              })
            ) : (
              <span className="text-xs text-slate-500 dark:text-slate-400">No products in the current window</span>
            )}
            {hiddenCount ? (
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] text-slate-500 dark:bg-slate-700/60 dark:text-slate-300">
                +{hiddenCount} more products merged in grey
              </span>
            ) : null}
          </div>

          <div className="flex min-w-[260px] flex-1 flex-wrap items-center justify-end gap-2 sm:flex-none">
            <div className="w-full sm:w-[260px]">
              <ScmAsyncProductSelect
                value=""
                onChange={(value) => handleAddProduct(value)}
                searchController={productSearch}
                excludeValues={pickedProducts.map(String)}
                placeholder={`Add product to trace (max ${MAX_TRACE_PRODUCTS})…`}
              />
            </div>
            {!autoMode ? (
              <button
                type="button"
                onClick={() => {
                  onPickedChange([]);
                  setSelectedLink(null);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:border-emerald-400 hover:text-emerald-600 dark:border-slate-700 dark:text-slate-300"
              >
                <Icon icon="heroicons:arrow-path" className="text-sm" />
                Back to auto top-{MAX_TRACE_PRODUCTS}
              </button>
            ) : null}
          </div>
        </div>

        <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
          {autoMode
            ? `Auto mode: the ${MAX_TRACE_PRODUCTS} highest-volume products in the window get their own colour. Add a product to switch to a custom trace.`
            : "Custom trace: only the picked products are drawn; each keeps its own colour across the map and timelines."}
        </p>
      </div>

      <section className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800/60">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Flow map</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Locations and aggregated product flows in the window. Hover a line for detail, click to inspect, click a
              location to isolate its flows.
            </p>
          </div>
          <span className="text-[11px] text-slate-400">
            {nodes.length} locations · {links.length} flows
          </span>
        </div>

        <StockInsightsFlowMap
          nodes={nodes}
          links={links}
          colorFor={colorFor}
          productNameFor={productNameFor}
          isDark={isDark}
          selectedLinkId={selectedLink?.id || null}
          onSelectLink={setSelectedLink}
        />

        {selectedLink ? (
          <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900/50">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className="h-3 w-3 flex-shrink-0 rounded-full"
                  style={{ backgroundColor: colorFor(selectedLink.productId) }}
                />
                <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                  {productNameFor(selectedLink.productId) || `Product #${selectedLink.productId}`}
                </p>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {nodeLabel(selectedLink.from)}
                  {" → "}
                  {nodeLabel(selectedLink.to)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onOpenMovements({
                      ...selectedLink,
                      fromLabel: nodeLabel(selectedLink.from),
                      toLabel: nodeLabel(selectedLink.to),
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <Icon icon="heroicons:list-bullet" className="text-sm" />
                  Open in Movement Trace
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedLink(null)}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-500 hover:border-slate-300 dark:border-slate-700 dark:text-slate-300"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-slate-600 sm:grid-cols-4 dark:text-slate-300">
              <span>
                Quantity <strong className="text-slate-900 dark:text-white">{fmtCompact(selectedLink.qty)}</strong>
              </span>
              <span>
                Value <strong className="text-slate-900 dark:text-white">{fmtCurrency(selectedLink.value)}</strong>
              </span>
              <span>
                Rows <strong className="text-slate-900 dark:text-white">{selectedLink.movementCount}</strong>
              </span>
              <span>
                Window{" "}
                <strong className="text-slate-900 dark:text-white">
                  {fmtDate(selectedLink.firstDate)}
                  {selectedLink.lastDate && selectedLink.lastDate !== selectedLink.firstDate
                    ? ` → ${fmtDate(selectedLink.lastDate)}`
                    : ""}
                </strong>
              </span>
            </div>

            {selectedLink.breakdown?.length ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {selectedLink.breakdown.map((entry) => {
                  const meta = nodeTypeMeta("other");

                  return (
                    <span
                      key={entry.type}
                      className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[11px] text-slate-600 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700"
                    >
                      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: meta.color }} />
                      {entry.label} · {fmtCompact(entry.qty)} ({entry.count} rows)
                    </span>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800/60">
        <div className="mb-3">
          <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Product timelines</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Daily in-flow (bars above the line) and out-flow (bars below) with the largest movement events marked as
            dots, one lane per traced product.
          </p>
        </div>

        <StockInsightsTimeline
          products={products}
          timeline={timeline}
          colorFor={colorFor}
          window={data.window}
          isDark={isDark}
        />
      </section>
    </div>
  );
}
