import { useCallback, useEffect, useMemo, useState } from "react";

const STORAGE_PREFIX = "scm:notification-read";
const UPDATE_EVENT = "scm:notification-read-updated";

/**
 * Static demo inbox used while VITE_PCNS_ENABLED !== "true" (or before a user
 * is signed in). Read state lives in localStorage; no inbox API is called.
 * Event keys mirror the backend catalog (app code prefixed).
 */
const demoEvents = [
  {
    event_key: "scm_demo.purchase_requisition.submitted",
    label: "Purchase requisition submitted",
    default_priority: "high",
    placeholders: ["{id}", "{record_no}"],
    condition_fields: { min_amount: { label: "Minimum amount", type: "number" } },
    recipient_kinds: ["role", "user", "requester", "approver"],
    reminder_allowed: true,
  },
  {
    event_key: "scm_demo.purchase_order.approved",
    label: "Purchase order approved",
    default_priority: "normal",
    placeholders: ["{id}", "{record_no}"],
    condition_fields: { min_amount: { label: "Minimum amount", type: "number" } },
    recipient_kinds: ["role", "user", "requester", "approver"],
    reminder_allowed: false,
  },
  {
    event_key: "scm_demo.supplier_invoice.approved",
    label: "Supplier invoice approved",
    default_priority: "normal",
    placeholders: ["{id}", "{record_no}"],
    condition_fields: { min_amount: { label: "Minimum amount", type: "number" } },
    recipient_kinds: ["role", "user", "requester", "approver"],
    reminder_allowed: false,
  },
  {
    event_key: "scm_demo.supplier_invoice.ledger_sync_failed",
    label: "Supplier invoice ledger sync failed",
    default_priority: "critical",
    placeholders: ["{id}", "{record_no}"],
    condition_fields: {},
    recipient_kinds: ["role", "user", "requester", "approver"],
    reminder_allowed: false,
  },
  {
    event_key: "scm_demo.inventory.low_stock",
    label: "Inventory low stock",
    default_priority: "high",
    placeholders: ["{id}", "{product_no}", "{product_name}"],
    condition_fields: {},
    recipient_kinds: ["role", "user", "approver"],
    reminder_allowed: true,
  },
  {
    event_key: "scm_demo.stock_transfer.received",
    label: "Stock transfer received",
    default_priority: "normal",
    placeholders: ["{id}", "{record_no}", "{from_sector}", "{to_sector}"],
    condition_fields: {},
    recipient_kinds: ["role", "user", "requester", "approver"],
    reminder_allowed: false,
  },
  {
    event_key: "scm_demo.quarantine.decision_pending",
    label: "Quarantine decision pending",
    default_priority: "high",
    placeholders: ["{id}", "{record_no}"],
    condition_fields: {},
    recipient_kinds: ["role", "user", "requester", "approver"],
    reminder_allowed: true,
  },
  {
    event_key: "scm_demo.repair_order.completed",
    label: "Repair order completed",
    default_priority: "normal",
    placeholders: ["{id}", "{record_no}"],
    condition_fields: {},
    recipient_kinds: ["role", "user", "requester", "approver"],
    reminder_allowed: false,
  },
  {
    event_key: "scm_demo.inventory.expiry_approaching",
    label: "Inventory expiry approaching",
    default_priority: "high",
    placeholders: ["{id}", "{product_no}", "{product_name}"],
    condition_fields: {},
    recipient_kinds: ["role", "user", "approver"],
    reminder_allowed: false,
  },
];

