// data.js
import permissions from "@/constant/permissions"; // adjust path as needed

import stockAlerts from "@/assets/images/quickLogo/stock.png";
import stockDashboard from "@/assets/images/quickLogo/stock-alert.png";
import quotation from "@/assets/images/quickLogo/pricing.png";

import {
  ClipboardDocumentListIcon,
  DocumentMagnifyingGlassIcon,
  ShoppingCartIcon,
  ClipboardDocumentCheckIcon,
  ArchiveBoxArrowDownIcon,
  ArrowsRightLeftIcon,
  InboxArrowDownIcon,
  DocumentTextIcon,
  ArrowUpTrayIcon,
  ArrowUturnLeftIcon,
  WrenchScrewdriverIcon,
   ArrowPathIcon,
  CubeIcon,
} from "@heroicons/react/24/outline";

export const scmData = [
  {
    id: 3,
    title: "Quotations",
    logo: quotation,
    color: "bg-gradient-to-r from-cyan-400 via-blue-500 to-indigo-600",
    http: "/quotation-create",
    permission: permissions.quotation.read,
  },
  {
    id: 4,
    title: "Stock Inventory",
    logo: stockDashboard,
    color: "bg-gradient-to-r from-sky-400 via-indigo-500 to-violet-600",
    http: "/dashboard-hub?tab=inventory",
    permission: permissions.dashboardHub.tabInventory,
  },
  // {
  //   id: 5,
  //   title: "Stock Alerts",
  //   logo: stockAlerts,
  //   color: "bg-gradient-to-r from-yellow-400 via-pink-500 to-indigo-600",
  //   http: "/stock-alerts",
  //   permission: permissions.stockManagement.read,
  // },
  {
    id: 6,
    title: "Product Request",
    icon: ClipboardDocumentListIcon,
    color: "bg-gradient-to-r from-lime-400 via-green-500 to-emerald-600",
    http: "/product-request-create",
    permission: permissions.productRequest.read,
  },
  {
    id: 7,
    title: "Purchase Requisition",
    icon: DocumentMagnifyingGlassIcon,
    color: "bg-gradient-to-r from-amber-400 via-orange-500 to-red-600",
    http: "/purchase-requisition-create",
    permission: permissions.purchaseRequisition.read,
  },
  {
    id: 8,
    title: "Purchase Order",
    icon: ShoppingCartIcon,
    color: "bg-gradient-to-r from-blue-400 via-cyan-500 to-teal-600",
    http: "/purchase-order-create",
    permission: permissions.purchaseOrder.read,
  },
  {
    id: 9,
    title: "QC Inspection",
    icon: ClipboardDocumentCheckIcon,
    color: "bg-gradient-to-r from-violet-400 via-purple-500 to-fuchsia-600",
    http: "/qc-inspection-create",
    permission: permissions.qcInspection.read,
  },
  {
    id: 10,
    title: "GRN",
    icon: ArchiveBoxArrowDownIcon,
    color: "bg-gradient-to-r from-teal-400 via-cyan-500 to-blue-600",
    http: "/grn-create",
    permission: permissions.grn.read,
  },
  {
    id: 11,
    title: "Stock Transfer",
    icon: ArrowsRightLeftIcon,
    color: "bg-gradient-to-r from-pink-400 via-rose-500 to-red-600",
    http: "/stock-transfer-create",
    permission: permissions.stockTransfer.read,
  },
  {
    id: 12,
    title: "Stock Receive",
    icon: InboxArrowDownIcon,
    color: "bg-gradient-to-r from-indigo-400 via-blue-500 to-sky-600",
    http: "/stock-receive-create",
    permission: permissions.stockReceive.read,
  },
  {
    id: 13,
    title: "Supplier Invoice",
    icon: DocumentTextIcon,
    color: "bg-gradient-to-r from-fuchsia-400 via-purple-500 to-indigo-600",
    http: "/supplier-invoice-create",
    permission: permissions.supplierInvoice.read,
  },
  {
    id: 14,
    title: "Stock Issue",
    icon: ArrowUpTrayIcon,
    color: "bg-gradient-to-r from-red-400 via-orange-500 to-amber-600",
    http: "/stock-issue-create",
    permission: permissions.stockIssue.read,
  },
  {
    id: 15,
    title: "Material Return",
    icon: ArrowUturnLeftIcon,
    color: "bg-gradient-to-r from-emerald-400 via-teal-500 to-cyan-600",
    http: "/material-return-create",
    permission: permissions.materialReturn.read,
  },
  {
    id: 18,
    title: "Recheck",
    icon: ArrowPathIcon,
    color: "bg-gradient-to-r from-rose-400 via-pink-500 to-purple-600",
    http: "/quarantine-create", // adjust to your actual route
    permission: permissions.quarantine.read, // adjust to your actual permission key
  },
  {
    id: 16,
    title: "Work Order",
    icon: WrenchScrewdriverIcon,
    color: "bg-gradient-to-r from-slate-500 via-gray-600 to-zinc-700",
    http: "/work-order-create",
    permission: permissions.workOrder.read,
  },
  {
    id: 17,
    title: "Production",
    icon: CubeIcon,
    color: "bg-gradient-to-r from-orange-400 via-amber-500 to-yellow-600",
    http: "/production-output-create",
    permission: permissions.productionOutput.read,
  },
  
];