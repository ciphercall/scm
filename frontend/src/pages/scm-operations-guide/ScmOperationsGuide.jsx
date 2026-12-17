import React, { useMemo } from "react";
import { useSelector } from "react-redux";
import { ScmAccessScopeNotice, ScmPageHeader } from "@/components/scm";
import Icon from "@/components/ui/Icon";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import PrefetchNavLink from "@/prefetch/PrefetchNavLink";

const flowPhases = [
  {
    id: "foundation-access",
    label: "Foundation & Access",
    summary: "Define the business footprint, operational locations, and who can act inside the workflow.",
    next: "Procurement Planning",
    icon: "heroicons:building-office-2",
    accent: "from-sky-500/20 via-cyan-100 to-white dark:from-sky-500/15 dark:via-slate-900 dark:to-slate-900",
  },
  {
    id: "procurement-planning",
    label: "Procurement Planning",
    summary: "Capture demand, turn it into requisitions, and move into supplier-facing sourcing actions.",
    next: "Receiving & Settlement",
    icon: "heroicons:shopping-cart",
    accent: "from-emerald-500/20 via-emerald-100 to-white dark:from-emerald-500/15 dark:via-slate-900 dark:to-slate-900",
  },
  {
    id: "receiving-settlement",
    label: "Receiving & Settlement",
    summary: "Confirm what arrived, validate quality, and prepare supplier-facing financial follow-through.",
    next: "Inventory Control",
    icon: "heroicons:clipboard-document-check",
    accent: "from-amber-500/20 via-amber-100 to-white dark:from-amber-500/15 dark:via-slate-900 dark:to-slate-900",
  },
  {
    id: "inventory-control",
    label: "Inventory Control",
    summary: "Track stock by sector, move it, issue it, reserve it, and watch inventory pressure.",
    next: "Losses, Recovery & Exceptions",
    icon: "heroicons:cube",
    accent: "from-indigo-500/20 via-indigo-100 to-white dark:from-indigo-500/15 dark:via-slate-900 dark:to-slate-900",
  },
  {
    id: "loss-recovery",
    label: "Losses, Recovery & Exceptions",
    summary: "Handle quarantine, repair, scrap sales, wastage, vendor returns, warranty flows, and controlled disposal.",
    next: "Production & Audit",
    icon: "heroicons:shield-exclamation",
    accent: "from-rose-500/20 via-rose-100 to-white dark:from-rose-500/15 dark:via-slate-900 dark:to-slate-900",
  },
  {
    id: "production-audit",
    label: "Production & Audit",
    summary: "Convert materials to output, verify stock integrity, and keep leadership visibility current.",
    next: "Leadership Reporting",
    icon: "heroicons:wrench-screwdriver",
    accent: "from-violet-500/20 via-violet-100 to-white dark:from-violet-500/15 dark:via-slate-900 dark:to-slate-900",
  },
  {
    id: "leadership-reporting",
    label: "Leadership Reporting",
    summary: "Use dashboards, approvals, and reports to supervise the whole SCM operation end to end.",
    next: "Continuous operation",
    icon: "heroicons:chart-bar-square",
    accent: "from-teal-500/20 via-teal-100 to-white dark:from-teal-500/15 dark:via-slate-900 dark:to-slate-900",
  },
];

