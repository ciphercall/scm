import React from "react";
import {
  BellIcon,
  ClipboardDocumentCheckIcon,
  ShoppingCartIcon,
  DocumentTextIcon,
  ExclamationTriangleIcon,
  CubeIcon,
  ArrowsRightLeftIcon,
  ShieldExclamationIcon,
  WrenchScrewdriverIcon,
  ClockIcon,
} from "@heroicons/react/24/outline";
import { eventSuffix } from "@/pcns/normalize";

/**
 * Event → icon/tone map. Keys are the app-independent event suffix, so both
 * `scm.*` (office) and `scm_demo.*` (generalized) keys resolve.
 */
const types = {
  "purchase_requisition.submitted": [ClipboardDocumentCheckIcon, "blue"],
  "purchase_order.approved": [ShoppingCartIcon, "green"],
  "supplier_invoice.approved": [DocumentTextIcon, "green"],
  "supplier_invoice.ledger_sync_failed": [ExclamationTriangleIcon, "rose"],
  "inventory.low_stock": [CubeIcon, "gold"],
  "inventory.expiry_approaching": [ClockIcon, "gold"],
  "stock_transfer.received": [ArrowsRightLeftIcon, "blue"],
  "quarantine.decision_pending": [ShieldExclamationIcon, "rose"],
  "repair_order.completed": [WrenchScrewdriverIcon, "purple"],
};

export default function NotificationIcon({ item }) {
  const [Icon, tone] =
    types[item?.event] ?? types[eventSuffix(item?.event)] ?? [BellIcon, "green"];
  return (
    <span className="pcns-icon" data-tone={tone}>
      <Icon />
    </span>
  );
}