const demoRows = [
  {
    id: "demo-pr",
    event: "scm_demo.purchase_requisition.submitted",
    title: {
      en: "Requisition awaiting approval",
      bn: "ক্রয় চাহিদা অনুমোদনের অপেক্ষায়",
    },
    body: {
      en: "Purchase requisition #PR-0001 was submitted for approval.",
      bn: "ক্রয় চাহিদা #PR-0001 অনুমোদনের জন্য জমা হয়েছে।",
    },
    priority: "high",
  },
  {
    id: "demo-po",
    event: "scm_demo.purchase_order.approved",
    title: { en: "Purchase order approved", bn: "ক্রয় আদেশ অনুমোদিত" },
    body: {
      en: "Purchase order #PO-0001 has been approved.",
      bn: "ক্রয় আদেশ #PO-0001 অনুমোদিত হয়েছে।",
    },
    priority: "normal",
  },
  {
    id: "demo-low-stock",
    event: "scm_demo.inventory.low_stock",
    title: { en: "Low stock", bn: "স্টক কম" },
    body: {
      en: "Demo product (SKU-001) is below its reorder level.",
      bn: "ডেমো পণ্য (SKU-001) এর স্টক রি-অর্ডার লেভেলের নিচে।",
    },
    priority: "high",
  },
  {
    id: "demo-ledger",
    event: "scm_demo.supplier_invoice.ledger_sync_failed",
    title: { en: "Ledger sync failed", bn: "লেজার সিঙ্ক ব্যর্থ" },
    body: {
      en: "Supplier invoice #INV-0001 could not be posted to the accounts ledger.",
      bn: "ইনভয়েস #INV-0001 হিসাব সিস্টেমে পোস্ট করা যায়নি।",
    },
    priority: "critical",
  },
];

const normalize = (value) =>
  String(value ?? "")
    .trim()
    .toLowerCase();

const getUserIdentity = (user) =>
  user?.userId ||
  user?.id ||
  user?.employeeId ||
  user?.email ||
  user?.username ||
  "anonymous";

const readStoredIds = (storageKey) => {
  try {
    return JSON.parse(localStorage.getItem(storageKey) || "[]");
  } catch {
    return [];
  }
};

const useDemoNotifications = (user) => {
  const storageKey = `${STORAGE_PREFIX}:${normalize(getUserIdentity(user))}`;
  const [readIds, setReadIds] = useState(() => readStoredIds(storageKey));

  useEffect(() => {
    setReadIds(readStoredIds(storageKey));
  }, [storageKey]);

  useEffect(() => {
    const syncReadState = (event) => {
      if (event.type === "storage" && event.key !== storageKey) return;
      if (event.type === UPDATE_EVENT && event.detail !== storageKey) return;
      setReadIds(readStoredIds(storageKey));
    };
    window.addEventListener("storage", syncReadState);
    window.addEventListener(UPDATE_EVENT, syncReadState);
    return () => {
      window.removeEventListener("storage", syncReadState);
      window.removeEventListener(UPDATE_EVENT, syncReadState);
    };
  }, [storageKey]);

  const persistReadIds = useCallback(
    (nextIds) => {
      const uniqueIds = [...new Set(nextIds.map(String))];
      localStorage.setItem(storageKey, JSON.stringify(uniqueIds));
      setReadIds(uniqueIds);
      window.dispatchEvent(new CustomEvent(UPDATE_EVENT, { detail: storageKey }));
    },
    [storageKey],
  );

  const notifications = useMemo(
    () =>
      demoRows.map((row) => ({
        ...row,
        title: { ...row.title },
        body: { ...row.body },
        unread: !readIds.includes(row.id),
        createdAt: new Date().toISOString(),
        routeKey: null,
        recordId: null,
      })),
    [readIds],
  );

  const markAsRead = useCallback(
    async (id) => {
      const normalizedId = String(id);
      if (!readIds.includes(normalizedId)) {
        persistReadIds([...readIds, normalizedId]);
      }
    },
    [persistReadIds, readIds],
  );

  const markAllAsRead = useCallback(async () => {
    persistReadIds(notifications.map((notification) => notification.id));
  }, [persistReadIds, notifications]);

  return {
    enabled: false,
    notifications,
    unreadCount: notifications.filter((notification) => notification.unread)
      .length,
    loading: false,
    error: false,
    nextCursor: null,
    context: {
      enabled: false,
      sandbox: true,
      manage: false,
      companies: [],
      events: demoEvents,
    },
    revision: 0,
    refresh: () => {},
    markAsRead,
    markAllAsRead,
    open: async () => {},
  };
};

export { demoEvents, demoRows };
export default useDemoNotifications;