const operationSections = [
  {
    id: "foundation-access",
    eyebrow: "Stage 01",
    title: "Foundation & Access",
    description: "Start by shaping the business footprint, location structure, and access rules. These pages establish who can work in SCM and where activity belongs.",
    startsAfter: "Starting point",
    leadsTo: "Procurement Planning",
    surfaceClass: "border-sky-200/80 bg-[radial-gradient(circle_at_top_left,_rgba(14,165,233,0.18),_transparent_32%),linear-gradient(135deg,_rgba(255,255,255,0.98),_rgba(248,250,252,0.94))] dark:border-sky-500/20 dark:bg-[radial-gradient(circle_at_top_left,_rgba(14,165,233,0.16),_transparent_30%),linear-gradient(135deg,_rgba(15,23,42,0.96),_rgba(30,41,59,0.94))]",
    badgeClass: "bg-sky-500/10 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
    operations: [
      {
        title: "Companies",
        path: "/companies",
        icon: "heroicons:building-office-2",
        description: "Create the top-level business entity before assigning sectors, vendors, and transaction ownership.",
        focus: "Foundation setup",
      },
      {
        title: "Branch Footprint",
        path: "/sectors",
        icon: "heroicons:map-pin",
        description: "In the current SCM UI, operational branch coverage is represented through sector setup under the owning company rather than a separate branch master.",
        focus: "Location context",
        linkLabel: "Open sectors",
      },
      {
        title: "Sectors",
        path: "/sectors",
        icon: "heroicons:map",
        description: "Create the operational locations that own stock, requests, requisitions, receipts, and inventory movements.",
        focus: "Stock location setup",
      },
      {
        title: "Vendors",
        path: "/vendors",
        icon: "heroicons:truck",
        description: "Register supplier master records used throughout RFQ, quotation, purchase order, and supplier return work.",
        focus: "Supplier master",
      },
      {
        title: "Products",
        path: "/products-index",
        icon: "heroicons:cube",
        description: "Prepare the item catalog, categories, units, and related product definitions before operational demand starts.",
        focus: "Item master",
      },
      {
        title: "Permissions",
        path: "/permissions",
        icon: "heroicons:key",
        description: "Review the action-level permission matrix that controls visibility, approval power, and protected workflows.",
        focus: "Security baseline",
      },
      {
        title: "Roles",
        path: "/roles",
        icon: "heroicons:shield-check",
        description: "Assemble permission bundles that match buyer, approver, store, QC, finance, and admin responsibilities.",
        focus: "Role design",
      },
      {
        title: "Users",
        path: "/users",
        icon: "heroicons:user-group",
        description: "Assign roles to real users so the workflow can run with the correct visibility and approval authority.",
        focus: "User activation",
      },
    ],
  },
  {
    id: "procurement-planning",
    eyebrow: "Stage 02",
    title: "Procurement Planning",
    description: "Once setup is complete, demand moves from request to requisition and supplier sourcing. This is the commercial planning spine of the SCM UI.",
    startsAfter: "Foundation & Access",
    leadsTo: "Receiving & Settlement",
    surfaceClass: "border-emerald-200/80 bg-[radial-gradient(circle_at_top_left,_rgba(16,185,129,0.18),_transparent_32%),linear-gradient(135deg,_rgba(255,255,255,0.98),_rgba(248,250,252,0.94))] dark:border-emerald-500/20 dark:bg-[radial-gradient(circle_at_top_left,_rgba(16,185,129,0.16),_transparent_30%),linear-gradient(135deg,_rgba(15,23,42,0.96),_rgba(30,41,59,0.94))]",
    badgeClass: "bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
    operations: [
      {
        title: "Product Requests",
        path: "/product-requests",
        icon: "heroicons:document-plus",
        description: "Capture what is needed, for which sector, and with what urgency before formal procurement begins.",
        focus: "Demand capture",
      },
      {
        title: "Purchase Requisitions",
        path: "/purchase-requisitions",
        icon: "heroicons:clipboard-document-list",
        description: "Convert approved demand into a purchasing instruction that sourcing can process and track.",
        focus: "Internal buying request",
      },
      {
        title: "RFQ",
        path: "/rfqs",
        icon: "heroicons:paper-airplane",
        description: "Invite suppliers to quote against approved requisitions while preserving sourcing traceability.",
        focus: "Supplier solicitation",
      },
      {
        title: "Quotations",
        path: "/quotations",
        icon: "heroicons:scale",
        description: "Compare supplier responses, pricing, and compliance before awarding the supply decision.",
        focus: "Commercial evaluation",
      },
      {
        title: "Vendor Scorecards",
        path: "/vendor-scorecards",
        icon: "heroicons:chart-bar",
        description: "Review product-wise supplier performance, inspect factor history, and refresh persisted sourcing scorecards before awarding.",
        focus: "Supplier scoring",
      },
      {
        title: "Purchase Orders",
        path: "/purchase-orders",
        icon: "heroicons:shopping-bag",
        description: "Issue the commercial commitment that receiving, invoices, and downstream controls will reference.",
        focus: "Award and commitment",
      },
    ],
  },
  {
    id: "receiving-settlement",
    eyebrow: "Stage 03",
    title: "Receiving & Settlement",
    description: "After a purchase order is released, the operation moves through QC-first receiving: inspections complete first, GRN is adjusted from QC, accepted stock is auto-posted, and supplier settlement continues from the completed GRN.",
    startsAfter: "Procurement Planning",
    leadsTo: "Inventory Control",
    surfaceClass: "border-amber-200/80 bg-[radial-gradient(circle_at_top_left,_rgba(245,158,11,0.18),_transparent_32%),linear-gradient(135deg,_rgba(255,255,255,0.98),_rgba(248,250,252,0.94))] dark:border-amber-500/20 dark:bg-[radial-gradient(circle_at_top_left,_rgba(245,158,11,0.16),_transparent_30%),linear-gradient(135deg,_rgba(15,23,42,0.96),_rgba(30,41,59,0.94))]",
    badgeClass: "bg-amber-500/10 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
    operations: [
      {
        title: "QC Inspections",
        path: "/qc-inspections",
        icon: "heroicons:clipboard-document-check",
        description: "Start receiving from PO lines by completing inspections first; completed QC outcomes become the source for GRN creation and completion.",
        focus: "PO-first quality gate",
      },
      {
        title: "GRN",
        path: "/grn",
        icon: "heroicons:archive-box-arrow-down",
        description: "Generate and complete GRN from QC outcomes; the same completion step posts accepted stock and unlocks invoice handoff.",
        focus: "QC-driven receipt completion",
      },
      {
        title: "Supplier Invoices",
        path: "/supplier-invoices",
        icon: "heroicons:receipt-percent",
        description: "Use one-click prefilled invoice generation from completed GRNs so settled quantities stay aligned with accepted stock posting.",
        focus: "One-click settlement handoff",
      },
      {
        title: "Approval Inbox",
        path: "/scm-approvals",
        icon: "heroicons:check-badge",
        description: "Handle the pending decision queue across requests, requisitions, purchasing, inventory exceptions, and other gated actions.",
        focus: "Decision control",
      },
    ],
  },
  {
    id: "inventory-control",
    eyebrow: "Stage 04",
    title: "Inventory Control",
    description: "Once stock is inside the system, the focus turns to visibility, movement, reservation, issuance, and operational protection by sector.",
    startsAfter: "Receiving & Settlement",
    leadsTo: "Losses, Recovery & Exceptions",
    surfaceClass: "border-indigo-200/80 bg-[radial-gradient(circle_at_top_left,_rgba(99,102,241,0.18),_transparent_32%),linear-gradient(135deg,_rgba(255,255,255,0.98),_rgba(248,250,252,0.94))] dark:border-indigo-500/20 dark:bg-[radial-gradient(circle_at_top_left,_rgba(99,102,241,0.16),_transparent_30%),linear-gradient(135deg,_rgba(15,23,42,0.96),_rgba(30,41,59,0.94))]",
    badgeClass: "bg-indigo-500/10 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300",
    operations: [
      {
        title: "Stock Dashboard",
        path: "/dashboard-hub?tab=inventory",
        icon: "heroicons:chart-pie",
        description: "Monitor usable stock, reservation pressure, sector health, and current inventory readiness.",
        focus: "Operational overview",
      },
      {
        title: "Current Stock",
        path: "/stock-current",
        icon: "heroicons:squares-2x2",
        description: "Review current item balances by product and sector before taking movement or replenishment decisions.",
        focus: "Live balances",
      },
      {
        title: "Stock Adjustments",
        path: "/stock-adjustments",
        icon: "heroicons:adjustments-horizontal",
        description: "Manually increase, decrease, or set quantity on any stock record (condition/pool) with an audit reason; posts immediately to the ledger.",
        focus: "Immediate correction",
      },
      {
        title: "Stock Ledger",
        path: "/stock-ledger",
        icon: "heroicons:queue-list",
        description: "Trace the transaction-by-transaction movement history that produced present inventory balances.",
        focus: "Movement history",
      },
      {
        title: "Stock Valuation",
        path: "/stock-valuations",
        icon: "heroicons:banknotes",
        description: "Translate physical stock into financial value so inventory exposure is visible and reviewable.",
        focus: "Value control",
      },
      {
        title: "Stock Reservations",
        path: "/stock-reservations",
        icon: "heroicons:bookmark-square",
        description: "Hold stock for known upcoming work so execution teams do not compete over the same inventory.",
        focus: "Future allocation",
      },
      {
        title: "Stock Transfers",
        path: "/stock-transfers",
        icon: "heroicons:arrows-right-left",
        description: "Move inventory between sectors while preserving traceability and approval discipline.",
        focus: "Inter-sector movement",
      },
      {
        title: "Stock Issues",
        path: "/stock-issues",
        icon: "heroicons:arrow-up-on-square-stack",
        description: "Release stock for consumption, project use, or downstream activity from the correct sector.",
        focus: "Controlled issue",
      },
      {
        title: "Material Returns",
        path: "/material-returns",
        icon: "heroicons:arrow-uturn-left",
        description: "Bring unused or recoverable materials back into stock with a documented transaction trail.",
        focus: "Return to stock",
      },
      {
        title: "Stock Alerts",
        path: "/stock-alerts",
        icon: "heroicons:bell-alert",
        description: "Surface low stock, expiry, and attention-required inventory conditions before they turn into disruption.",
        focus: "Risk monitoring",
      },
    ],
  },
  {
    id: "loss-recovery",
    eyebrow: "Stage 05",
    title: "Losses, Recovery & Exceptions",
    description: "These pages control the edge cases of inventory life: loss, claim, return, and final removal from usable stock.",
    startsAfter: "Inventory Control",
    leadsTo: "Production & Audit",
    surfaceClass: "border-rose-200/80 bg-[radial-gradient(circle_at_top_left,_rgba(244,63,94,0.18),_transparent_32%),linear-gradient(135deg,_rgba(255,255,255,0.98),_rgba(248,250,252,0.94))] dark:border-rose-500/20 dark:bg-[radial-gradient(circle_at_top_left,_rgba(244,63,94,0.16),_transparent_30%),linear-gradient(135deg,_rgba(15,23,42,0.96),_rgba(30,41,59,0.94))]",
    badgeClass: "bg-rose-500/10 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
    operations: [
      {
        title: "Recheck",
        path: "/quarantine",
        icon: "heroicons:beaker",
        description: "Isolate damaged, defective, or suspect stock into quarantine and triage each item toward repair, scrap sale, wastage, or return to inventory.",
        focus: "Stock isolation & triage",
      },
      {
        title: "Repair Orders",
        path: "/repair-orders",
        icon: "heroicons:wrench-screwdriver",
        description: "Schedule internal or external repairs for quarantined items and track outcomes until repaired stock returns to inventory.",
        focus: "Repair tracking",
      },
      {
        title: "Scrap Sales",
        path: "/scrap-sales",
        icon: "heroicons:scale",
        description: "Sell recoverable quarantine items as scrap to registered buyers, track delivery and payment, and record scrap revenue in accounts.",
        focus: "Scrap revenue recovery",
      },
      {
        title: "Wastage",
        path: "/wastage",
        icon: "heroicons:fire",
        description: "Document damaged, spoiled, or irrecoverable stock so inventory balances stay honest.",
        focus: "Recorded loss",
      },
      {
        title: "Vendor Returns",
        path: "/vendor-returns",
        icon: "heroicons:arrow-path-rounded-square",
        description: "Send unacceptable or recoverable goods back to the supplier and retain the reverse trail.",
        focus: "Supplier recovery",
      },
      {
        title: "Warranty Claims",
        path: "/warranty-claims",
        icon: "heroicons:shield-check",
        description: "Track post-receipt defects and claim workflows that need supplier or service-center follow-up.",
        focus: "Claim handling",
      },
      {
        title: "Disposal",
        path: "/disposal",
        icon: "heroicons:trash",
        description: "Approve and record final stock removal when recovery is no longer commercially or operationally valid.",
        focus: "Final write-off",
      },
    ],
  },
  {
    id: "production-audit",
    eyebrow: "Stage 06",
    title: "Production & Audit",
    description: "Manufacturing and control functions use these pages to convert materials into output and verify the stock record against reality.",
    startsAfter: "Losses, Recovery & Exceptions",
    leadsTo: "Leadership Reporting",
    surfaceClass: "border-violet-200/80 bg-[radial-gradient(circle_at_top_left,_rgba(139,92,246,0.18),_transparent_32%),linear-gradient(135deg,_rgba(255,255,255,0.98),_rgba(248,250,252,0.94))] dark:border-violet-500/20 dark:bg-[radial-gradient(circle_at_top_left,_rgba(139,92,246,0.16),_transparent_30%),linear-gradient(135deg,_rgba(15,23,42,0.96),_rgba(30,41,59,0.94))]",
    badgeClass: "bg-violet-500/10 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
    operations: [
      {
        title: "Bill of Materials",
        path: "/bom",
        icon: "heroicons:square-3-stack-3d",
        description: "Define the component structure needed to build finished output in a controlled way.",
        focus: "Material recipe",
      },
      {
        title: "Work Orders",
        path: "/work-orders",
        icon: "heroicons:wrench",
        description: "Release and execute production instructions against approved material definitions.",
        focus: "Production execution",
      },
      {
        title: "Production Output",
        path: "/production-output",
        icon: "heroicons:arrow-trending-up",
        description: "Capture finished output and close the loop between consumed materials and produced goods.",
        focus: "Finished goods capture",
      },
      {
        title: "Cycle Count",
        path: "/cycle-count",
        icon: "heroicons:clipboard-document-list",
        description: "Periodically verify the physical count against system stock and route variances through review.",
        focus: "Inventory audit",
      },
    ],
  },
  {
    id: "leadership-reporting",
    eyebrow: "Stage 07",
    title: "Leadership Reporting",
    description: "This final layer gives supervisors and decision makers a concise control surface for approvals, KPIs, bottlenecks, and reporting outputs.",
    startsAfter: "Production & Audit",
    leadsTo: "Continuous operation",
    surfaceClass: "border-teal-200/80 bg-[radial-gradient(circle_at_top_left,_rgba(20,184,166,0.18),_transparent_32%),linear-gradient(135deg,_rgba(255,255,255,0.98),_rgba(248,250,252,0.94))] dark:border-teal-500/20 dark:bg-[radial-gradient(circle_at_top_left,_rgba(20,184,166,0.16),_transparent_30%),linear-gradient(135deg,_rgba(15,23,42,0.96),_rgba(30,41,59,0.94))]",
    badgeClass: "bg-teal-500/10 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300",
    operations: [
      {
        title: "SCM Dashboard",
        path: "/dashboard-hub?tab=overview",
        icon: "heroicons:chart-bar-square",
        description: "See high-level SCM readiness, master-data health, approval workload, and operational activity in one place.",
        focus: "Executive overview",
      },
      {
        title: "SCM Reports",
        path: "/dashboard-hub?tab=reports",
        icon: "heroicons:presentation-chart-line",
        description: "Review filtered operational summaries across company, sector, vendor, product, status, and date scope.",
        focus: "Management reporting",
      },
      {
        title: "Payable Queue",
        path: "/payable-queue",
        icon: "heroicons:credit-card",
        description: "Follow invoice approval and payment-readiness signals so purchasing and finance stay aligned.",
        focus: "Payment oversight",
      },
      {
        title: "Approval Inbox",
        path: "/scm-approvals",
        icon: "heroicons:clipboard-document",
        description: "Resolve pending actions quickly so the rest of the lifecycle does not stall at control points.",
        focus: "Workflow continuity",
      },
    ],
  },
];

