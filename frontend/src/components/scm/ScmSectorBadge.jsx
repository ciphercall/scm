import React from "react";
import { sectorCodeOf } from "@/services/SectorService";

function resolveSectorName(value) {
  if (!value) {
    return "";
  }
  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }
  return String(
    value?.name || value?.salesPointName || value?.sectorName || "",
  );
}

/**
 * Code fallback: use an explicit `code` prop first, then whatever the
 * sector-ish payload already carries (`sectorCode` / `code`). Never falls back
 * to the local row id.
 */
function resolveSectorCode(code, value) {
  const fromProp =
    code === null || code === undefined || code === ""
      ? ""
      : sectorCodeOf({ sectorCode: code });
  if (fromProp !== "") {
    return fromProp;
  }

  return sectorCodeOf(value);
}

const toneClasses = {
  default:
    "bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-200",
  source:
    "bg-cyan-100 text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-200",
  destination:
    "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200",
};

const chipClasses = "ml-1 shrink-0 rounded bg-white/60 px-1 font-mono text-[10px] font-semibold tracking-tight text-slate-700 dark:bg-slate-900/50 dark:text-slate-200";

export default function ScmSectorBadge({
  name = "",
  code = "",
  variant = "default",
  className = "",
  title,
}) {
  const label = resolveSectorName(name);
  const codeLabel = resolveSectorCode(code, name);

  if (!label) {
    // Nothing but a code is still useful — show it rather than a blank dash.
    if (String(codeLabel) !== "") {
      return (
        <span
          className={`inline-flex max-w-full items-center rounded-full px-2 py-0.5 text-xs font-bold ${toneClasses[variant] || toneClasses.default} ${className}`}
          title={title || `Sector ${codeLabel}`}
        >
          <span className="truncate font-mono">{String(codeLabel)}</span>
        </span>
      );
    }

    return (
      <span
        className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${toneClasses[variant] || toneClasses.default} ${className}`}
        title={title}
      >
        —
      </span>
    );
  }

  return (
    <span
      className={`inline-flex max-w-full items-center rounded-full px-2 py-0.5 text-xs font-bold ${toneClasses[variant] || toneClasses.default} ${className}`}
      title={title || (String(codeLabel) !== "" ? `${label} (${codeLabel})` : label)}
    >
      <span className="truncate">{label}</span>
      {String(codeLabel) !== "" ? (
        <span className={chipClasses}>{String(codeLabel)}</span>
      ) : null}
    </span>
  );
}
