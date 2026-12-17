import {
  ClipboardDocumentListIcon,
  BanknotesIcon,
  DocumentTextIcon,
  TruckIcon,
  CheckBadgeIcon,
  ExclamationTriangleIcon,
  ArchiveBoxIcon,
  ClockIcon,
} from "@heroicons/react/24/outline";
import { fmt, cur } from "./constants.js";

// Same vibrant, high-saturation gradient set as the Inventory & Stock
// Dashboard's KPI cards (blue / purple / orange / pink / indigo / magenta /
// green / teal), cycled per card so a long KPI row stays colourful.
const GRADIENTS = [
  "bg-gradient-to-br from-sky-500 to-blue-600",
  "bg-gradient-to-br from-violet-500 to-purple-600",
  "bg-gradient-to-br from-orange-400 to-amber-500",
  "bg-gradient-to-br from-rose-500 to-pink-600",
  "bg-gradient-to-br from-indigo-500 to-blue-700",
  "bg-gradient-to-br from-fuchsia-500 to-purple-700",
  "bg-gradient-to-br from-emerald-500 to-green-600",
  "bg-gradient-to-br from-cyan-500 to-teal-600",
];

const ICONS = [
  ClipboardDocumentListIcon,
  BanknotesIcon,
  DocumentTextIcon,
  TruckIcon,
  CheckBadgeIcon,
  ExclamationTriangleIcon,
  ArchiveBoxIcon,
  ClockIcon,
];

/**
 * CompactStatCards
 *
 * Small, dense KPI row rendered as colourful gradient tiles (like the
 * Inventory & Stock Dashboard's cards) instead of flat gray boxes.
 *
 * @param {{key:string,label:string,value:number,isCurrency?:boolean,isPercent?:boolean}[]} cards
 * @param {number} [columns] tailwind grid column count hint (lg breakpoint)
 */
export default function CompactStatCards({ cards = [], columns = 8 }) {
  const gridClass =
    columns >= 8
      ? "grid-cols-2 sm:grid-cols-4 lg:grid-cols-8"
      : columns >= 6
        ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-6"
        : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4";

  return (
    <div className={`grid ${gridClass} gap-3`}>
      {cards.map((c, i) => {
        const Icon = ICONS[i % ICONS.length];
        return (
          <div
            key={c.key}
            className={`relative overflow-hidden rounded-xl p-3 text-white shadow-md ${GRADIENTS[i % GRADIENTS.length]}`}
          >
            <Icon className="absolute -right-2 -top-2 h-14 w-14 text-white/15" />
            <p className="relative truncate text-[10px] font-medium uppercase tracking-wide text-white/80">
              {c.label}
            </p>
            <p className="relative mt-1 text-lg font-bold leading-tight">
              {c.isPercent ? `${fmt(c.value)}%` : c.isCurrency ? cur(c.value) : fmt(c.value)}
            </p>
          </div>
        );
      })}
    </div>
  );
}