function OperationCard({ operation }) {
  return (
    <PrefetchNavLink
      to={operation.path}
      className="group relative flex h-full flex-col overflow-hidden rounded-[26px] border border-white/70 bg-white/82 p-5 shadow-[0_24px_60px_-42px_rgba(15,23,42,0.6)] backdrop-blur transition duration-300 hover:-translate-y-1 hover:border-slate-300/80 hover:shadow-[0_32px_80px_-42px_rgba(15,23,42,0.5)] dark:border-slate-700/70 dark:bg-slate-900/78 dark:hover:border-slate-500/70"
    >
      <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-slate-900/80 via-cyan-500/60 to-emerald-500/50 dark:from-white/80 dark:via-cyan-400/60 dark:to-emerald-400/50" />
      <div className="absolute -right-10 -top-10 h-24 w-24 rounded-full bg-slate-200/70 blur-2xl transition duration-300 group-hover:bg-cyan-200/70 dark:bg-slate-700/60 dark:group-hover:bg-cyan-500/20" />

      <div className="relative flex h-full flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-white dark:bg-white dark:text-slate-900">
            <Icon icon={operation.icon} className="text-xl" />
          </div>
          <span className="rounded-full bg-slate-900/5 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-slate-600 dark:bg-white/5 dark:text-slate-300">
            {operation.focus}
          </span>
        </div>

        <div>
          <h4 className="text-lg font-black tracking-tight text-slate-900 transition group-hover:text-cyan-700 dark:text-white dark:group-hover:text-cyan-300">
            {operation.title}
          </h4>
          <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">{operation.description}</p>
        </div>

        <div className="mt-auto flex items-center justify-between gap-3 pt-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
          <span>{operation.linkLabel || "Open page"}</span>
          <Icon icon="heroicons:arrow-up-right" className="text-lg transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </div>
      </div>
    </PrefetchNavLink>
  );
}

