import React, { useMemo, useRef, useState } from "react";
import {
  fmtCompact,
  fmtCurrency,
  fmtDate,
  nodeTypeMeta,
  orderNodesForFlow,
} from "./stockInsightsUtils";

const MIN_RADIUS_X = 330;
const MIN_RADIUS_Y = 205;
const LABEL_SPACE_X = 210;
const LABEL_SPACE_Y = 112;
const NODE_RADIUS = 5.5;
const ACTIVE_NODE_RADIUS = 7;
const MAX_LABEL_CHARS = 26;
const MAX_PARALLEL_PULL = 0.85;

function safeId(value) {
  return String(value).replace(/[^a-zA-Z0-9]/g, "");
}

function moveToward(from, toward, distance) {
  const dx = toward.x - from.x;
  const dy = toward.y - from.y;
  const length = Math.hypot(dx, dy) || 1;

  return {
    x: from.x + (dx / length) * distance,
    y: from.y + (dy / length) * distance,
  };
}

export default function StockInsightsFlowMap({
  nodes = [],
  links = [],
  colorFor = () => "#94a3b8",
  productNameFor = () => "",
  isDark = false,
  selectedLinkId = null,
  onSelectLink,
}) {
  const containerRef = useRef(null);
  const [hover, setHover] = useState(null);
  const [isolatedNode, setIsolatedNode] = useState(null);

  const textColor = isDark ? "#e2e8f0" : "#0f172a";
  const mutedColor = isDark ? "#94a3b8" : "#64748b";
  const ringColor = isDark ? "rgba(148,163,184,0.22)" : "rgba(148,163,184,0.38)";

  const nodeByKey = useMemo(() => new Map(nodes.map((node) => [node.key, node])), [nodes]);

  // Traffic-weighted circular ordering: connected, heavy locations sit next to
  // each other so chords cross as little as possible.
  const orderedKeys = useMemo(
    () => orderNodesForFlow(nodes, links).filter((key) => nodeByKey.has(key)),
    [nodes, links, nodeByKey],
  );

  const geometry = useMemo(() => {
    const count = orderedKeys.length;

    if (!count) {
      return null;
    }

    const rx = Math.max(MIN_RADIUS_X, 9.2 * count);
    const ry = Math.max(MIN_RADIUS_Y, 5.8 * count);
    const width = (rx + LABEL_SPACE_X) * 2;
    const height = (ry + LABEL_SPACE_Y) * 2;
    const cx = width / 2;
    const cy = height / 2;

    const positions = new Map();
    orderedKeys.forEach((key, index) => {
      const theta = -Math.PI / 2 + (index * 2 * Math.PI) / count;

      positions.set(key, {
        theta,
        x: cx + rx * Math.cos(theta),
        y: cy + ry * Math.sin(theta),
      });
    });

    return { rx, ry, cx, cy, width, height, positions };
  }, [orderedKeys]);

  const maxQty = useMemo(
    () => links.reduce((max, link) => Math.max(max, Number(link.qty) || 0), 0) || 1,
    [links],
  );

  const preparedLinks = useMemo(() => {
    if (!geometry) {
      return [];
    }

    const parallelSeen = new Map();

    return links
      .map((link) => {
        const from = geometry.positions.get(link.from);
        const to = geometry.positions.get(link.to);

        if (!from || !to) {
          return null;
        }

        const pairKey = `${link.from}>${link.to}`;
        const parallelIndex = parallelSeen.get(pairKey) || 0;
        parallelSeen.set(pairKey, parallelIndex + 1);

        // Pull the control point toward the middle so chords curve inside the
        // ring; parallel product flows fan out instead of overlapping.
        const pull = Math.min(MAX_PARALLEL_PULL, 0.22 + parallelIndex * 0.16);
        const midX = (from.x + to.x) / 2;
        const midY = (from.y + to.y) / 2;
        const control = {
          x: midX + (geometry.cx - midX) * pull,
          y: midY + (geometry.cy - midY) * pull,
        };

        const width = Math.min(1.5 + 6.5 * Math.sqrt((Number(link.qty) || 0) / maxQty), 8);

        return {
          ...link,
          start: moveToward(from, control, NODE_RADIUS + 2),
          end: moveToward(to, control, NODE_RADIUS + 6),
          control,
          width,
        };
      })
      .filter(Boolean);
  }, [links, geometry, maxQty]);

  const colorsInUse = useMemo(() => {
    const colors = new Set(preparedLinks.map((link) => colorFor(link.productId)));

    return Array.from(colors);
  }, [preparedLinks, colorFor]);

  // Labels near the top/bottom apex sit on top of each other horizontally, so
  // they alternate between two rows (left → right) to stay readable.
  const apexLabelRows = useMemo(() => {
    const rows = new Map();

    if (!geometry) {
      return rows;
    }

    const topZone = [];
    const bottomZone = [];

    orderedKeys.forEach((key) => {
      const position = geometry.positions.get(key);

      if (!position) {
        return;
      }

      const cos = Math.cos(position.theta);

      if (Math.abs(cos) > 0.2) {
        return;
      }

      const entry = { key, cos };
      (Math.sin(position.theta) < 0 ? topZone : bottomZone).push(entry);
    });

    [topZone, bottomZone].forEach((zone) => {
      zone.sort((left, right) => right.cos - left.cos);
      zone.forEach((entry, index) => {
        rows.set(entry.key, index % 2);
      });
    });

    return rows;
  }, [geometry, orderedKeys]);

  const activeKey = hover?.type === "link" ? hover.link.id : null;
  const activeNode = hover?.type === "node" ? hover.key : isolatedNode;

  const linkOpacity = (link) => {
    if (selectedLinkId && selectedLinkId === link.id) {
      return 0.95;
    }

    if (activeKey && activeKey === link.id) {
      return 0.95;
    }

    if (activeNode) {
      return link.from === activeNode || link.to === activeNode ? 0.9 : 0.08;
    }

    if (selectedLinkId) {
      return 0.18;
    }

    return hover ? 0.35 : 0.55;
  };

  const handleMouseMove = (event) => {
    const rect = containerRef.current?.getBoundingClientRect();

    if (!rect) {
      return;
    }

    setHover((current) =>
      current
        ? { ...current, x: event.clientX - rect.left, y: event.clientY - rect.top }
        : current,
    );
  };

  const tooltip = hover ? (
    <div
      className="pointer-events-none absolute z-30 w-72 rounded-lg border border-slate-700/60 bg-slate-900/95 p-3 text-xs text-slate-100 shadow-2xl"
      style={{
        left: Math.min(Math.max(hover.x + 14, 8), (containerRef.current?.clientWidth || 400) - 296),
        top: Math.max(hover.y - 12, 8),
      }}
    >
      {hover.type === "link" ? (
        <>
          <p className="flex items-center gap-2 font-semibold">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: colorFor(hover.link.productId) }} />
            {productNameFor(hover.link.productId) || `Product #${hover.link.productId}`}
          </p>
          <p className="mt-1 text-slate-300">
            {nodeByKey.get(hover.link.from)?.label || hover.link.from}
            {" → "}
            {nodeByKey.get(hover.link.to)?.label || hover.link.to}
          </p>
          <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-slate-300">
            <span>Quantity</span>
            <span className="text-right font-semibold text-white">{fmtCompact(hover.link.qty)}</span>
            <span>Value</span>
            <span className="text-right font-semibold text-white">{fmtCurrency(hover.link.value)}</span>
            <span>Rows</span>
            <span className="text-right font-semibold text-white">{hover.link.movementCount}</span>
            <span>Window</span>
            <span className="text-right font-semibold text-white">
              {fmtDate(hover.link.firstDate)}
              {hover.link.lastDate && hover.link.lastDate !== hover.link.firstDate
                ? ` → ${fmtDate(hover.link.lastDate)}`
                : ""}
            </span>
          </div>
          {hover.link.breakdown?.length ? (
            <div className="mt-2 flex flex-wrap gap-1">
              {hover.link.breakdown.map((entry) => (
                <span key={entry.type} className="rounded-full bg-slate-700/70 px-2 py-0.5 text-[10px]">
                  {entry.label} · {fmtCompact(entry.qty)}
                </span>
              ))}
            </div>
          ) : null}
          <p className="mt-2 text-[10px] text-slate-400">Click the line to inspect and open the trace table</p>
        </>
      ) : (
        <>
          <p className="font-semibold">{hover.node.label}</p>
          <p className="mt-1 text-slate-300">
            Inbound {fmtCompact(hover.node.inboundQty)} · Outbound {fmtCompact(hover.node.outboundQty)}
          </p>
          {hover.node.currentQty !== undefined ? (
            <p className="text-slate-300">
              Current holdings {fmtCompact(hover.node.currentQty)} · {fmtCurrency(hover.node.currentValue)}
            </p>
          ) : null}
          <p className="mt-2 text-[10px] text-slate-400">Click the node to isolate its flows</p>
        </>
      )}
    </div>
  ) : null;

  if (!geometry || !preparedLinks.length) {
    return (
      <div className="flex h-40 items-center justify-center rounded-lg border border-dashed border-slate-300 text-sm text-slate-400 dark:border-slate-600">
        No flows match the current filters
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="relative max-h-[680px] overflow-auto rounded-lg border border-slate-200 bg-slate-50/60 dark:border-slate-700 dark:bg-slate-900/40"
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setHover(null)}
    >
      {tooltip}
      <svg
        viewBox={`0 0 ${geometry.width} ${geometry.height}`}
        style={{ width: "100%", height: "auto" }}
        role="img"
        aria-label="Product flow map"
      >
        <defs>
          {colorsInUse.map((color) => (
            <marker
              key={color}
              id={`insights-arrow-${safeId(color)}`}
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="5.5"
              markerHeight="5.5"
              orient="auto"
            >
              <path d="M 0 1 L 9 5 L 0 9 z" fill={color} />
            </marker>
          ))}
        </defs>

        <ellipse
          cx={geometry.cx}
          cy={geometry.cy}
          rx={geometry.rx}
          ry={geometry.ry}
          fill="none"
          stroke={ringColor}
          strokeWidth="1"
          strokeDasharray="3 5"
        />

        {preparedLinks.map((link) => {
          const color = colorFor(link.productId);
          const isActive = selectedLinkId === link.id || activeKey === link.id;

          return (
            <path
              key={link.id}
              d={`M ${link.start.x} ${link.start.y} Q ${link.control.x} ${link.control.y} ${link.end.x} ${link.end.y}`}
              fill="none"
              stroke={color}
              strokeWidth={isActive ? Math.max(link.width, 3) : link.width}
              strokeOpacity={linkOpacity(link)}
              markerEnd={`url(#insights-arrow-${safeId(color)})`}
              style={{ cursor: "pointer", transition: "stroke-opacity 150ms ease" }}
              onMouseEnter={() => setHover({ type: "link", link, x: 0, y: 0 })}
              onClick={() => {
                setIsolatedNode(null);
                onSelectLink?.(selectedLinkId === link.id ? null : link);
              }}
            />
          );
        })}

        {orderedKeys.map((key) => {
          const node = nodeByKey.get(key);
          const position = geometry.positions.get(key);

          if (!node || !position) {
            return null;
          }

          const meta = nodeTypeMeta(node.type);
          const isNodeActive = activeNode === key;
          const cos = Math.cos(position.theta);
          const sin = Math.sin(position.theta);
          const sideAnchored = Math.abs(cos) > 0.2;

          const labelX = geometry.cx + (geometry.rx + 14) * cos;
          const labelY = geometry.cy + (geometry.ry + 14) * sin;

          let anchor = "middle";
          let textX = labelX;
          let textY = labelY + 4;

          if (sideAnchored) {
            anchor = cos > 0 ? "start" : "end";
          } else {
            const row = apexLabelRows.get(key) || 0;

            textY = sin < 0 ? labelY - 6 - row * 15 : labelY + 15 + row * 15;
          }

          const name =
            node.label.length > MAX_LABEL_CHARS
              ? `${node.label.slice(0, MAX_LABEL_CHARS - 1)}…`
              : node.label;

          return (
            <g
              key={key}
              style={{ cursor: "pointer" }}
              onMouseEnter={() => setHover({ type: "node", node, x: 0, y: 0 })}
              onClick={() => {
                onSelectLink?.(null);
                setIsolatedNode(isolatedNode === key ? null : key);
              }}
            >
              <circle
                cx={position.x}
                cy={position.y}
                r={isNodeActive ? ACTIVE_NODE_RADIUS : NODE_RADIUS}
                fill={meta.color}
                stroke={textColor}
                strokeOpacity={0.15}
              />
              <text
                x={textX}
                y={textY}
                textAnchor={anchor}
                fontSize="12"
                fontWeight={isNodeActive ? 700 : 500}
                fill={isNodeActive ? meta.color : textColor}
              >
                {name}
              </text>
              {sideAnchored && node.currentQty !== undefined ? (
                <text x={textX} y={textY + 12} textAnchor={anchor} fontSize="10" fill={mutedColor}>
                  now {fmtCompact(node.currentQty)}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
