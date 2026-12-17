import React, { useMemo, useRef, useState } from "react";
import { fmtCompact, fmtDate, typeLabel } from "./stockInsightsUtils";

const VIEW_W = 1000;
const LABEL_X = 228;
const PLOT_X0 = 262;
const PLOT_X1 = 982;
const LANE_H = 64;
const AXIS_H = 30;
const BASELINE_OFFSET = 40;
const MAX_BAR = 22;

function parseDate(value) {
  const timestamp = Date.parse(`${value}T00:00:00`);

  return Number.isFinite(timestamp) ? timestamp : null;
}

export default function StockInsightsTimeline({
  products = [],
  timeline = [],
  colorFor = () => "#475569",
  window: windowRange = null,
  isDark = false,
}) {
  const containerRef = useRef(null);
  const [hover, setHover] = useState(null);

  const textColor = isDark ? "#e2e8f0" : "#0f172a";
  const mutedColor = isDark ? "#94a3b8" : "#64748b";
  const gridColor = isDark ? "rgba(148,163,184,0.16)" : "rgba(148,163,184,0.28)";

  const entries = useMemo(() => {
    if (!Array.isArray(timeline) || !timeline.length) {
      return [];
    }

    return timeline.map((entry) => ({
      ...entry,
      product: products.find((product) => Number(product.id) === Number(entry.productId)) || null,
    }));
  }, [timeline, products]);

  const domain = useMemo(() => {
    const dates = [];

    entries.forEach((entry) => {
      (entry.points || []).forEach((point) => {
        const ts = parseDate(point.date);
        if (ts !== null) {
          dates.push(ts);
        }
      });
    });

    const start = windowRange?.startDate ? parseDate(windowRange.startDate) : null;
    const end = windowRange?.endDate ? parseDate(windowRange.endDate) : null;

    const min = start ?? (dates.length ? Math.min(...dates) : Date.now());
    const max = end ?? (dates.length ? Math.max(...dates) : Date.now());

    return { min, max: max > min ? max : min + 24 * 60 * 60 * 1000 };
  }, [entries, windowRange]);

  const xFor = (dateValue) => {
    const ts = parseDate(dateValue);

    if (ts === null) {
      return PLOT_X0;
    }

    const ratio = (ts - domain.min) / (domain.max - domain.min);

    return PLOT_X0 + Math.min(Math.max(ratio, 0), 1) * (PLOT_X1 - PLOT_X0);
  };

  const maxDaily = useMemo(() => {
    let max = 0;

    entries.forEach((entry) => {
      (entry.points || []).forEach((point) => {
        max = Math.max(max, Number(point.inQty) || 0, Number(point.outQty) || 0);
      });
    });

    return max || 1;
  }, [entries]);

  const maxEventQty = useMemo(() => {
    let max = 0;

    entries.forEach((entry) => {
      (entry.events || []).forEach((event) => {
        max = Math.max(max, Number(event.qty) || 0);
      });
    });

    return max || 1;
  }, [entries]);

  const ticks = useMemo(() => {
    const count = 6;
    const span = domain.max - domain.min;
    const result = [];

    for (let index = 0; index <= count; index += 1) {
      const ts = domain.min + (span * index) / count;
      const date = new Date(ts);
      const label = `${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

      result.push({ x: PLOT_X0 + ((PLOT_X1 - PLOT_X0) * index) / count, label });
    }

    return result;
  }, [domain]);

  if (!entries.length) {
    return (
      <div className="flex h-40 items-center justify-center rounded-lg border border-dashed border-slate-300 text-sm text-slate-400 dark:border-slate-600">
        No product movement to plot in this window
      </div>
    );
  }

  const height = AXIS_H + entries.length * LANE_H + 12;

  const handleMouseMove = (event) => {
    const rect = containerRef.current?.getBoundingClientRect();

    if (!rect) {
      return;
    }

    setHover((current) =>
      current ? { ...current, x: event.clientX - rect.left, y: event.clientY - rect.top } : current,
    );
  };

  const tooltip = hover ? (
    <div
      className="pointer-events-none absolute z-30 w-64 rounded-lg border border-slate-700/60 bg-slate-900/95 p-3 text-xs text-slate-100 shadow-2xl"
      style={{
        left: Math.min(Math.max(hover.x + 14, 8), (containerRef.current?.clientWidth || 400) - 268),
        top: Math.max(hover.y - 12, 8),
      }}
    >
      <p className="flex items-center gap-2 font-semibold">
        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: hover.color }} />
        {hover.title}
      </p>
      <p className="mt-1 text-slate-300">{hover.lines[0]}</p>
      {hover.lines.slice(1).map((line) => (
        <p key={line} className="text-slate-400">
          {line}
        </p>
      ))}
    </div>
  ) : null;

  return (
    <div
      ref={containerRef}
      className="relative max-h-[520px] overflow-y-auto overflow-x-hidden rounded-lg border border-slate-200 bg-slate-50/60 dark:border-slate-700 dark:bg-slate-900/40"
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setHover(null)}
    >
      {tooltip}
      <svg
        viewBox={`0 0 ${VIEW_W} ${height}`}
        style={{ width: "100%", height: "auto" }}
        role="img"
        aria-label="Product movement timeline"
      >
        {ticks.map((tick) => (
          <g key={tick.label + tick.x}>
            <line x1={tick.x} y1={AXIS_H - 8} x2={tick.x} y2={height - 8} stroke={gridColor} strokeWidth="1" strokeDasharray="3 4" />
            <text x={tick.x} y={AXIS_H - 12} textAnchor="middle" fontSize="10" fill={mutedColor}>
              {tick.label}
            </text>
          </g>
        ))}

        {entries.map((entry, laneIndex) => {
          const laneTop = AXIS_H + laneIndex * LANE_H;
          const baseline = laneTop + BASELINE_OFFSET;
          const color = colorFor(entry.productId);
          const productName = entry.product?.name || `Product #${entry.productId}`;
          const sku = entry.product?.sku;

          return (
            <g key={entry.productId}>
              <line x1={PLOT_X0 - 8} y1={baseline} x2={PLOT_X1 + 8} y2={baseline} stroke={gridColor} strokeWidth="1" />

              <circle cx={LABEL_X + 12} cy={laneTop + 32} r="4" fill={color} />
              <text x={LABEL_X} y={laneTop + 30} textAnchor="end" fontSize="12" fontWeight="600" fill={textColor}>
                {productName.length > 30 ? `${productName.slice(0, 29)}…` : productName}
              </text>
              <text x={LABEL_X} y={laneTop + 44} textAnchor="end" fontSize="10" fill={mutedColor}>
                {sku ? `${sku} · ` : ""}
                {(entry.events || []).length} events
              </text>

              {(entry.points || []).map((point) => {
                const x = xFor(point.date);
                const inHeight = (Number(point.inQty) || 0) / maxDaily * MAX_BAR;
                const outHeight = (Number(point.outQty) || 0) / maxDaily * MAX_BAR;
                const barWidth = 5;

                return (
                  <g key={`${entry.productId}-${point.date}`}>
                    {inHeight > 0.4 ? (
                      <rect
                        x={x - barWidth / 2}
                        y={baseline - inHeight}
                        width={barWidth}
                        height={inHeight}
                        rx={1.5}
                        fill={color}
                        opacity={0.9}
                        style={{ cursor: "pointer" }}
                        onMouseEnter={() =>
                          setHover({
                            x: 0,
                            y: 0,
                            color,
                            title: productName,
                            lines: [
                              `${fmtDate(point.date)} · in ${fmtCompact(point.inQty)}`,
                              point.outQty ? `out ${fmtCompact(point.outQty)}` : "no outbound on this day",
                            ],
                          })
                        }
                      />
                    ) : null}
                    {outHeight > 0.4 ? (
                      <rect
                        x={x - barWidth / 2}
                        y={baseline}
                        width={barWidth}
                        height={outHeight}
                        rx={1.5}
                        fill={color}
                        opacity={0.4}
                        style={{ cursor: "pointer" }}
                        onMouseEnter={() =>
                          setHover({
                            x: 0,
                            y: 0,
                            color,
                            title: productName,
                            lines: [
                              `${fmtDate(point.date)} · out ${fmtCompact(point.outQty)}`,
                              point.inQty ? `in ${fmtCompact(point.inQty)}` : "no inbound on this day",
                            ],
                          })
                        }
                      />
                    ) : null}
                  </g>
                );
              })}

              {(entry.events || []).map((event, eventIndex) => {
                const x = xFor(event.date);
                const ratio = (Number(event.qty) || 0) / maxEventQty;
                const radius = 2.6 + ratio * 2.4;

                return (
                  <circle
                    key={`${entry.productId}-event-${eventIndex}`}
                    cx={x}
                    cy={baseline}
                    r={radius}
                    fill={color}
                    stroke={isDark ? "#0f172a" : "#ffffff"}
                    strokeWidth="1"
                    style={{ cursor: "pointer" }}
                    onMouseEnter={() =>
                      setHover({
                        x: 0,
                        y: 0,
                        color,
                        title: productName,
                        lines: [
                          `${fmtDate(event.date)} · ${event.label || typeLabel(event.type)}`,
                          `${fmtCompact(event.qty)} qty${event.counterparty ? ` · ${event.counterparty}` : ""}`,
                          event.referenceNo ? `Ref ${event.referenceNo}` : "",
                        ].filter(Boolean),
                      })
                    }
                  />
                );
              })}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