function PhaseNavigatorLink({ phase, index, operationCount }) {
  return (
    <a
      href={`#${phase.id}`}
      className={`group rounded-[24px] border border-slate-200/80 bg-gradient-to-br ${phase.accent} p-4 transition hover:-translate-y-0.5 hover:border-slate-300/80 dark:border-slate-700/70`}
    >
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-white dark:bg-white dark:text-slate-900">
          <Icon icon={phase.icon} className="text-lg" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
            <span>{String(index + 1).padStart(2, "0")}</span>
            <span>{operationCount} pages</span>
          </div>
          <h5 className="mt-1 text-base font-black tracking-tight text-slate-900 dark:text-white">{phase.label}</h5>
          <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">{phase.summary}</p>
          <div className="mt-3 inline-flex rounded-full bg-white/80 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-600 dark:bg-slate-900/70 dark:text-slate-300">
            Next: {phase.next}
          </div>
        </div>
      </div>
    </a>
  );
}

export default function ScmOperationsGuide() {
  const { user } = useSelector((state) => state.auth);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender([permissions.scmDashboard.read], user?.permissions || []);
  const canReadVendorScorecards = authorizationService.canRender([permissions.vendorScorecard.read], user?.permissions || []);
  const totalOperations = operationSections.reduce((count, section) => count + section.operations.length, 0);
  const phaseOperationCounts = useMemo(
    () => operationSections.reduce((countMap, section) => ({ ...countMap, [section.id]: section.operations.length }), {}),
    []
  );
  const sectionHighlights = useMemo(
    () =>
      operationSections.map((section) => ({
        id: section.id,
        eyebrow: section.eyebrow,
        title: section.title,
        startsAfter: section.startsAfter,
        leadsTo: section.leadsTo,
        count: section.operations.length,
      })),
    []
  );
  const busiestStage = useMemo(
    () =>
      operationSections.reduce(
        (largest, section) => (section.operations.length > largest.operations.length ? section : largest),
        operationSections[0]
      ),
    []
  );

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="SCM operations guide access required"
        message="This account does not have the SCM overview permission needed to open the operations guide."
      />
    );
  }

  return (
    <div className="space-y-5 pb-8">
      <ScmPageHeader
        title="SCM Operations Guide"
        subtitle="A compact lifecycle map for onboarding, handoff review, and direct jumps into the correct SCM page."
      >
        <PrefetchNavLink
          to="/dashboard-hub?tab=overview"
          className="inline-flex items-center gap-2 rounded-2xl border border-white/70 bg-white/85 px-4 py-2.5 text-sm font-semibold text-slate-900 shadow-sm backdrop-blur transition hover:-translate-y-0.5 hover:bg-white dark:border-slate-700/70 dark:bg-slate-900/80 dark:text-white dark:hover:bg-slate-800"
        >
          <Icon icon="heroicons:chart-bar-square" className="text-base" />
          Open dashboard
        </PrefetchNavLink>
        <PrefetchNavLink
          to="/dashboard-hub?tab=reports"
          className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-slate-900/20 transition hover:-translate-y-0.5 hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100"
        >
          <Icon icon="heroicons:presentation-chart-line" className="text-base" />
          Open reports
        </PrefetchNavLink>
        {canReadVendorScorecards && (
          <PrefetchNavLink
            to="/vendor-scorecards"
            className="inline-flex items-center gap-2 rounded-2xl border border-cyan-200/80 bg-cyan-50/90 px-4 py-2.5 text-sm font-semibold text-cyan-800 shadow-sm transition hover:-translate-y-0.5 hover:bg-cyan-100 dark:border-cyan-500/30 dark:bg-cyan-500/10 dark:text-cyan-200 dark:hover:bg-cyan-500/15"
          >
            <Icon icon="heroicons:chart-bar" className="text-base" />
            Open vendor scorecards
          </PrefetchNavLink>
        )}
      </ScmPageHeader>

      <section className="relative overflow-hidden rounded-[34px] border border-slate-200/80 bg-[radial-gradient(circle_at_top_left,_rgba(14,165,233,0.22),_transparent_26%),radial-gradient(circle_at_bottom_right,_rgba(16,185,129,0.16),_transparent_24%),linear-gradient(140deg,_rgba(255,255,255,0.99),_rgba(248,250,252,0.94))] p-6 shadow-[0_32px_90px_-44px_rgba(15,23,42,0.55)] dark:border-slate-700/80 dark:bg-[radial-gradient(circle_at_top_left,_rgba(14,165,233,0.16),_transparent_25%),radial-gradient(circle_at_bottom_right,_rgba(16,185,129,0.12),_transparent_22%),linear-gradient(140deg,_rgba(15,23,42,0.97),_rgba(30,41,59,0.94))] sm:p-8">
        <div className="absolute -left-10 top-0 h-40 w-40 rounded-full bg-cyan-300/20 blur-3xl dark:bg-cyan-500/10" />
        <div className="absolute bottom-0 right-0 h-48 w-48 rounded-full bg-emerald-300/20 blur-3xl dark:bg-emerald-500/10" />

        <div className="relative grid gap-6 xl:grid-cols-[1.25fr_0.95fr]">
          <div>
            <div className="inline-flex rounded-full bg-white/75 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.24em] text-cyan-700 shadow-sm ring-1 ring-slate-200/80 backdrop-blur dark:bg-slate-900/75 dark:text-cyan-300 dark:ring-slate-700/70">
              Full lifecycle overview
            </div>
            <h3 className="mt-4 max-w-4xl text-3xl font-black tracking-tight text-slate-900 dark:text-white sm:text-5xl">
              One guide that shows sequence, handoff, and the exact page users should open next.
            </h3>
            <p className="mt-4 max-w-3xl text-sm leading-7 text-slate-600 dark:text-slate-300 sm:text-base">
              Use this page as the SCM process atlas. Teams can read the lifecycle in order during onboarding, jump directly to a stage during live operations, and confirm what comes before and after any module before making changes.
            </p>

            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              <div className="rounded-[24px] border border-white/70 bg-white/80 p-5 backdrop-blur dark:border-slate-700/70 dark:bg-slate-900/75">
                <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Lifecycle stages</p>
                <div className="mt-2 text-3xl font-black text-slate-900 dark:text-white">{flowPhases.length}</div>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">A directed journey from setup to reporting.</p>
              </div>
              <div className="rounded-[24px] border border-white/70 bg-white/80 p-5 backdrop-blur dark:border-slate-700/70 dark:bg-slate-900/75">
                <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Linked surfaces</p>
                <div className="mt-2 text-3xl font-black text-slate-900 dark:text-white">{totalOperations}</div>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Operational pages that users can open directly from this guide.</p>
              </div>
              <div className="rounded-[24px] border border-white/70 bg-white/80 p-5 backdrop-blur dark:border-slate-700/70 dark:bg-slate-900/75">
                <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Location model</p>
                <div className="mt-2 text-xl font-black text-slate-900 dark:text-white">Sector-aligned</div>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Current SCM scope models operational branches through company and sector setup rather than a separate branch master page.</p>
              </div>
            </div>

            <div className="mt-6 grid gap-3 md:grid-cols-3">
              <div className="rounded-[22px] border border-white/70 bg-white/78 p-4 backdrop-blur dark:border-slate-700/70 dark:bg-slate-900/72">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Read in order</p>
                <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">Follow the stages from top to bottom when onboarding a new user or reviewing process coverage.</p>
              </div>
              <div className="rounded-[22px] border border-white/70 bg-white/78 p-4 backdrop-blur dark:border-slate-700/70 dark:bg-slate-900/72">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Jump by stage</p>
                <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">Use the lifecycle compass to move straight to the stage you need without scrolling the whole guide first.</p>
              </div>
              <div className="rounded-[22px] border border-white/70 bg-white/78 p-4 backdrop-blur dark:border-slate-700/70 dark:bg-slate-900/72">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Open live pages</p>
                <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">Each card below links directly to the mounted route so users can move from guidance to execution instantly.</p>
              </div>
            </div>
          </div>

          <div className="rounded-[30px] border border-white/70 bg-white/78 p-5 shadow-sm backdrop-blur dark:border-slate-700/70 dark:bg-slate-900/78">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-500 dark:text-slate-400">Lifecycle compass</p>
                <h4 className="mt-1 text-xl font-black tracking-tight text-slate-900 dark:text-white">Navigate by phase</h4>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-900 text-white dark:bg-white dark:text-slate-900">
                <Icon icon="heroicons:command-line" className="text-lg" />
              </div>
            </div>

            <div className="mt-5 grid gap-3">
              {flowPhases.map((phase, index) => (
                <PhaseNavigatorLink
                  key={phase.id}
                  phase={phase}
                  index={index}
                  operationCount={phaseOperationCounts[phase.id] || 0}
                />
              ))}
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-[0.84fr_1.16fr]">
        <aside className="space-y-5 xl:sticky xl:top-24 xl:self-start">
          <section className="rounded-[30px] border border-slate-200/80 bg-white/92 p-5 shadow-[0_24px_55px_-36px_rgba(15,23,42,0.45)] dark:border-slate-700/80 dark:bg-slate-900/90">
            <div>
              <div className="mb-2 inline-flex rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                Stage planner
              </div>
              <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">Quick stage index</h3>
              <p className="mt-1 text-sm leading-6 text-slate-500 dark:text-slate-400">
                See which stage to open, what it follows, and how many live pages sit inside that stage.
              </p>
            </div>

            <div className="mt-4 space-y-3">
              {sectionHighlights.map((section) => (
                <a
                  key={section.id}
                  href={`#${section.id}`}
                  className="block rounded-[22px] border border-slate-200/80 bg-slate-50/90 p-4 transition hover:-translate-y-0.5 hover:border-slate-300/80 dark:border-slate-700/80 dark:bg-slate-950/40 dark:hover:border-slate-500/70"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                      {section.eyebrow}
                    </span>
                    <span className="rounded-full bg-slate-900/5 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-600 dark:bg-white/5 dark:text-slate-300">
                      {section.count} pages
                    </span>
                  </div>
                  <h4 className="mt-2 text-base font-black tracking-tight text-slate-900 dark:text-white">{section.title}</h4>
                  <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">
                    After {section.startsAfter}. Next {section.leadsTo}.
                  </p>
                </a>
              ))}
            </div>
          </section>

          <section className="rounded-[30px] border border-slate-200/80 bg-white/92 p-5 shadow-[0_24px_55px_-36px_rgba(15,23,42,0.45)] dark:border-slate-700/80 dark:bg-slate-900/90">
            <div>
              <div className="mb-2 inline-flex rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                Reading notes
              </div>
              <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">How to use this guide</h3>
            </div>

            <div className="mt-4 space-y-3">
              <div className="rounded-[22px] border border-slate-200/80 bg-slate-50/90 p-4 dark:border-slate-700/80 dark:bg-slate-950/40">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Widest stage</p>
                <p className="mt-2 text-sm font-semibold text-slate-800 dark:text-slate-100">{busiestStage.title}</p>
                <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">This stage contains {busiestStage.operations.length} linked pages, so it usually needs the most onboarding attention.</p>
              </div>

              <div className="rounded-[22px] border border-slate-200/80 bg-slate-50/90 p-4 dark:border-slate-700/80 dark:bg-slate-950/40">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Use with dashboard</p>
                <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">Open the dashboard when you want live counts and approval pressure. Use this guide when you need process order and page routing.</p>
              </div>

              <div className="rounded-[22px] border border-slate-200/80 bg-slate-50/90 p-4 dark:border-slate-700/80 dark:bg-slate-950/40">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Vendor scorecards</p>
                <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
                  {canReadVendorScorecards
                    ? "Vendor scorecards are part of procurement planning and the shortcut is available in the header for direct access."
                    : "Vendor scorecards remain part of procurement planning, but the dedicated shortcut stays hidden until vendor scorecard read permission is granted."}
                </p>
              </div>
            </div>
          </section>
        </aside>

        <div className="space-y-5">
          {operationSections.map((section) => (
            <section
              key={section.id}
              id={section.id}
              className={`scroll-mt-24 relative overflow-hidden rounded-[34px] border p-6 shadow-[0_32px_90px_-55px_rgba(15,23,42,0.55)] ${section.surfaceClass} sm:p-8`}
            >
              <div className="relative">
                <div className="flex flex-col gap-6 xl:flex-row xl:items-start xl:justify-between">
                  <div className="max-w-3xl">
                    <div className={`inline-flex rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.22em] ${section.badgeClass}`}>
                      {section.eyebrow}
                    </div>
                    <h3 className="mt-4 text-3xl font-black tracking-tight text-slate-900 dark:text-white sm:text-4xl">{section.title}</h3>
                    <p className="mt-3 text-sm leading-7 text-slate-600 dark:text-slate-300 sm:text-base">{section.description}</p>

                    <div className="mt-5 flex flex-wrap gap-2">
                      {section.operations.slice(0, 4).map((operation) => (
                        <span
                          key={`${section.id}-${operation.title}-chip`}
                          className="rounded-full border border-white/70 bg-white/80 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-600 backdrop-blur dark:border-slate-700/70 dark:bg-slate-900/75 dark:text-slate-300"
                        >
                          {operation.title}
                        </span>
                      ))}
                      {section.operations.length > 4 && (
                        <span className="rounded-full border border-white/70 bg-white/80 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-600 backdrop-blur dark:border-slate-700/70 dark:bg-slate-900/75 dark:text-slate-300">
                          +{section.operations.length - 4} more
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3 xl:min-w-[390px] xl:max-w-[420px]">
                    <div className="rounded-[24px] border border-white/70 bg-white/80 p-4 backdrop-blur dark:border-slate-700/70 dark:bg-slate-900/75">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Comes after</p>
                      <div className="mt-2 text-lg font-black text-slate-900 dark:text-white">{section.startsAfter}</div>
                    </div>
                    <div className="rounded-[24px] border border-white/70 bg-white/80 p-4 backdrop-blur dark:border-slate-700/70 dark:bg-slate-900/75">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Leads into</p>
                      <div className="mt-2 text-lg font-black text-slate-900 dark:text-white">{section.leadsTo}</div>
                    </div>
                    <div className="rounded-[24px] border border-white/70 bg-white/80 p-4 backdrop-blur dark:border-slate-700/70 dark:bg-slate-900/75">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Linked pages</p>
                      <div className="mt-2 text-lg font-black text-slate-900 dark:text-white">{section.operations.length}</div>
                    </div>
                  </div>
                </div>

                <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {section.operations.map((operation) => (
                    <OperationCard key={`${section.id}-${operation.title}`} operation={operation} />
                  ))}
                </div>
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}