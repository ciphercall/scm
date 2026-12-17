import { Icon } from "@iconify/react";
import { ScmSearchableSelect } from "@/components/scm";
import StockReturnDestinationPicker from "@/components/scm/StockReturnDestinationPicker";
import QuarantineReturnDecisionPanel, {
  QuarantineStockBalances,
  buildReturnDecisionPayload,
  validateReturnDecision,
} from "@/components/scm/QuarantineReturnDecisionPanel";
import {
  RETURN_DESTINATION_MAIN,
  RETURN_DESTINATION_SOURCE,
} from "@/utils/stockReturnDestinationUtils";
import Modal from "@/components/ui/Modal";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "react-toastify";
import clsx from "clsx";
import { useStockAlertConfigGate } from "@/components/scm/StockAlertConfigPromptModal";

import { todayDate } from "@/utils/dateOnly";

function normalizeWorkflowKey(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

function today() {
  return todayDate();
}

const VENDOR_RETURN_ACTION_PREFERENCE = [
  "receiveReplacement",
  "linkCreditNote",
  "receive",
  "submit",
  "approve",
  "ship",
  "close",
  "cancel",
];

function pickPreferredVendorReturnAction(
  allowedActions = [],
  statusOptions = [],
) {
  const normalizedAllowed = allowedActions.map((action) =>
    normalizeWorkflowKey(action),
  );

  for (const preferred of VENDOR_RETURN_ACTION_PREFERENCE) {
    const preferredKey = normalizeWorkflowKey(preferred);
    if (!normalizedAllowed.includes(preferredKey)) {
      continue;
    }

    const canonical = allowedActions.find(
      (action) => normalizeWorkflowKey(action) === preferredKey,
    );
    if (canonical) {
      return canonical;
    }

    const statusOption = statusOptions.find(
      (option) => normalizeWorkflowKey(option?.value) === preferredKey,
    );
    if (statusOption?.value) {
      return statusOption.value;
    }

    return preferred;
  }

  const firstKey = normalizedAllowed[0];
  if (!firstKey) {
    return "";
  }

  const canonical = allowedActions.find(
    (action) => normalizeWorkflowKey(action) === firstKey,
  );
  if (canonical) {
    return canonical;
  }

  const statusOption = statusOptions.find(
    (option) => normalizeWorkflowKey(option?.value) === firstKey,
  );
  return statusOption?.value || firstKey;
}

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function normalizeGrnAdjustmentItems(items = []) {
  return (items || [])
    .filter((item) => item?.id || item?.grnItemId)
    .map((item) => {
      const receivedQty = toNumber(item.receivedQty, 0);
      const rejectedQty = Math.max(0, toNumber(item.rejectedQty, 0));
      const existingAcceptedQty = toNumber(item.acceptedQty, 0);
      const acceptedQty =
        existingAcceptedQty > 0
          ? existingAcceptedQty
          : Math.max(0, receivedQty - rejectedQty);

      return {
        grnItemId: item.grnItemId || item.id,
        acceptedQty,
        rejectedQty,
        rejectionReason: item.rejectionReason || null,
        remarks: item.remarks || null,
      };
    });
}

const INITIAL_FORM_DATA = {
  action: "",
  remarks: "",
  vendorTicketNo: "",
  resolution: "repaired",
  resolutionDetails: "",
  approvedAmount: 0,
  shipmentMethod: "",
  trackingNo: "",
  paymentMethod: "",
  receivedAmount: "",
  stockCondition: "good",
  transferName: "",
  transferContact: "",
  disposedTo: "",
  disposedToContact: "",
  invoiceNo: "",
  recoveryValue: 0,
  paymentDate: "",
  referenceNo: "",
  qcResult: "passed",
  overrideWarnings: false,
  resolutionNote: "",
  qtyToIssue: "",
  returnDestination: RETURN_DESTINATION_SOURCE,
  mainSectorId: "",
  creditNoteId: "",
  additionalOverheadCost: "",
  itemsReceived: [],
};

const QUARANTINE_DECISION_OPTIONS = [
  { value: "repair", label: "Send to Repair" },
  { value: "scrap", label: "Sell as Scrap" },
  { value: "wastage", label: "Send to Wastage" },
  { value: "return_to_stock", label: "Return to Stock" },
];

const QUARANTINE_PRODUCT_TYPE_OPTIONS = [
  { value: "Iron", label: "Iron" },
  { value: "Hard Pipe", label: "Hard Pipe" },
  { value: "Plastic Botol", label: "Plastic Botol" },
  { value: "Tin + sheet", label: "Tin + sheet" },
  { value: "Plastic Drum (30 Ltr)", label: "Plastic Drum (30 Ltr)" },
  { value: "Cartoon", label: "Cartoon" },
  { value: "Reject Mobil", label: "Reject Mobil" },
  { value: "Polithin pipe", label: "Polithin pipe" },
  { value: "Plastic Drum (25-30 Ltr)", label: "Plastic Drum (25-30 Ltr)" },
  { value: "Tin+sheet", label: "Tin+sheet" },
  { value: "Gi Net+Sheet", label: "Gi Net+Sheet" },
  { value: "Nest box pad", label: "Nest box pad" },
  { value: "Plastic", label: "Plastic" },
  { value: "Tin+GI net", label: "Tin+GI net" },
  { value: "Reject Polythin Pipe", label: "Reject Polythin Pipe" },
  { value: "GI Net", label: "GI Net" },
  { value: "Machine water tray", label: "Machine water tray" },
  { value: "Eggs Caret", label: "Eggs Caret" },
  { value: "Paper", label: "Paper" },
  { value: "Gunny Bag-01 no", label: "Gunny Bag-01 no" },
  { value: "Gunny Bag-02 no", label: "Gunny Bag-02 no" },
  { value: "Gunny Bag-03 no", label: "Gunny Bag-03 no" },
  { value: "Plastic Bag", label: "Plastic Bag" },
  { value: "Wastage Feed", label: "Wastage Feed" },
  { value: "Plastic Container (30 Ltr)", label: "Plastic Container (30 Ltr)" },
  { value: "Tin-Sheet", label: "Tin-Sheet" },
  { value: "Sheet/Teen", label: "Sheet/Teen" },
  { value: "Dia", label: "Dia" },
  { value: "A/c", label: "A/c" },
  { value: "Piston", label: "Piston" },
  { value: "Liner", label: "Liner" },
  { value: "Wastage Motor", label: "Wastage Motor" },
  { value: "Copper Wire", label: "Copper Wire" },
  { value: "Shoe", label: "Shoe" },
  { value: "Pick up Tire", label: "Pick up Tire" },
  { value: "Battery", label: "Battery" },
  { value: "Filter", label: "Filter" },
  { value: "Burnable Wastage", label: "Burnable Wastage" },
  { value: "Plastic Bag - A", label: "Plastic Bag - A" },
  { value: "Plastic Bag - B", label: "Plastic Bag - B" },
  { value: "Plastic Bag - C", label: "Plastic Bag - C" },
  { value: "Jute Bag - A", label: "Jute Bag - A" },
  { value: "Jute Bag - B", label: "Jute Bag - B" },
  { value: "Jute Bag - C", label: "Jute Bag - C" },
];

const QUARANTINE_PRODUCT_TYPE_REQUIRED_DECISIONS = ["scrap", "wastage"];

const INITIAL_QUARANTINE_DECISION_FORM = {
  decision: "repair",
  decisionQty: 0,
  remarks: "",
  productType: "",
  returnDestination: RETURN_DESTINATION_SOURCE,
  mainSectorId: null,
};

export default function ActionUpdateForm({
  selected,
  setSelected,
  service,
  actionMap,
  statusOptions,
  rules,
  onSuccess,
  onError,
  title = "Update Status",
  steps = [],
  workflowKind = "",
  actionToStatus,
  allowedActions: allowedActionsProp,
  resolveAllowedActions,
  workflowPermissions,
  actionLabels = {},
  // Users who may decide also see the stock balance next to return-to-stock lines.
  canViewStockBalance = false,
}) {
  const [formData, setFormData] = useState(() => ({ ...INITIAL_FORM_DATA }));
  const [loading, setLoading] = useState(false);
  // Belt-and-suspenders against double submission: `loading` state is what
  // the button uses to grey itself out, but a `useState` update isn't
  // synchronous — two clicks fired back-to-back (fast double-click, a
  // stuck network request the user retries by clicking again, etc.) can
  // both invoke handleSubmit before React has re-rendered the disabled
  // button. A ref updates immediately, so it closes that race regardless
  // of render timing. This is exactly the class of bug that produced
  // duplicate Material Issue stock deductions from a single click.
  const isSubmittingRef = useRef(false);
  const [inspectionItems, setInspectionItems] = useState([]);
  const [warrantyClaimDetail, setWarrantyClaimDetail] = useState(null);
  const [warrantyClaimDetailLoading, setWarrantyClaimDetailLoading] =
    useState(false);
  const [vendorReturnDetail, setVendorReturnDetail] = useState(null);
  const [vendorReturnDetailLoading, setVendorReturnDetailLoading] =
    useState(false);
  const [quarantineDetail, setQuarantineDetail] = useState(null);
  const [quarantineDetailLoading, setQuarantineDetailLoading] = useState(false);
  const [quarantineDecidingItemId, setQuarantineDecidingItemId] =
    useState(null);
  const [quarantineDecisionForm, setQuarantineDecisionForm] = useState(() => ({
    ...INITIAL_QUARANTINE_DECISION_FORM,
  }));
  const [quarantineDecideSaving, setQuarantineDecideSaving] = useState(false);
  const [quarantineSelectedItemIds, setQuarantineSelectedItemIds] = useState(
    [],
  );
  const [quarantineBulkDecisionForm, setQuarantineBulkDecisionForm] = useState(
    () => ({ ...INITIAL_QUARANTINE_DECISION_FORM }),
  );
  const [quarantineBulkDecideSaving, setQuarantineBulkDecideSaving] =
    useState(false);
  const { promptMissingConfigs, modal: stockAlertConfigModal } =
    useStockAlertConfigGate();
  const selectedAction = normalizeWorkflowKey(formData.action);
  const isIssueAction = ["issue", "issued", "approve_and_issue"].includes(
    selectedAction,
  );
  const normalizedActionMap = useMemo(
    () =>
      Object.entries(actionMap || {}).reduce(
        (accumulator, [action, methodName]) => {
          accumulator[normalizeWorkflowKey(action)] = methodName;
          return accumulator;
        },
        {},
      ),
    [actionMap],
  );
  const selectedMethodName = normalizedActionMap[selectedAction] || "";
  const isQuarantineDecide =
    workflowKind === "quarantine" && selectedAction === "decide";
  const isWarrantyTransfer =
    workflowKind === "warranty" && selectedAction === "transfer";
  const isWarrantyClaimComplete =
    workflowKind === "warranty-claim" && selectedMethodName === "completeClaim";
  const isWarrantyClaimTerminalAction =
    workflowKind === "warranty-claim" &&
    ["completeClaim", "rejectClaim", "cancelClaim"].includes(
      selectedMethodName,
    );
  const isWarrantyClaimStockRelease =
    isWarrantyClaimTerminalAction &&
    (warrantyClaimDetail?.items?.length || 0) > 0;
  const isStockReturnAction = selectedAction === "stock";
  const quarantineBalanceSectors = [
    {
      id: selected?.data?.sectorId,
      name: selected?.data?.sectorName,
      label: "Origin",
    },
    {
      id: selected?.data?.quarantineSectorId,
      name: selected?.data?.quarantineSectorName,
      label: "Recheck",
    },
  ];
  const isDisposalComplete =
    workflowKind === "disposal" && selectedAction === "complete";
  const isSupplierInvoicePayment =
    workflowKind === "supplier-invoice" &&
    ["payment", "pay"].includes(selectedAction);
  const isQcCompletion =
    workflowKind === "qc-inspection" && selectedAction === "complete";
  const isQcWaive =
    workflowKind === "qc-inspection" && selectedAction === "waive";
  const isVendorReturnReceive =
    workflowKind === "vendor-return" && selectedAction === "receive";
  const isVendorReturnReceiveReplacement =
    workflowKind === "vendor-return" && selectedAction === "receiveReplacement";
  const isVendorReturnLinkCreditNote =
    workflowKind === "vendor-return" && selectedAction === "linkCreditNote";
  const qcWarningCount = Number(selected?.data?.warningCount || 0);

  // const handleReceivedQtyChange = (id, value) => {
  //   const item = selected?.data?.items?.find(
  //     (item) => item.id === id
  //   );

  //   const approveQty = Number(item?.approvedQty || 0);
  //   const enteredQty = Number(value || 0);

  //   if (enteredQty > approveQty) {
  //     alert(
  //       `Issue quantity cannot be greater than approved quantity (${approveQty})`
  //     );

  //     // reset value to approved qty
  //     value = approveQty;
  //   }

  //   setFormData((prev) => {
  //     const existing = prev.itemsReceived || [];

  //     const found = existing.some(
  //       (item) => item.id === id
  //     );

  //     return {
  //       ...prev,
  //       itemsReceived: found
  //         ? existing.map((item) =>
  //             item.id === id
  //               ? {
  //                   ...item,
  //                   qty: value,
  //                 }
  //               : item
  //           )
  //         : [
  //             ...existing,
  //             {
  //               id,
  //               qty: value,
  //             },
  //           ],
  //     };
  //   });
  // };

  const handleReceivedQtyChange = (itemId, qty) => {
    setFormData((prev) => {
      const existing = prev.itemsReceived || [];

      const updated = existing.some((i) => i.id === itemId)
        ? existing.map((i) =>
            i.id === itemId
              ? {
                  ...i,
                  qty: Number(qty || 0),
                }
              : i,
          )
        : [
            ...existing,
            {
              id: itemId,
              qty: Number(qty || 0),
            },
          ];

      return {
        ...prev,
        itemsReceived: updated,
      };
    });
  };

  const currentStatus = normalizeWorkflowKey(selected?.data?.status);
  const normalizedRules = useMemo(
    () =>
      Object.entries(rules || {}).reduce(
        (accumulator, [status, allowedActions]) => {
          accumulator[normalizeWorkflowKey(status)] = Array.isArray(
            allowedActions,
          )
            ? allowedActions.map((action) => normalizeWorkflowKey(action))
            : [];
          return accumulator;
        },
        {},
      ),
    [rules],
  );

  const resolvedAllowedActions = useMemo(() => {
    if (
      workflowKind === "vendor-return" &&
      typeof resolveAllowedActions === "function"
    ) {
      const workflowRecord = vendorReturnDetail ?? selected?.data;
      return resolveAllowedActions(workflowRecord, workflowPermissions ?? {});
    }

    return allowedActionsProp;
  }, [
    workflowKind,
    resolveAllowedActions,
    vendorReturnDetail,
    selected?.data,
    workflowPermissions,
    allowedActionsProp,
  ]);

  const effectiveAllowedKeys = useMemo(() => {
    if (Array.isArray(resolvedAllowedActions)) {
      return resolvedAllowedActions.map((action) =>
        normalizeWorkflowKey(action),
      );
    }

    return normalizedRules[currentStatus] || [];
  }, [resolvedAllowedActions, normalizedRules, currentStatus]);

  const resolveInitialAction = useCallback(() => {
    if (!actionToStatus) {
      if (
        workflowKind === "vendor-return" &&
        Array.isArray(resolvedAllowedActions)
      ) {
        return pickPreferredVendorReturnAction(
          resolvedAllowedActions,
          statusOptions,
        );
      }

      const match = statusOptions.find((option) =>
        effectiveAllowedKeys.includes(normalizeWorkflowKey(option?.value)),
      );
      return match?.value || "";
    }

    const firstKey = effectiveAllowedKeys[0];
    if (!firstKey) {
      return "";
    }

    const fromRules = (rules?.[currentStatus] || rules || {})[
      Object.keys(rules || {}).find(
        (key) => normalizeWorkflowKey(key) === currentStatus,
      ) || currentStatus
    ];
    const canonicalFromProp = Array.isArray(resolvedAllowedActions)
      ? resolvedAllowedActions.find(
          (action) => normalizeWorkflowKey(action) === firstKey,
        )
      : null;
    if (canonicalFromProp) {
      return canonicalFromProp;
    }

    if (Array.isArray(fromRules)) {
      const fromRule = fromRules.find(
        (action) => normalizeWorkflowKey(action) === firstKey,
      );
      if (fromRule) {
        return fromRule;
      }
    }

    const statusOption = statusOptions.find(
      (option) => normalizeWorkflowKey(option?.value) === firstKey,
    );
    return statusOption?.value || firstKey;
  }, [
    actionToStatus,
    resolvedAllowedActions,
    currentStatus,
    effectiveAllowedKeys,
    rules,
    statusOptions,
    workflowKind,
  ]);

  useEffect(() => {
    if (selected?.action !== "status") {
      return;
    }

    setFormData({
      ...INITIAL_FORM_DATA,
      action: resolveInitialAction(),
      approvedAmount: Number(
        selected?.data?.approvedAmount ?? INITIAL_FORM_DATA.approvedAmount,
      ),
      resolution: selected?.data?.resolution || INITIAL_FORM_DATA.resolution,
      resolutionDetails: selected?.data?.resolutionDetails || "",
      vendorTicketNo: selected?.data?.vendorTicketNo || "",
      shipmentMethod: selected?.data?.shipmentMethod || "",
      trackingNo: selected?.data?.trackingNo || "",
      // Auto-fill dispatch details already saved on the record; if they are
      // empty the dispatch validation below still requires them.
      vehicleNo: selected?.data?.vehicleNo || "",
      driverName: selected?.data?.driverName || "",
      disposedTo: selected?.data?.disposedTo || "",
      disposedToContact: selected?.data?.disposedToContact || "",
      invoiceNo: selected?.data?.invoiceNo || "",
      recoveryValue: Number(
        selected?.data?.recoveryValue ?? INITIAL_FORM_DATA.recoveryValue,
      ),
      paymentDate:
        selected?.data?.schedule?.plannedPaymentDate ||
        selected?.data?.dueDate ||
        today(),
      qcResult: ["passed", "failed", "partial"].includes(
        normalizeWorkflowKey(selected?.data?.result),
      )
        ? normalizeWorkflowKey(selected?.data?.result)
        : INITIAL_FORM_DATA.qcResult,
    });

    if (workflowKind === "material_return" && selected?.data?.items) {
      const initialItems = selected.data.items
        .filter(
          (item) =>
            item.status === "pending" || item.status === "pending_inspection",
        )
        .map((item) => {
          const returnedQty = parseFloat(item.returnedQty || 0);
          const acceptedQty = parseFloat(
            item.acceptedQty || item.returnedQty || 0,
          );
          const rejectedQty = parseFloat(item.rejectedQty || 0);

          return {
            id: item.id,
            productName: item.productName || `Item ${item.id}`,
            returnedQty,
            acceptedQty,
            rejectedQty,
            condition: item.condition || "good",
            // Compute real programmatic safety check condition flags matching handleSubmit
            inspected:
              Math.abs(acceptedQty + rejectedQty - returnedQty) < 0.0001,
          };
        });
      setInspectionItems(initialItems);
    } else {
      setInspectionItems([]);
    }
  }, [selected, workflowKind, resolveInitialAction]);

  // STOCK ISSUE: auto-fill each line's Issue Qty with its outstanding quantity
  // as soon as the "Issued" action is picked, so the field can be shown
  // read-only and the user just reviews and runs the action.
  useEffect(() => {
    if (workflowKind !== "stock-issue") return;
    if (!isIssueAction) return;
    const lineItems = selected?.data?.items || [];
    if (!lineItems.length) return;

    setFormData((prev) => ({
      ...prev,
      itemsReceived: lineItems.map((item) => {
        const outstandingQty = Number(
          item.outstandingQty ??
            item.openQty ??
            item.approvedQty ??
            item.requestedQty ??
            0,
        );
        return { id: item.id, qty: outstandingQty };
      }),
    }));
  }, [workflowKind, selectedAction, selected?.data?.items]);

  useEffect(() => {
    let active = true;

    async function loadQuarantineDecideDetail() {
      if (
        selected?.action !== "status" ||
        workflowKind !== "quarantine" ||
        selectedAction !== "decide" ||
        !selected?.data?.id
      ) {
        setQuarantineDetail(null);
        setQuarantineDecidingItemId(null);
        setQuarantineDecisionForm({ ...INITIAL_QUARANTINE_DECISION_FORM });
        return;
      }

      const existingItems = selected?.data?.items;
      if (Array.isArray(existingItems) && existingItems.length > 0) {
        setQuarantineDetail(selected.data);
        setQuarantineDetailLoading(false);
        return;
      }

      if (typeof service?.getOne !== "function") {
        setQuarantineDetail(selected.data);
        return;
      }

      setQuarantineDetailLoading(true);
      try {
        const fresh = await service.getOne(selected.data.id);
        if (active) {
          setQuarantineDetail(fresh);
        }
      } catch (error) {
        if (active) {
          toast.error(
            service.getErrorMessage?.(error) ||
              "Failed to load quarantine lines for disposition.",
          );
          setQuarantineDetail(selected.data);
        }
      } finally {
        if (active) {
          setQuarantineDetailLoading(false);
        }
      }
    }

    loadQuarantineDecideDetail();

    return () => {
      active = false;
    };
  }, [selected?.action, selected?.data, selectedAction, service, workflowKind]);

  useEffect(() => {
    if (selected?.action !== "status" || workflowKind !== "vendor-return") {
      return;
    }

    if (
      !Array.isArray(resolvedAllowedActions) ||
      resolvedAllowedActions.length === 0
    ) {
      return;
    }

    const allowedKeys = resolvedAllowedActions.map((action) =>
      normalizeWorkflowKey(action),
    );
    const currentAction = normalizeWorkflowKey(formData.action);

    if (currentAction && allowedKeys.includes(currentAction)) {
      return;
    }

    const preferredAction = pickPreferredVendorReturnAction(
      resolvedAllowedActions,
      statusOptions,
    );

    if (!preferredAction) {
      return;
    }

    setFormData((previous) => {
      if (
        normalizeWorkflowKey(previous.action) ===
        normalizeWorkflowKey(preferredAction)
      ) {
        return previous;
      }

      return {
        ...previous,
        action: preferredAction,
      };
    });
  }, [
    selected?.action,
    workflowKind,
    resolvedAllowedActions,
    statusOptions,
    vendorReturnDetail,
    formData.action,
  ]);

  useEffect(() => {
    if (
      selected?.action !== "status" ||
      workflowKind !== "warranty-claim" ||
      !selected?.data?.id
    ) {
      setWarrantyClaimDetail(null);
      setWarrantyClaimDetailLoading(false);
      return undefined;
    }

    let active = true;
    setWarrantyClaimDetailLoading(true);

    (async () => {
      try {
        const detail =
          typeof service?.getClaim === "function"
            ? await service.getClaim(selected.data.id)
            : typeof service?.getOne === "function"
              ? await service.getOne(selected.data.id)
              : null;

        if (active) {
          setWarrantyClaimDetail(detail);
        }
      } catch {
        if (active) {
          setWarrantyClaimDetail(null);
        }
      } finally {
        if (active) {
          setWarrantyClaimDetailLoading(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [selected?.action, selected?.data?.id, workflowKind, service]);

  useEffect(() => {
    if (
      selected?.action !== "status" ||
      workflowKind !== "vendor-return" ||
      !selected?.data?.id
    ) {
      setVendorReturnDetail(null);
      setVendorReturnDetailLoading(false);
      return undefined;
    }

    let active = true;
    setVendorReturnDetailLoading(true);

    (async () => {
      try {
        const detail =
          typeof service?.getOne === "function"
            ? await service.getOne(selected.data.id)
            : null;

        if (active) {
          setVendorReturnDetail(detail);
        }
      } catch {
        if (active) {
          setVendorReturnDetail(null);
        }
      } finally {
        if (active) {
          setVendorReturnDetailLoading(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [selected?.action, selected?.data?.id, workflowKind, service]);

  const activeStepIndex = steps.findIndex((step) => {
    const stepKey = normalizeWorkflowKey(step?.key);
    const stepAliases = (step?.aliases || []).map((a) =>
      normalizeWorkflowKey(a),
    );
    return currentStatus === stepKey || stepAliases.includes(currentStatus);
  });

  function formatLabel(str) {
    if (!str) return "";
    return String(str)
      .replace(/[-_]/g, " ")
      .replace(/\b\w/g, (char) => char.toUpperCase());
  }

  const filteredOptions = useMemo(() => {
    if (!actionToStatus) {
      return statusOptions.filter((option) =>
        effectiveAllowedKeys.includes(normalizeWorkflowKey(option?.value)),
      );
    }

    return effectiveAllowedKeys
      .map((actionKey) => {
        const nextStatus = actionToStatus?.[actionKey];
        const statusOption = statusOptions.find(
          (opt) =>
            normalizeWorkflowKey(opt.value) ===
            normalizeWorkflowKey(nextStatus),
        );

        // KEEP the actionKey as the value so state contains the true executable action
        return {
          label:
            actionLabels[actionKey] ||
            (statusOption ? statusOption.label : formatLabel(actionKey)),
          value: actionKey,
        };
      })
      .filter(Boolean);
  }, [
    actionToStatus,
    resolvedAllowedActions,
    effectiveAllowedKeys,
    statusOptions,
    actionLabels,
  ]);

  const quarantinePendingItems = useMemo(() => {
    const items =
      quarantineDetail?.pendingItems ||
      quarantineDetail?.items ||
      selected?.data?.pendingItems ||
      selected?.data?.items ||
      [];
    return items.filter((item) => (item.decision || "pending") === "pending");
  }, [quarantineDetail, selected?.data]);

  const round4 = (n) => Math.round(Number(n || 0) * 10000) / 10000;

  // One row per product + condition; batch lines are decided together.
  const quarantinePendingGroups = useMemo(() => {
    const map = new Map();
    quarantinePendingItems.forEach((item) => {
      const key = `${item.productId}|${item.condition || ""}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          productId: item.productId,
          productName: item.productName,
          condition: item.condition,
          items: [],
        });
      }
      map.get(key).items.push(item);
    });
    return [...map.values()].map((group) => ({
      ...group,
      itemIds: group.items.map((i) => i.id),
      totalQty: round4(
        group.items.reduce((sum, i) => sum + Number(i.quantity || 0), 0),
      ),
      batches: [...new Set(group.items.map((i) => i.batchNo).filter(Boolean))],
    }));
  }, [quarantinePendingItems]);

  const quarantineSelectedGroupCount = useMemo(
    () =>
      quarantinePendingGroups.filter((group) =>
        group.itemIds.some((id) => quarantineSelectedItemIds.includes(id)),
      ).length,
    [quarantinePendingGroups, quarantineSelectedItemIds],
  );

  const toggleQuarantineGroupSelection = useCallback((group) => {
    setQuarantineSelectedItemIds((current) =>
      group.itemIds.every((id) => current.includes(id))
        ? current.filter((id) => !group.itemIds.includes(id))
        : [...new Set([...current, ...group.itemIds])],
    );
  }, []);

  const handleQuarantineDecideGroup = async (group) => {
    if (!selected?.data?.id || quarantineDecideSaving) return;

    if (!quarantineDecisionForm.decision) {
      toast.error("Select a disposition decision. ");
      return;
    }
    const requestedQty = Number(quarantineDecisionForm.decisionQty || 0);
    if (requestedQty <= 0) {
      toast.error("Decision quantity must be greater than zero.");
      return;
    }
    if (requestedQty > group.totalQty + 0.00001) {
      toast.error(
        `Decision quantity cannot exceed ${group.totalQty.toLocaleString()}.`,
      );
      return;
    }
    if (
      QUARANTINE_PRODUCT_TYPE_REQUIRED_DECISIONS.includes(
        quarantineDecisionForm.decision,
      ) &&
      !quarantineDecisionForm.productType
    ) {
      toast.error("Product type is required for scrap or wastage.");
      return;
    }
    const returnDecisionError = validateReturnDecision(
      quarantineDecisionForm.decision,
      quarantineDecisionForm,
    );
    if (returnDecisionError) {
      toast.error(returnDecisionError);
      return;
    }

    // Spread the quantity across the batch lines, in order.
    let remaining = requestedQty;
    const allocations = [];
    for (const line of group.items) {
      if (remaining <= 0.00001) break;
      const qty = round4(Math.min(Number(line.quantity || 0), remaining));
      allocations.push({ id: line.id, qty });
      remaining = round4(remaining - qty);
    }

    setQuarantineDecideSaving(true);
    try {
      for (const { id: lineId, qty } of allocations) {
        await service.decideItem(selected.data.id, lineId, {
          ...buildReturnDecisionPayload(
            quarantineDecisionForm.decision,
            quarantineDecisionForm,
          ),
          decision: quarantineDecisionForm.decision,
          decisionQty: qty,
          decisionRemarks: quarantineDecisionForm.remarks || null,
          productType: QUARANTINE_PRODUCT_TYPE_REQUIRED_DECISIONS.includes(
            quarantineDecisionForm.decision,
          )
            ? quarantineDecisionForm.productType
            : null,
        });
      }

      const fresh =
        typeof service.getOne === "function"
          ? await service.getOne(selected.data.id)
          : null;
      const nextRecord = fresh || quarantineDetail;
      setQuarantineDetail(nextRecord);
      setQuarantineDecidingItemId(null);
      setQuarantineDecisionForm({ ...INITIAL_QUARANTINE_DECISION_FORM });
      toast.success(
        quarantineDecisionForm.decision === "return_to_stock"
          ? "Item decided and returned to stock."
          : "Item decision recorded.",
      );

      const remainingPending = (
        nextRecord?.pendingItems ||
        nextRecord?.items ||
        []
      ).filter((item) => (item.decision || "pending") === "pending");
      onSuccess?.();
      if (remainingPending.length === 0) handleClose();
    } catch (error) {
      // Some batch lines may already be saved; refresh so the list stays accurate.
      try {
        if (typeof service.getOne === "function") {
          setQuarantineDetail(await service.getOne(selected.data.id));
        }
      } catch (_) {}
      toast.error(
        service.getErrorMessage?.(error) ||
          error?.response?.data?.message ||
          "Failed to record item decision.",
      );
    } finally {
      setQuarantineDecideSaving(false);
    }
  };

  const quarantinePendingItemIds = useMemo(
    () => quarantinePendingItems.map((item) => item.id),
    [quarantinePendingItems],
  );

  const quarantineAllPendingSelected =
    quarantinePendingItemIds.length > 0 &&
    quarantinePendingItemIds.every((itemId) =>
      quarantineSelectedItemIds.includes(itemId),
    );

  const toggleQuarantineItemSelection = useCallback((itemId) => {
    setQuarantineSelectedItemIds((current) =>
      current.includes(itemId)
        ? current.filter((id) => id !== itemId)
        : [...current, itemId],
    );
  }, []);

  const toggleQuarantineSelectAll = useCallback(() => {
    setQuarantineSelectedItemIds((current) =>
      quarantinePendingItemIds.length > 0 &&
      quarantinePendingItemIds.every((itemId) => current.includes(itemId))
        ? []
        : [...quarantinePendingItemIds],
    );
  }, [quarantinePendingItemIds]);

  const clearQuarantineSelection = useCallback(() => {
    setQuarantineSelectedItemIds([]);
  }, []);

  // Selection resets whenever the underlying pending list changes (record refreshed,
  // items decided) so stale ids never linger in state.
  useEffect(() => {
    setQuarantineSelectedItemIds((current) =>
      current.filter((itemId) => quarantinePendingItemIds.includes(itemId)),
    );
  }, [quarantinePendingItemIds]);

  const handleQuarantineBulkDecide = async () => {
    if (!selected?.data?.id || quarantineBulkDecideSaving) {
      return;
    }

    if (quarantineSelectedItemIds.length === 0) {
      toast.error("Select at least one pending line.");
      return;
    }

    if (!quarantineBulkDecisionForm.decision) {
      toast.error("Select a disposition decision.");
      return;
    }

    if (
      QUARANTINE_PRODUCT_TYPE_REQUIRED_DECISIONS.includes(
        quarantineBulkDecisionForm.decision,
      ) &&
      !quarantineBulkDecisionForm.productType
    ) {
      toast.error("Product type is required for scrap or wastage.");
      return;
    }

    const bulkReturnError = validateReturnDecision(
      quarantineBulkDecisionForm.decision,
      quarantineBulkDecisionForm,
    );
    if (bulkReturnError) {
      toast.error(bulkReturnError);
      return;
    }

    setQuarantineBulkDecideSaving(true);
    try {
      for (const itemId of quarantineSelectedItemIds) {
        const targetItem = quarantinePendingItems.find(
          (item) => item.id === itemId,
        );
        await service.decideItem(selected.data.id, itemId, {
          ...buildReturnDecisionPayload(
            quarantineBulkDecisionForm.decision,
            quarantineBulkDecisionForm,
          ),
          decision: quarantineBulkDecisionForm.decision,
          decisionQty: Number(targetItem?.quantity || 0),
          decisionRemarks: quarantineBulkDecisionForm.remarks || null,
          productType: QUARANTINE_PRODUCT_TYPE_REQUIRED_DECISIONS.includes(
            quarantineBulkDecisionForm.decision,
          )
            ? quarantineBulkDecisionForm.productType
            : null,
        });
      }

      const count = quarantineSelectedItemIds.length;
      const fresh =
        typeof service.getOne === "function"
          ? await service.getOne(selected.data.id)
          : null;
      const nextRecord = fresh || quarantineDetail;
      setQuarantineDetail(nextRecord);
      setQuarantineSelectedItemIds([]);
      setQuarantineBulkDecisionForm({ ...INITIAL_QUARANTINE_DECISION_FORM });
      toast.success(
        `${count} item${count === 1 ? "" : "s"} decided successfully.`,
      );

      const remainingPending = (
        nextRecord?.pendingItems ||
        nextRecord?.items ||
        []
      ).filter((item) => (item.decision || "pending") === "pending");

      if (remainingPending.length === 0) {
        onSuccess?.();
        handleClose();
      } else {
        onSuccess?.();
      }
    } catch (error) {
      toast.error(
        service.getErrorMessage?.(error) ||
          error?.response?.data?.message ||
          "Bulk decision failed.",
      );
    } finally {
      setQuarantineBulkDecideSaving(false);
    }
  };

  const handleSubmitImpl = async () => {
    if (loading) return;

    if (isQuarantineDecide) {
      toast.info(
        "Confirm each pending line's disposition above. The entry moves to Decided when every line is decided.",
      );
      return;
    }

    setLoading(true);

    const actionKey = normalizeWorkflowKey(formData.action);
    const methodName = normalizedActionMap[actionKey];

    if (!actionKey || !methodName) {
      setLoading(false);
      return toast.error("Please select an action");
    }

    // Every workflow branch below eventually calls
    // service[methodName](selected.data.id, ...) - if the row that opened
    // this modal was built from a summarized/derived object missing an
    // `id` (e.g. a display-only list projection), `selected.data.id` comes
    // through as undefined and reaches the API as the literal string
    // "undefined", which Postgres rejects with an "invalid input syntax
    // for type bigint" error. Catch that here with one clear message
    // instead of a raw SQL error reaching the user.
    if (!selected?.data?.id) {
      setLoading(false);
      return toast.error(
        "Invalid selection - this record is missing its ID. Please refresh and try again.",
      );
    }

    // PURCHASE ORDER - FULLY RECEIVED CONFIRMATION
    // Marking a PO as fully received closes the door on further QC against
    // it, so make sure that's an explicit, informed choice before we call
    // the API - not just a mis-click on the status dropdown.
    if (workflowKind === "purchase-order" && actionKey === "complete") {
      const confirmed = window.confirm(
        'আপনি কি নিশ্চিত যে এই পারচেজ অর্ডারের স্ট্যাটাস "সম্পূর্ণ গ্রহণ করা হয়েছে" (Fully Received) এ পরিবর্তন করতে চান?\n\nএকবার এই পরিবর্তন করা হলে, আপনি আর এই পারচেজ অর্ডারের বিপরীতে QC (মান যাচাই) এবং GRN প্রয়োগ করতে পারবেন না।',
      );

      if (!confirmed) {
        setLoading(false);
        return;
      }
    }

    let returnRemainderToSource = false;

    // STOCK TRANSFER SPECIFIC VALIDATION
    if (workflowKind === "stock-transfer") {
      if (
        ["dispatch", "approve_and_dispatch"].includes(actionKey) &&
        (!formData.vehicleNo?.trim() || !formData.driverName?.trim())
      ) {
        setLoading(false);
        return toast.error(
          "Please provide vehicle number and driver name for dispatch.",
        );
      }

      if (["receive", "received"].includes(selectedAction)) {
        const hasReceivedQty =
          Array.isArray(formData.itemsReceived) &&
          formData.itemsReceived.some((item) => Number(item.qty) > 0);

        if (!hasReceivedQty) {
          setLoading(false);
          return toast.error(
            "Please specify received quantities for each item.",
          );
        }
      }
    }

    if (
      selectedMethodName === "release" &&
      Number(formData.additionalOverheadCost || 0) < 0
    ) {
      setLoading(false);
      return toast.error("Additional overhead cost cannot be negative.");
    }

    // STOCK RECEIVE - PARTIAL RECEIVE CONFIRMATION

    // STOCK RECEIVE - PARTIAL RECEIVE CONFIRMATION
    // The backend checks against the WHOLE transfer (not just this receive's
    // own lines) and returns a 422 with errors.partial_receive when approving
    // would still leave the transfer short. This block owns its own success
    // and error handling end-to-end and always returns — it must never fall
    // through to the generic dispatch further down, which would call
    // approve() a second time on a receive that's already been approved.
    if (workflowKind === "stock-receive" && actionKey === "approve") {
      try {
        await service.approve(selected.data.id, {});
      } catch (err) {
        const partialMsg = err?.response?.data?.errors?.partial_receive?.[0];

        if (err?.response?.status === 422 && partialMsg) {
          const proceedAsPartial = window.confirm(
            `${partialMsg}\n\n` +
              `OK চাপুন: আংশিক হিসেবে অনুমোদন করতে (বাকি পণ্য পরে গ্রহণের জন্য ট্রান্সফারে অপেক্ষমাণ থাকবে)।\n` +
              `Cancel চাপুন: বাকি পণ্য উৎস সেক্টরে ফেরত পাঠানোর বিকল্প বেছে নিতে।`,
          );

          try {
            if (proceedAsPartial) {
              await service.approve(selected.data.id, {
                acknowledgePartial: true,
              });
            } else {
              const confirmReturn = window.confirm(
                `বাকি পণ্য এখনই ট্রান্সফারের উৎস সেক্টরে ফেরত পাঠাতে চান?\n\n` +
                  `OK: এখনই ফেরত পাঠিয়ে এই ট্রান্সফার লাইন বন্ধ করুন।\n` +
                  `Cancel: বাতিল করুন, এই রিসিভ অনুমোদন করবেন না।`,
              );

              if (!confirmReturn) {
                setLoading(false);
                return;
              }

              await service.approve(selected.data.id, {
                returnRemainder: true,
              });
            }
          } catch (innerErr) {
            toast.error(
              service.getErrorMessage?.(innerErr) ||
                innerErr?.response?.data?.message ||
                "Operation failed",
            );
            setLoading(false);
            return;
          }
        } else {
          // Any error other than the expected partial-receive 422 - show it
          // and stop here instead of letting it escape uncaught.
          toast.error(
            service.getErrorMessage?.(err) ||
              err?.response?.data?.message ||
              "Operation failed",
          );
          setLoading(false);
          return;
        }
      }

      toast.success("Stock receive approved successfully");
      await onSuccess();
      handleClose();
      setLoading(false);
      return;
    }
    // // MATERIAL ISSUE
    // if (workflowKind === "stock-issue") {
    //   const recordId = selected?.data?.id;

    //   if (!recordId) {
    //     setLoading(false);
    //     return toast.error("Invalid stock issue selection.");
    //   }

    //   try {
    //     const fullRecordResponse = await service.getOne(recordId);
    //     const lineItems =
    //       fullRecordResponse?.items || fullRecordResponse?.data?.items || [];

    //     if (actionKey === "approve") {
    //       const approvedQtys = {};
    //       lineItems.forEach((item) => {
    //         if (item?.id) {
    //           approvedQtys[item.id] = Number(item.requestedQty || 0);
    //         }
    //       });

    //       if (Object.keys(approvedQtys).length === 0) {
    //         setLoading(false);
    //         return toast.error("No items found to approve on this record.");
    //       }

    //       await service.approve(recordId, approvedQtys);
    //     } else if (actionKey === "issue") {
    //       if (lineItems.length === 0) {
    //         setLoading(false);
    //         return toast.error("No items found to issue on this record.");
    //       }

    //       const issuedItems = lineItems.map((item) => ({
    //         id: Number(item.id),
    //         qty: Number(item.approvedQty || item.requestedQty || 0),
    //       }));

    //       await service.issue(recordId, issuedItems);
    //     } else {
    //       if (typeof service[methodName] === "function") {
    //         await service[methodName](recordId);
    //       } else {
    //         await service.updateStatus(recordId, {
    //           status: actionKey,
    //           remarks: formData.remarks,
    //         });
    //       }
    //     }

    //     toast.success("Status updated successfully");
    //     if (onSuccess) onSuccess();
    //     handleClose();
    //     return;
    //   } catch (error) {
    //     console.error(error);
    //     if (onError) {
    //       onError(error, actionKey);
    //     } else {
    //       toast.error(service.getErrorMessage?.(error) || error?.response?.data?.message || "Operation failed");
    //     }
    //     setLoading(false);
    //     return;
    //   }
    // }

    // MATERIAL ISSUE
    if (workflowKind === "stock-issue") {
      const recordId = selected?.data?.id;

      if (!recordId) {
        setLoading(false);
        return toast.error("Invalid stock issue selection.");
      }

      if (!service) {
        setLoading(false);
        return toast.error("SCM MaterialIssueService API context is missing.");
      }

      try {
        const fullRecordResponse = await service.getOne(recordId);

        // 💡 FIXED: Comprehensive path resolving both double-wrapped and single-wrapped API resources safely
        const lineItems =
          fullRecordResponse?.data?.data?.items ||
          fullRecordResponse?.data?.items ||
          fullRecordResponse?.items ||
          [];

        // Automatically prepare fallback form state array matching items
        setFormData((prev) => ({
          ...prev,
          itemsReceived: lineItems.map((item) => ({
            id: item.id,
            qty: item.outstandingQty || 0,
          })),
        }));

        if (actionKey === "approve") {
          const approvedQtys = {};
          lineItems.forEach((item) => {
            if (item?.id) {
              approvedQtys[item.id] = Number(item.requestedQty || 0);
            }
          });

          // 💡 FIXED: Now correctly checks against the successfully populated lineItems array
          if (Object.keys(approvedQtys).length === 0) {
            setLoading(false);
            return toast.error("No items found to approve on this record.");
          }

          await service.approve(recordId, approvedQtys);
        } else if (actionKey === "approve_and_issue") {
          const approvedQtys = {};
          lineItems.forEach((item) => {
            if (item?.id)
              approvedQtys[item.id] = Number(item.requestedQty || 0);
          });

          const issuedItems = Object.entries(approvedQtys)
            .map(([id, qty]) => ({ id: Number(id), qty }))
            .filter((i) => i.qty > 0);

          if (issuedItems.length === 0) {
            setLoading(false);
            return toast.error(
              "No items with a quantity to approve and issue.",
            );
          }

          await service.approve(recordId, approvedQtys);

          try {
            await service.issue(recordId, issuedItems);
          } catch (issueError) {
            toast.warning(
              `Approved, but issuing failed: ${
                service.getErrorMessage?.(issueError) ||
                issueError?.response?.data?.message ||
                "unknown error"
              }. You can retry with the Issue action.`,
            );
            if (onSuccess) onSuccess();
            handleClose();
            return;
          }
        } else if (actionKey === "issue" || actionKey === "issued") {
          // 💡 FIXED: Prevents evaluation failures due to nested array issues
          if (!lineItems || lineItems.length === 0) {
            setLoading(false);
            return toast.error("No items found to issue on this record.");
          }

          const issuedItems = lineItems
            .map((item) => {
              const customizedInput = formData.itemsReceived?.find(
                (i) => i.id === item.id,
              );

              const finalQty =
                customizedInput && customizedInput.qty !== ""
                  ? Number(customizedInput.qty)
                  : Number(item.outstandingQty || 0);

              return {
                id: Number(item.id),
                qty: finalQty,
              };
            })
            .filter((item) => item.qty > 0);

          if (issuedItems.length === 0) {
            setLoading(false);
            return toast.error(
              "Please specify an issue quantity greater than 0 for at least one item.",
            );
          }

          await service.issue(recordId, issuedItems);
        } else if (actionKey === "complete") {
          if (typeof service.complete === "function") {
            await service.complete(recordId);
          } else {
            throw new Error("The .complete() method is missing.");
          }
        } else {
          if (typeof service[methodName] === "function") {
            await service[methodName](recordId);
          } else {
            await service.updateStatus(recordId, {
              status: actionKey,
              remarks: formData.remarks,
            });
          }
        }

        toast.success("Status updated successfully");
        if (onSuccess) onSuccess();
        handleClose();
        return;
      } catch (error) {
        console.error(error);
        if (onError) {
          onError(error, actionKey);
        } else {
          toast.error(
            service.getErrorMessage?.(error) ||
              error?.response?.data?.message ||
              "Operation failed",
          );
        }
        setLoading(false);
        return;
      }
    }

    if (
      ["pay", "payment"].includes(actionKey) &&
      Number(formData.receivedAmount || 0) <= 0
    ) {
      setLoading(false);
      return toast.error("Please enter a payment amount.");
    }

    if (
      isSupplierInvoicePayment &&
      !String(formData.paymentDate || "").trim()
    ) {
      setLoading(false);
      return toast.error("Please provide the payment date.");
    }

    if (isQcWaive && !String(formData.remarks || "").trim()) {
      setLoading(false);
      return toast.error("Please provide the waiver reason.");
    }

    if (isQcCompletion && !String(formData.qcResult || "").trim()) {
      setLoading(false);
      return toast.error("Please select the inspection result.");
    }

    // ✅ MATERIAL RETURN INSPECTION VALIDATION
    if (
      workflowKind === "material_return" &&
      selectedMethodName === "inspect"
    ) {
      const allInspected = inspectionItems.every((item) => item.inspected);
      if (!allInspected) {
        setLoading(false);
        return toast.error(
          "Please inspect all items before proceeding. Make sure accepted + rejected quantities equal the returned quantity for each item.",
        );
      }

      const hasValidQuantities = inspectionItems.every(
        (item) =>
          item.acceptedQty >= 0 &&
          item.rejectedQty >= 0 &&
          Math.abs(item.acceptedQty + item.rejectedQty - item.returnedQty) <
            0.0001,
      );
      if (!hasValidQuantities) {
        setLoading(false);
        return toast.error(
          "Please ensure accepted + rejected quantities equal the returned quantity for each item.",
        );
      }
    }

    if (
      isQcCompletion &&
      formData.overrideWarnings &&
      !String(formData.resolutionNote || "").trim()
    ) {
      setLoading(false);
      return toast.error("Please explain why the warning override is allowed.");
    }

    if (isWarrantyTransfer && !String(formData.transferName || "").trim()) {
      setLoading(false);
      return toast.error("Please provide the new owner name.");
    }

    if (isWarrantyClaimComplete && !String(formData.resolution || "").trim()) {
      setLoading(false);
      return toast.error("Please select a resolution.");
    }

    if (
      workflowKind === "warranty-claim" &&
      ["rejectClaim", "cancelClaim"].includes(selectedMethodName) &&
      !String(formData.remarks || "").trim()
    ) {
      setLoading(false);
      return toast.error(
        selectedMethodName === "rejectClaim"
          ? "Please provide a rejection reason."
          : "Please provide a cancellation reason.",
      );
    }

    if (isDisposalComplete && Number(formData.recoveryValue || 0) < 0) {
      setLoading(false);
      return toast.error("Recovery value cannot be negative.");
    }

    if (
      isVendorReturnLinkCreditNote &&
      !String(formData.creditNoteId || "").trim()
    ) {
      setLoading(false);
      return toast.error("Enter a credit note ID.");
    }

    if (
      (isStockReturnAction || isWarrantyClaimStockRelease) &&
      formData.returnDestination === RETURN_DESTINATION_MAIN &&
      !String(formData.mainSectorId || "").trim()
    ) {
      setLoading(false);
      return toast.error(
        "Select which main inventory sector should receive the returned stock.",
      );
    }

    let payload = {
      ...formData,
      action: actionKey,
      qtyToIssue: parseFloat(formData.qtyToIssue || 0),
    };

    if (selectedMethodName === "release") {
      payload.additionalOverheadCost = Number(
        formData.additionalOverheadCost || 0,
      );
    }

    // ✅ FIXED: Map items payload to match Laravel's FormRequest constraint schema array wrapper
    if (
      workflowKind === "material_return" &&
      selectedMethodName === "inspect"
    ) {
      payload = {
        items: inspectionItems.map((item) => ({
          id: Number(item.id),
          acceptedQty: parseFloat(item.acceptedQty || 0),
          rejectedQty: parseFloat(item.rejectedQty || 0),
          condition: item.condition || "good",
        })),
      };
    }

    // ✅ STOCK TRANSFER SPECIFIC PAYLOAD
    if (workflowKind === "stock-transfer") {
      if (["dispatch", "approve_and_dispatch"].includes(actionKey)) {
        payload.vehicleNo = (formData.vehicleNo || "").trim();
        payload.driverName = (formData.driverName || "").trim();
      }
      if (["receive", "received"].includes(actionKey)) {
        payload.itemsReceived = (formData.itemsReceived || []).map((item) => ({
          id: Number(item.id),
          qty: Number(item.qty || 0),
        }));
      }

      if (["cancel", "reject"].includes(actionKey)) {
        payload.reason = formData.remarks;
      }
    }

    if (["reject", "cancel", "hold"].includes(actionKey)) {
      payload.reason = String(formData.remarks || "").trim();
    }

    if (["pay", "payment"].includes(actionKey)) {
      payload.amount = Number(formData.receivedAmount || 0);
    }

    if (isSupplierInvoicePayment) {
      payload.paymentDate = String(formData.paymentDate || "").trim();
      payload.referenceNo = String(formData.referenceNo || "").trim() || null;
    }

    if (isQcCompletion) {
      payload.result = normalizeWorkflowKey(formData.qcResult) || "passed";
      payload.overrideWarnings = Boolean(formData.overrideWarnings);
      payload.resolutionNote =
        String(formData.resolutionNote || "").trim() || null;
    }

    if (isQcWaive) {
      payload.reason = String(formData.remarks || "").trim();
    }

    if (isWarrantyTransfer) {
      payload.name = String(formData.transferName || "").trim();
      payload.contact = String(formData.transferContact || "").trim() || null;
      payload.remarks = String(formData.remarks || "").trim() || null;
    }

    if (isWarrantyClaimComplete) {
      payload.resolution = String(formData.resolution || "").trim();
      payload.approvedAmount = Number(formData.approvedAmount || 0);
      payload.resolutionDetails =
        String(formData.resolutionDetails || "").trim() || null;
    }

    if (isDisposalComplete) {
      payload.recoveryValue = Number(formData.recoveryValue || 0);
      payload.disposedTo = String(formData.disposedTo || "").trim() || null;
      payload.disposedToContact =
        String(formData.disposedToContact || "").trim() || null;
      payload.invoiceNo = String(formData.invoiceNo || "").trim() || null;
      payload.remarks = String(formData.remarks || "").trim() || null;
    }

    if (isStockReturnAction) {
      payload = {
        returnDestination:
          formData.returnDestination || RETURN_DESTINATION_SOURCE,
        mainSectorId: formData.mainSectorId
          ? Number(formData.mainSectorId)
          : null,
      };
    }

    if (isWarrantyClaimStockRelease) {
      payload.returnDestination =
        formData.returnDestination || RETURN_DESTINATION_SOURCE;
      payload.mainSectorId = formData.mainSectorId
        ? Number(formData.mainSectorId)
        : null;
    }

    if (
      workflowKind === "warranty-claim" &&
      ["rejectClaim", "cancelClaim"].includes(selectedMethodName)
    ) {
      payload.remarks = String(formData.remarks || "").trim();
    }

    try {
      if (workflowKind === "grn" && selectedMethodName === "adjustFromQc") {
        let adjustmentItems = normalizeGrnAdjustmentItems(
          selected?.data?.items,
        );

        if (!adjustmentItems.length && selected?.data?.id) {
          const freshRecord = await service.getOne(selected.data.id);
          adjustmentItems = normalizeGrnAdjustmentItems(freshRecord?.items);
        }

        if (!adjustmentItems.length) {
          toast.error(
            "No GRN items are available for adjustment. Open the GRN details and refresh items before adjusting.",
          );
          setLoading(false);
          return;
        }

        await promptMissingConfigs({
          sectorId: selected?.data?.sectorId,
          companyId: selected?.data?.companyId,
          sectorLabel:
            selected?.data?.sectorName || selected?.data?.sector?.name || "",
          products: (selected?.data?.items || []).map((item) => ({
            id: item.productId || item.product?.id,
            name:
              item.productName ||
              item.product?.productName ||
              `Product #${item.productId}`,
          })),
        });

        await service.adjustFromQc(selected.data.id, adjustmentItems);
      } else if (
        workflowKind === "qc-inspection" &&
        selectedMethodName === "complete"
      ) {
        await service[methodName](selected.data.id, payload.result, payload);
      } else if (
        workflowKind === "qc-inspection" &&
        selectedMethodName === "waive"
      ) {
        await service[methodName](selected.data.id, payload.reason);
      } else if (
        workflowKind === "vendor-return" &&
        selectedMethodName === "markReceivedByVendor"
      ) {
        await service.markReceivedByVendor(selected.data.id);
      } else if (
        workflowKind === "vendor-return" &&
        selectedMethodName === "receiveReplacement"
      ) {
        const quantity =
          vendorReturnDetail?.totalQty ?? selected?.data?.totalQty ?? 0;

        await service.receiveReplacement(selected.data.id, { quantity });
      } else if (
        workflowKind === "vendor-return" &&
        selectedMethodName === "linkCreditNote"
      ) {
        await service.linkCreditNote(selected.data.id, formData.creditNoteId);
      } else if (
        workflowKind === "stock-transfer" &&
        actionKey === "approve_and_dispatch"
      ) {
        await service.approve(selected.data.id);

        try {
          await service.dispatch(selected.data.id, {
            vehicleNo: payload.vehicleNo,
            driverName: payload.driverName,
          });
        } catch (dispatchError) {
          toast.warning(
            `Approved, but dispatch failed: ${
              service.getErrorMessage?.(dispatchError) ||
              dispatchError?.response?.data?.message ||
              "unknown error"
            }. You can retry with the Dispatch action.`,
          );
          await onSuccess();
          handleClose();
          return; // `finally` still clears loading
        }
      } else {
        await service[methodName](selected.data.id, payload);
      }

      toast.success(`Action successful`);
      await onSuccess();
      handleClose();
    } catch (error) {
      if (onError) {
        onError(error, actionKey);
      } else {
        toast.error(
          service.getErrorMessage?.(error) ||
            error?.response?.data?.message ||
            "Operation failed",
        );
      }
    } finally {
      setLoading(false);
    }
  };

  // Every click goes through here first. The ref is set/cleared
  // synchronously around the whole implementation, so a second click that
  // lands before React re-renders the disabled button is rejected outright
  // instead of racing the (state-based) checks inside handleSubmitImpl.
  const handleSubmit = async () => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    try {
      await handleSubmitImpl();
    } finally {
      isSubmittingRef.current = false;
    }
  };

  const handleClose = () => {
    setSelected(null);
    setFormData({ ...INITIAL_FORM_DATA });
    setWarrantyClaimDetail(null);
    setWarrantyClaimDetailLoading(false);
    setVendorReturnDetail(null);
    setVendorReturnDetailLoading(false);
    setQuarantineDetail(null);
    setQuarantineDetailLoading(false);
    setQuarantineDecidingItemId(null);
    setQuarantineDecisionForm({ ...INITIAL_QUARANTINE_DECISION_FORM });
    setQuarantineDecideSaving(false);
  };

  return (
    <>
      {stockAlertConfigModal}
      <Modal
        activeModal={selected?.action === "status"}
        onClose={handleClose}
        title={title}
        centered
        className="max-w-3xl rounded-xl"
        onSubmit={handleSubmit}
        labelClass="hidden"
      >
        {Array.isArray(steps) && steps.length > 0 && (
          <div className="mb-10 flex items-center justify-between px-6">
            {steps.map((step, index) => {
              const isDecisionStep = step.key === "decision";
              const isCompleted = index < activeStepIndex;
              const isActive = index === activeStepIndex;

              const isRejected =
                isDecisionStep &&
                (currentStatus === "rejected" || selectedAction === "reject");
              const isApproved =
                isDecisionStep &&
                (currentStatus === "approved" || selectedAction === "approve");

              return (
                <React.Fragment key={step.key}>
                  <div className="relative flex flex-col items-center gap-2">
                    <div
                      className={clsx(
                        "flex h-4 w-4 items-center justify-center rounded-full border-2 transition-all duration-300",
                        isCompleted || isActive
                          ? isRejected
                            ? "border-red-500"
                            : "border-emerald-500"
                          : "border-slate-600",
                        (isCompleted || isActive) && "bg-slate-900",
                      )}
                    >
                      {isRejected ? (
                        <Icon
                          icon="heroicons:x-mark-16-solid"
                          className="text-red-500"
                        />
                      ) : isCompleted || isApproved ? (
                        <Icon
                          icon="heroicons:check-16-solid"
                          className="text-emerald-500"
                        />
                      ) : (
                        <div
                          className={clsx(
                            "h-2 w-2 rounded-full",
                            isActive ? "bg-emerald-500" : "bg-slate-600",
                          )}
                        />
                      )}
                    </div>

                    <span
                      className={clsx(
                        "absolute -bottom-6 whitespace-nowrap text-[7px] font-bold uppercase",
                        isActive
                          ? isRejected
                            ? "text-red-500"
                            : "text-emerald-500"
                          : "text-slate-500",
                      )}
                    >
                      {isDecisionStep && isRejected ? "Rejected" : step.label}
                    </span>
                  </div>

                  {index < steps.length - 1 && (
                    <div className="relative flex h-8 flex-1 items-center">
                      <div
                        className={clsx(
                          "mx-2 h-0.5 w-full transition-colors duration-500",
                          index < activeStepIndex
                            ? isRejected
                              ? "bg-red-500"
                              : "bg-emerald-500"
                            : "bg-slate-700",
                        )}
                      />
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        )}

        <div className="overflow-visible transition-all duration-200">
          <label
            htmlFor="action"
            className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
          >
            Action
          </label>
          <ScmSearchableSelect
            inputId="action"
            value={formData.action}
            options={filteredOptions}
            onChange={(value) => {
              setFormData((prev) => ({
                ...prev,
                action: value || "",
              }));
            }}
            placeholder="Select workflow action"
            isClearable={false}
          />
          {currentStatus && filteredOptions.length === 0 && (
            <p className="mt-2 text-xs text-amber-600 dark:text-amber-300">
              No workflow actions are available for the current status.
            </p>
          )}
        </div>

        {selectedAction === "ship" && (
          <div className="mt-4 grid grid-cols-2 gap-4">
            <div>
              <label className="scm-label">Shipment Method</label>
              <input
                type="text"
                className="scm-input mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none transition-all focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                onChange={(e) =>
                  setFormData({ ...formData, shipmentMethod: e.target.value })
                }
                placeholder="Courier, Truck, etc."
              />
            </div>
            <div>
              <label className="scm-label">Tracking No</label>
              <input
                type="text"
                className="scm-input mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none transition-all focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                onChange={(e) =>
                  setFormData({ ...formData, trackingNo: e.target.value })
                }
              />
            </div>
          </div>
        )}

        {selectedMethodName === "release" && (
          <div className="mt-4">
            <label
              htmlFor="additionalOverheadCost"
              className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Additional Overhead Cost
            </label>

            <input
              id="additionalOverheadCost"
              type="number"
              min="0"
              step="0.01"
              value={formData.additionalOverheadCost}
              onChange={(event) =>
                setFormData((prev) => ({
                  ...prev,
                  additionalOverheadCost: event.target.value,
                }))
              }
              placeholder="Enter additional overhead cost"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />

            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              This amount will be stored when the remaining reserved stock is
              released.
            </p>
          </div>
        )}

        {/* RECEIVE QUANTITIES — stock transfer only */}
        {workflowKind === "stock-transfer" &&
          ["receive", "received"].includes(selectedAction) && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 dark:border-emerald-900/40 dark:bg-emerald-950/20">
              <div className="mb-4 flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10">
                  <Icon
                    icon="solar:inbox-in-line-duotone"
                    className="text-xl text-emerald-600"
                  />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    Receive Quantities
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Enter the quantities received for each transfer item.
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                {(selected?.data?.items || []).map((item) => {
                  const receivedItem = formData.itemsReceived?.find(
                    (i) => i.id === item.id,
                  );
                  const receivedQty = receivedItem?.qty || "";

                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                    >
                      <div className="grid gap-4 md:grid-cols-12">
                        <div className="md:col-span-5">
                          <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                            {item.itemName}
                          </p>
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            Code: {item.itemCode || "N/A"}
                          </p>
                        </div>

                        <div className="md:col-span-2">
                          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                            Requested
                          </p>
                          <div className="mt-1 rounded-lg bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            {item.requestedQty || 0}
                          </div>
                        </div>

                        <div className="md:col-span-2">
                          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                            Dispatched
                          </p>
                          <div className="mt-1 rounded-lg bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700 dark:bg-blue-950/30 dark:text-blue-300">
                            {item.dispatchedQty || 0}
                          </div>
                        </div>

                        <div className="md:col-span-3">
                          <label className="text-xs font-medium uppercase tracking-wide text-slate-500">
                            Received Qty
                          </label>
                          <input
                            type="number"
                            min="0"
                            max={item.dispatchedQty || 0}
                            value={receivedQty}
                            onChange={(e) =>
                              handleReceivedQtyChange(item.id, e.target.value)
                            }
                            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none transition-all focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            placeholder="0"
                          />
                        </div>
                      </div>

                      <div className="mt-4">
                        <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500">
                          <span>Receiving Progress</span>
                          <span>
                            {receivedQty || 0} / {item.dispatchedQty || 0}
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                          <div
                            className="h-full rounded-full bg-emerald-500 transition-all"
                            style={{
                              width: `${
                                item.dispatchedQty
                                  ? (Number(receivedQty || 0) /
                                      Number(item.dispatchedQty)) *
                                    100
                                  : 0
                              }%`,
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

        {isVendorReturnReceive && (
          <div className="mt-4 rounded-2xl border border-sky-200 bg-sky-50/40 p-4 dark:border-sky-900/40 dark:bg-sky-950/20">
            <div className="mb-4 flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/10">
                <Icon
                  icon="solar:shop-2-line-duotone"
                  className="text-xl text-sky-600"
                />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  Confirm Vendor Receipt
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Confirm the vendor has physically received the returned goods.
                  No quantity entry is required.
                </p>
              </div>
            </div>

            {vendorReturnDetailLoading ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Loading return details...
              </p>
            ) : (
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      Return Code
                    </p>
                    <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">
                      {vendorReturnDetail?.code || selected?.data?.code || "—"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      Vendor
                    </p>
                    <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">
                      {vendorReturnDetail?.vendorName ||
                        selected?.data?.vendorName ||
                        "—"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      Total Qty
                    </p>
                    <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">
                      {vendorReturnDetail?.totalQty ??
                        selected?.data?.totalQty ??
                        0}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      Expected Resolution
                    </p>
                    <p className="mt-1 text-sm font-semibold capitalize text-slate-800 dark:text-slate-100">
                      {(
                        vendorReturnDetail?.expectedResolution ||
                        selected?.data?.expectedResolution ||
                        "—"
                      ).replace(/_/g, " ")}
                    </p>
                  </div>
                </div>

                {(vendorReturnDetail?.items || []).length > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                    <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">
                      Returned Items
                    </p>
                    <ul className="space-y-2">
                      {(vendorReturnDetail?.items || []).map((item) => (
                        <li
                          key={item.id}
                          className="flex items-center justify-between text-sm text-slate-700 dark:text-slate-200"
                        >
                          <span>{item.productName || "Product"}</span>
                          <span className="font-semibold">{item.quantity}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {isVendorReturnReceiveReplacement && (
          <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 dark:border-emerald-900/40 dark:bg-emerald-950/20">
            <div className="mb-4 flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10">
                <Icon
                  icon="heroicons:arrow-down-tray"
                  className="text-xl text-emerald-600"
                />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  Receive Replacement
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Post replacement stock into the configured destination sector.
                  No quantity entry is required.
                </p>
              </div>
            </div>

            {vendorReturnDetailLoading ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Loading return details...
              </p>
            ) : (
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      Return Code
                    </p>
                    <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">
                      {vendorReturnDetail?.code || selected?.data?.code || "—"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      Replacement Qty
                    </p>
                    <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">
                      {vendorReturnDetail?.totalQty ??
                        selected?.data?.totalQty ??
                        0}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900 sm:col-span-2">
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      Replacement Destination
                    </p>
                    <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">
                      {vendorReturnDetail?.replacementReceiveDestination ===
                      "main_inventory"
                        ? `Main inventory${
                            vendorReturnDetail?.replacementMainSectorName
                              ? ` (${vendorReturnDetail.replacementMainSectorName})`
                              : ""
                          }`
                        : "Source sector"}
                    </p>
                  </div>
                </div>

                {(vendorReturnDetail?.items || []).length > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                    <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">
                      Returned Items
                    </p>
                    <ul className="space-y-2">
                      {(vendorReturnDetail?.items || []).map((item) => (
                        <li
                          key={item.id}
                          className="flex items-center justify-between text-sm text-slate-700 dark:text-slate-200"
                        >
                          <span>{item.productName || "Product"}</span>
                          <span className="font-semibold">{item.quantity}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {isVendorReturnLinkCreditNote && (
          <div className="mt-4 rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4 dark:border-indigo-900/40 dark:bg-indigo-950/20">
            <div className="mb-4 flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/10">
                <Icon
                  icon="heroicons:document-text"
                  className="text-xl text-indigo-600"
                />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  Link Credit Note
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Enter the credit note ID to associate with this vendor return.
                </p>
              </div>
            </div>
            <label className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Credit Note ID
            </label>
            <input
              type="number"
              min="1"
              value={formData.creditNoteId || ""}
              onChange={(e) =>
                setFormData({ ...formData, creditNoteId: e.target.value })
              }
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none transition-all focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              placeholder="Credit note ID"
            />
          </div>
        )}

        {/* {selectedAction === "issue" && (
        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900/50">
          <div className="mb-3 flex items-center justify-between">
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              Quantity to Issue <span className="text-red-500">*</span>
            </label>
            <div className="space-y-1 text-xs">
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-600 dark:bg-emerald-500/10">
                Available: {selected?.data?.remainingQty || 0}{" "}
                {selected?.data?.uom}
              </span>
            </div>
          </div>
          <input
            type="number"
            name="qtyToIssue"
            value={formData.qtyToIssue || ""}
            onChange={(e) =>
              setFormData({ ...formData, qtyToIssue: e.target.value })
            }
            className="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500 dark:border-slate-600 dark:bg-slate-800"
            placeholder="Enter quantity to issue"
            min="0.0001"
            step="0.0001"
            max={selected?.data?.remainingQty || ""}
            required
          />
        </div>
      )} */}

        {/* UPDATE THIS SECTION IN YOUR JSX */}
        {(selectedAction === "issue" ||
          selectedAction === "issued" ||
          selectedAction === "approve_and_issue") && (
          <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 dark:border-emerald-900/40 dark:bg-emerald-950/20">
            {/* Header */}
            <div className="mb-4 flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10">
                <Icon
                  icon="solar:box-transfer-bold-duotone"
                  className="text-xl text-emerald-600"
                />
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  Item-Wise Quantities to Issue
                </h3>

                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Specify the distinct quantity being issued out for each line
                  item.
                </p>
              </div>
            </div>

            <div className="space-y-3">
              {!selected?.data?.items?.length ? (
                <p className="py-2 text-center text-xs text-amber-600 dark:text-amber-300">
                  No items found or loading item lines...
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-100 dark:bg-slate-800">
                      <tr>
                        <th className="px-4 py-3 text-left font-semibold text-slate-600 dark:text-slate-300">
                          Item
                        </th>
                        <th className="px-4 py-3 text-center font-semibold text-slate-600 dark:text-slate-300">
                          Requested
                        </th>
                        <th className="px-4 py-3 text-center font-semibold text-slate-600 dark:text-slate-300">
                          Approved
                        </th>
                        <th className="px-4 py-3 text-center font-semibold text-slate-600 dark:text-slate-300">
                          Issued
                        </th>
                        <th className="px-4 py-3 text-center font-semibold text-slate-600 dark:text-slate-300">
                          Available
                        </th>
                        <th className="px-4 py-3 text-center font-semibold text-slate-600 dark:text-slate-300">
                          Issue Qty
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {selected.data.items.map((item) => {
                        const issueTracker = formData.itemsReceived?.find(
                          (i) => i.id === item.id,
                        );
                        const maxAvailable = Number(
                          item.outstandingQty ??
                            item.openQty ??
                            item.approvedQty ??
                            item.requestedQty ??
                            0,
                        );
                        const isStockIssueReadOnly =
                          workflowKind === "stock-issue";
                        const currentQty =
                          issueTracker?.qty ??
                          (isStockIssueReadOnly ? maxAvailable : "");
                        const productName =
                          item.productName && item.productName !== "-"
                            ? item.productName
                            : `Item #${item.id}`;
                        const uom = item.uom || "units";

                        return (
                          <tr
                            key={item.id}
                            className="hover:bg-slate-50 dark:hover:bg-slate-800/50"
                          >
                            <td className="px-4 py-3">
                              <p className="font-semibold text-slate-800 dark:text-slate-100">
                                {productName}
                              </p>
                              {item.sku && item.sku !== "-" && (
                                <p className="text-xs text-slate-400">
                                  SKU: {item.sku}
                                </p>
                              )}
                            </td>
                            <td className="px-4 py-3 text-center text-slate-600 dark:text-slate-300">
                              {item.requestedQty || 0}
                            </td>
                            <td className="px-4 py-3 text-center text-slate-600 dark:text-slate-300">
                              {item.approvedQty || 0}
                            </td>
                            <td className="px-4 py-3 text-center text-slate-600 dark:text-slate-300">
                              {item.issuedQty || 0}
                            </td>
                            <td className="px-4 py-3 text-center">
                              <span className="font-semibold text-emerald-600">
                                {maxAvailable} {uom}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <input
                                type="number"
                                min="0"
                                max={maxAvailable}
                                step="any"
                                value={currentQty}
                                readOnly={isStockIssueReadOnly}
                                onChange={(e) => {
                                  if (isStockIssueReadOnly) return;
                                  handleReceivedQtyChange(
                                    item.id,
                                    e.target.value,
                                  );
                                }}
                                className={clsx(
                                  "w-28 rounded-lg border px-3 py-2 text-center text-sm outline-none",
                                  isStockIssueReadOnly
                                    ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                    : "border-slate-300 bg-white focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white",
                                )}
                                placeholder="0"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
        <div className="my-4 space-y-4">
          {["reject", "cancel", "hold", "acknowledge", "waive"].includes(
            selectedAction,
          ) && (
            <div>
              <label className="block text-sm font-medium text-slate-700">
                {selectedAction === "reject"
                  ? "Rejection Reason *"
                  : selectedAction === "cancel"
                    ? "Cancellation Reason *"
                    : selectedAction === "hold"
                      ? "Hold Reason *"
                      : selectedAction === "waive"
                        ? "Waiver Reason *"
                        : "Notes/Remarks"}
              </label>
              <textarea
                className="mt-1 w-full rounded-lg border border-slate-300 p-2 dark:bg-slate-800"
                rows="3"
                value={formData.remarks}
                onChange={(e) =>
                  setFormData({ ...formData, remarks: e.target.value })
                }
                placeholder="Type here..."
              />
            </div>
          )}

          {selectedAction === "acknowledge" && (
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Vendor Ticket No
              </label>
              <input
                type="text"
                className="mt-1 w-full rounded-lg border border-slate-300 p-2 dark:bg-slate-800"
                value={formData.vendorTicketNo}
                onChange={(e) =>
                  setFormData({ ...formData, vendorTicketNo: e.target.value })
                }
              />
            </div>
          )}
        </div>

        {isQcCompletion && (
          <div className="mt-4 space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-900/60">
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Inspection Result *
              </label>
              <ScmSearchableSelect
                inputId="qc-complete-result"
                value={formData.qcResult}
                options={[
                  { value: "passed", label: "Passed" },
                  { value: "failed", label: "Failed" },
                  { value: "partial", label: "Partial" },
                ]}
                onChange={(value) =>
                  setFormData((prev) => ({
                    ...prev,
                    qcResult: normalizeWorkflowKey(value) || "passed",
                  }))
                }
                placeholder="Select inspection result"
                isClearable={false}
              />
            </div>

            {qcWarningCount > 0 && (
              <>
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-100">
                  This inspection currently has {qcWarningCount} warning
                  {qcWarningCount === 1 ? "" : "s"}. Use an override only when
                  the exception is approved.
                </div>
                <label className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={Boolean(formData.overrideWarnings)}
                    onChange={(event) =>
                      setFormData((prev) => ({
                        ...prev,
                        overrideWarnings: event.target.checked,
                      }))
                    }
                  />
                  Complete with warning override
                </label>
                {formData.overrideWarnings && (
                  <div>
                    <label className="block text-sm font-medium text-slate-700">
                      Override Note *
                    </label>
                    <textarea
                      className="mt-1 w-full rounded-lg border border-slate-300 p-2 dark:bg-slate-800"
                      rows="3"
                      value={formData.resolutionNote}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          resolutionNote: e.target.value,
                        })
                      }
                      placeholder="Record the approval or corrective note for this override"
                    />
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {["dispatch", "approve_and_dispatch"].includes(selectedAction) && (
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-900/60">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Vehicle No <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.vehicleNo || ""}
                  onChange={(e) =>
                    setFormData({ ...formData, vehicleNo: e.target.value })
                  }
                  placeholder="Enter vehicle number"
                  className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Driver Name & Mobile <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.driverName || ""}
                  onChange={(e) =>
                    setFormData({ ...formData, driverName: e.target.value })
                  }
                  placeholder="Enter driver name"
                  className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>
          </div>
        )}

        {isWarrantyTransfer && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">
                New Owner Name *
              </label>
              <input
                type="text"
                className="mt-1 w-full rounded-lg border border-slate-300 p-2 dark:bg-slate-800"
                value={formData.transferName}
                onChange={(e) =>
                  setFormData({ ...formData, transferName: e.target.value })
                }
                placeholder="Department, person, or team"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Contact
              </label>
              <input
                type="text"
                className="mt-1 w-full rounded-lg border border-slate-300 p-2 dark:bg-slate-800"
                value={formData.transferContact}
                onChange={(e) =>
                  setFormData({ ...formData, transferContact: e.target.value })
                }
                placeholder="Phone or email"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700">
                Transfer Notes
              </label>
              <textarea
                className="mt-1 w-full rounded-lg border border-slate-300 p-2 dark:bg-slate-800"
                rows="3"
                value={formData.remarks}
                onChange={(e) =>
                  setFormData({ ...formData, remarks: e.target.value })
                }
                placeholder="Optional handover notes"
              />
            </div>
          </div>
        )}

        {isWarrantyClaimComplete && (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Resolution *
              </label>
              <select
                className="mt-1 w-full rounded-lg border border-slate-300 p-2 dark:bg-slate-800"
                value={formData.resolution}
                onChange={(e) =>
                  setFormData({ ...formData, resolution: e.target.value })
                }
              >
                <option value="repaired">Repaired</option>
                <option value="replaced">Replaced</option>
                <option value="refunded">Refunded</option>
                <option value="pending">Pending</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Approved Amount
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                className="mt-1 w-full rounded-lg border border-slate-300 p-2 dark:bg-slate-800"
                value={formData.approvedAmount}
                onChange={(e) =>
                  setFormData({ ...formData, approvedAmount: e.target.value })
                }
                placeholder="0.00"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Resolution Details
              </label>
              <textarea
                className="mt-1 w-full rounded-lg border border-slate-300 p-2 dark:bg-slate-800"
                rows="3"
                value={formData.resolutionDetails}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    resolutionDetails: e.target.value,
                  })
                }
                placeholder="Summarize what the vendor did"
              />
            </div>
          </div>
        )}

        {isDisposalComplete && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Recovery Value
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                className="mt-1 w-full rounded-lg border border-slate-300 p-2 dark:bg-slate-800"
                value={formData.recoveryValue}
                onChange={(e) =>
                  setFormData({ ...formData, recoveryValue: e.target.value })
                }
                placeholder="0.00"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Disposed To
              </label>
              <input
                type="text"
                className="mt-1 w-full rounded-lg border border-slate-300 p-2 dark:bg-slate-800"
                value={formData.disposedTo}
                onChange={(e) =>
                  setFormData({ ...formData, disposedTo: e.target.value })
                }
                placeholder="Buyer, recycler, or recipient"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Contact
              </label>
              <input
                type="text"
                className="mt-1 w-full rounded-lg border border-slate-300 p-2 dark:bg-slate-800"
                value={formData.disposedToContact}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    disposedToContact: e.target.value,
                  })
                }
                placeholder="Recipient contact"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Invoice No
              </label>
              <input
                type="text"
                className="mt-1 w-full rounded-lg border border-slate-300 p-2 dark:bg-slate-800"
                value={formData.invoiceNo}
                onChange={(e) =>
                  setFormData({ ...formData, invoiceNo: e.target.value })
                }
                placeholder="Invoice or receipt reference"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700">
                Completion Notes
              </label>
              <textarea
                className="mt-1 w-full rounded-lg border border-slate-300 p-2 dark:bg-slate-800"
                rows="3"
                value={formData.remarks}
                onChange={(e) =>
                  setFormData({ ...formData, remarks: e.target.value })
                }
                placeholder="Optional disposal completion notes"
              />
            </div>
          </div>
        )}

        {["payment", "pay"].includes(selectedAction) && (
          <div className="animate-in fade-in slide-in-from-top-2 mt-4">
            <div
              className={clsx(
                "grid gap-4",
                isSupplierInvoicePayment && "sm:grid-cols-2",
              )}
            >
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Amount Received
                </label>
                <input
                  type="number"
                  className="mt-1 w-full rounded-lg border border-slate-300 p-2 dark:bg-slate-800"
                  value={formData.receivedAmount}
                  onChange={(e) =>
                    setFormData({ ...formData, receivedAmount: e.target.value })
                  }
                  placeholder="0.00"
                />
              </div>
              {isSupplierInvoicePayment && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-slate-700">
                      Payment Date *
                    </label>
                    <input
                      type="date"
                      className="mt-1 w-full rounded-lg border border-slate-300 p-2 dark:bg-slate-800"
                      value={formData.paymentDate}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          paymentDate: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-sm font-medium text-slate-700">
                      Reference No
                    </label>
                    <input
                      type="text"
                      className="mt-1 w-full rounded-lg border border-slate-300 p-2 dark:bg-slate-800"
                      value={formData.referenceNo}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          referenceNo: e.target.value,
                        })
                      }
                      placeholder="Bank ref, cheque no, or transaction id"
                    />
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {isStockReturnAction && (
          <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 p-3 dark:bg-blue-900/20">
            <p className="mb-3 text-sm text-blue-800 dark:text-blue-200">
              <strong>Inventory Note:</strong> Choose whether cleared stock
              should return to the source sector
              {workflowKind === "quarantine" ? (
                <>
                  {" "}
                  (
                  <span className="font-bold">
                    {selected?.data?.sectorName || "selected"}
                  </span>
                  )
                </>
              ) : (
                <>
                  {" "}
                  (
                  <span className="font-bold">
                    {selected?.data?.sourceSectorName ||
                      selected?.data?.returnSectorName ||
                      "selected"}
                  </span>
                  )
                </>
              )}{" "}
              or to a Main Store..
            </p>
            <StockReturnDestinationPicker
              sourceSectorId={
                workflowKind === "quarantine"
                  ? selected?.data?.sectorId
                  : selected?.data?.sourceSectorId ||
                    selected?.data?.returnSectorId
              }
              sourceSectorName={
                workflowKind === "quarantine"
                  ? selected?.data?.sectorName
                  : selected?.data?.sourceSectorName ||
                    selected?.data?.returnSectorName
              }
              value={{
                returnDestination: formData.returnDestination,
                mainSectorId: formData.mainSectorId
                  ? Number(formData.mainSectorId)
                  : null,
              }}
              onChange={(nextValue) =>
                setFormData((current) => ({
                  ...current,
                  returnDestination: nextValue.returnDestination,
                  mainSectorId: nextValue.mainSectorId
                    ? String(nextValue.mainSectorId)
                    : "",
                }))
              }
              disabled={loading}
            />
          </div>
        )}

        {isQuarantineDecide && (
          <div className="mt-4 space-y-3 rounded-lg border border-cyan-200 bg-cyan-50/70 p-3 dark:border-cyan-800 dark:bg-cyan-950/30">
            <p className="text-sm text-cyan-900 dark:text-cyan-100">
              Review each pending quarantine line, capture the disposition
              decision, and keep remarks attached to the exact stock movement.
            </p>
            {quarantineDetailLoading ? (
              <p className="text-sm text-slate-500">
                Loading quarantine lines...
              </p>
            ) : quarantinePendingItems.length === 0 ? (
              <p className="text-sm text-emerald-700 dark:text-emerald-300">
                All lines already have a disposition. Refresh the queue if the
                entry should show as Decided.
              </p>
            ) : (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={quarantineAllPendingSelected}
                      onChange={toggleQuarantineSelectAll}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 dark:border-slate-600"
                    />
                    Select all pending lines
                  </label>
                  {quarantineSelectedGroupCount > 0 && (
                    <span className="text-xs font-semibold text-blue-700 dark:text-blue-300">
                      {quarantineSelectedGroupCount} selected
                    </span>
                  )}
                </div>
                {quarantinePendingGroups.map((group) => (
                  <div
                    key={group.key}
                    className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-2">
                        <input
                          type="checkbox"
                          checked={group.itemIds.every((id) =>
                            quarantineSelectedItemIds.includes(id),
                          )}
                          onChange={() => toggleQuarantineGroupSelection(group)}
                          className="mt-1 h-4 w-4 flex-shrink-0 rounded border-slate-300 text-blue-600 focus:ring-blue-500 dark:border-slate-600"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                            {group.productName || `Product #${group.productId}`}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            Qty {group.totalQty.toLocaleString()}
                            {group.condition
                              ? ` • ${String(group.condition).replace(/-/g, " ")}`
                              : ""}
                            {group.batches.length === 1
                              ? ` • Batch ${group.batches[0]}`
                              : ""}
                            {group.batches.length > 1
                              ? ` • ${group.batches.length} batches (${group.batches.join(", ")})`
                              : ""}
                          </p>
                        </div>
                      </div>
                      {quarantineDecidingItemId !== group.key && (
                        <button
                          type="button"
                          className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                          onClick={() => {
                            setQuarantineDecidingItemId(group.key);
                            setQuarantineDecisionForm({
                              decision: "repair",
                              decisionQty: group.totalQty,
                              remarks: "",
                              productType: "",
                              returnDestination: RETURN_DESTINATION_SOURCE,
                              mainSectorId: null,
                            });
                          }}
                        >
                          Decide
                        </button>
                      )}
                    </div>

                    {quarantineDecidingItemId === group.key && (
                      <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1.2fr)_120px]">
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                            Decision
                          </label>
                          <ScmSearchableSelect
                            value={quarantineDecisionForm.decision}
                            onChange={(value) =>
                              setQuarantineDecisionForm((current) => {
                                const nextDecision = value || "repair";
                                return {
                                  ...current,
                                  decision: nextDecision,
                                  productType:
                                    QUARANTINE_PRODUCT_TYPE_REQUIRED_DECISIONS.includes(
                                      nextDecision,
                                    )
                                      ? current.productType
                                      : "",
                                };
                              })
                            }
                            options={QUARANTINE_DECISION_OPTIONS}
                            placeholder="Select decision"
                            isClearable={false}
                            isDisabled={quarantineDecideSaving}
                          />
                        </div>
                        {QUARANTINE_PRODUCT_TYPE_REQUIRED_DECISIONS.includes(
                          quarantineDecisionForm.decision,
                        ) && (
                          <div className="sm:col-span-2">
                            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                              Product Type{" "}
                              <span className="text-rose-500">*</span>
                            </label>
                            <ScmSearchableSelect
                              value={quarantineDecisionForm.productType}
                              onChange={(value) =>
                                setQuarantineDecisionForm((current) => ({
                                  ...current,
                                  productType: value || "",
                                }))
                              }
                              options={QUARANTINE_PRODUCT_TYPE_OPTIONS}
                              placeholder="Select product type"
                              isClearable={false}
                              isDisabled={quarantineDecideSaving}
                            />
                          </div>
                        )}
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                            Qty
                          </label>
                          <input
                            type="number"
                            min="0.0001"
                            max={group.totalQty}
                            step="0.0001"
                            className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 text-xs dark:border-gray-700 dark:bg-gray-800"
                            value={quarantineDecisionForm.decisionQty}
                            onChange={(event) =>
                              setQuarantineDecisionForm((current) => ({
                                ...current,
                                decisionQty: event.target.value,
                              }))
                            }
                            disabled={quarantineDecideSaving}
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                            Remarks
                          </label>
                          <textarea
                            rows={2}
                            className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-800"
                            placeholder="Add reviewer notes for this disposition decision."
                            value={quarantineDecisionForm.remarks}
                            onChange={(event) =>
                              setQuarantineDecisionForm((current) => ({
                                ...current,
                                remarks: event.target.value,
                              }))
                            }
                            disabled={quarantineDecideSaving}
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <QuarantineStockBalances
                            show={canViewStockBalance}
                            lines={group.items}
                            sectors={quarantineBalanceSectors}
                          />
                        </div>
                        {quarantineDecisionForm.decision ===
                          "return_to_stock" && (
                          <div className="sm:col-span-2">
                            <QuarantineReturnDecisionPanel
                              sourceSectorId={selected?.data?.sectorId}
                              sourceSectorName={selected?.data?.sectorName}
                              value={{
                                returnDestination:
                                  quarantineDecisionForm.returnDestination,
                                mainSectorId:
                                  quarantineDecisionForm.mainSectorId,
                              }}
                              onChange={(next) =>
                                setQuarantineDecisionForm((current) => ({
                                  ...current,
                                  returnDestination: next.returnDestination,
                                  mainSectorId: next.mainSectorId || null,
                                }))
                              }
                              lines={group.items}
                              showBalance={canViewStockBalance}
                              disabled={quarantineDecideSaving}
                            />
                          </div>
                        )}
                        <div className="flex flex-wrap gap-2 sm:col-span-2">
                          <button
                            type="button"
                            className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                            disabled={quarantineDecideSaving}
                            onClick={() => handleQuarantineDecideGroup(group)}
                          >
                            {quarantineDecideSaving ? "Saving..." : "Confirm"}
                          </button>
                          <button
                            type="button"
                            className="rounded-lg bg-slate-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
                            disabled={quarantineDecideSaving}
                            onClick={() => {
                              setQuarantineDecidingItemId(null);
                              setQuarantineDecisionForm({
                                ...INITIAL_QUARANTINE_DECISION_FORM,
                              });
                            }}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {!quarantineDetailLoading &&
              quarantineSelectedItemIds.length > 0 && (
                <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/70 p-3 dark:border-blue-800 dark:bg-blue-950/30">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-blue-900 dark:text-blue-100">
                      {quarantineSelectedGroupCount} line
                      {quarantineSelectedGroupCount === 1 ? "" : "s"} selected —
                      apply one decision to all of them.
                    </p>
                    <button
                      type="button"
                      className="rounded-lg bg-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-300 dark:bg-slate-700 dark:text-slate-200"
                      onClick={clearQuarantineSelection}
                      disabled={quarantineBulkDecideSaving}
                    >
                      Clear selection
                    </button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1.2fr)]">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        Decision
                      </label>
                      <ScmSearchableSelect
                        value={quarantineBulkDecisionForm.decision}
                        onChange={(value) =>
                          setQuarantineBulkDecisionForm((current) => {
                            const nextDecision = value || "repair";
                            return {
                              ...current,
                              decision: nextDecision,
                              productType:
                                QUARANTINE_PRODUCT_TYPE_REQUIRED_DECISIONS.includes(
                                  nextDecision,
                                )
                                  ? current.productType
                                  : "",
                            };
                          })
                        }
                        options={QUARANTINE_DECISION_OPTIONS}
                        placeholder="Select decision"
                        isClearable={false}
                        isDisabled={quarantineBulkDecideSaving}
                      />
                    </div>
                    {QUARANTINE_PRODUCT_TYPE_REQUIRED_DECISIONS.includes(
                      quarantineBulkDecisionForm.decision,
                    ) && (
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          Product Type <span className="text-rose-500">*</span>
                        </label>
                        <ScmSearchableSelect
                          value={quarantineBulkDecisionForm.productType}
                          onChange={(value) =>
                            setQuarantineBulkDecisionForm((current) => ({
                              ...current,
                              productType: value || "",
                            }))
                          }
                          options={QUARANTINE_PRODUCT_TYPE_OPTIONS}
                          placeholder="Select product type"
                          isClearable={false}
                          isDisabled={quarantineBulkDecideSaving}
                        />
                      </div>
                    )}
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        Remarks
                      </label>
                      <textarea
                        rows={2}
                        className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-800"
                        placeholder="Add reviewer notes for this bulk disposition decision."
                        value={quarantineBulkDecisionForm.remarks}
                        onChange={(event) =>
                          setQuarantineBulkDecisionForm((current) => ({
                            ...current,
                            remarks: event.target.value,
                          }))
                        }
                        disabled={quarantineBulkDecideSaving}
                      />
                      <div className="sm:col-span-2">
                        <QuarantineStockBalances
                          show={canViewStockBalance}
                          lines={quarantinePendingItems.filter((entry) =>
                            quarantineSelectedItemIds.includes(entry.id),
                          )}
                          sectors={quarantineBalanceSectors}
                        />
                      </div>
                      {quarantineBulkDecisionForm.decision ===
                        "return_to_stock" && (
                        <div className="sm:col-span-2">
                          <QuarantineReturnDecisionPanel
                            sourceSectorId={selected?.data?.sectorId}
                            sourceSectorName={selected?.data?.sectorName}
                            value={{
                              returnDestination:
                                quarantineBulkDecisionForm.returnDestination,
                              mainSectorId:
                                quarantineBulkDecisionForm.mainSectorId,
                            }}
                            onChange={(next) =>
                              setQuarantineBulkDecisionForm((current) => ({
                                ...current,
                                returnDestination: next.returnDestination,
                                mainSectorId: next.mainSectorId || null,
                              }))
                            }
                            lines={quarantinePendingItems.filter((entry) =>
                              quarantineSelectedItemIds.includes(entry.id),
                            )}
                            showBalance={canViewStockBalance}
                            disabled={quarantineBulkDecideSaving}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      onClick={handleQuarantineBulkDecide}
                      disabled={quarantineBulkDecideSaving}
                      className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {quarantineBulkDecideSaving
                        ? "Deciding..."
                        : `Apply to ${quarantineSelectedGroupCount} Item${quarantineSelectedGroupCount === 1 ? "" : "s"}`}
                    </button>
                  </div>
                </div>
              )}
          </div>
        )}
        {isWarrantyClaimTerminalAction &&
          !isStockReturnAction &&
          !warrantyClaimDetailLoading &&
          !(warrantyClaimDetail?.items?.length || 0) && (
            <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 dark:border-amber-900/40 dark:bg-amber-950/30">
              <p className="text-sm text-amber-800 dark:text-amber-200">
                This claim has no stock lines saved. Edit the draft claim,
                select an available stock line, save, then submit before
                completing. Return destination applies only when held stock
                exists.
              </p>
            </div>
          )}

        {isWarrantyClaimStockRelease && !isStockReturnAction && (
          <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 p-3 dark:bg-blue-900/20">
            <p className="mb-3 text-sm text-blue-800 dark:text-blue-200">
              <strong>Inventory Note:</strong> Held claim stock will be released
              back to available inventory at the destination you choose below.
            </p>
            {warrantyClaimDetailLoading ? (
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Loading claim stock lines...
              </p>
            ) : (
              <StockReturnDestinationPicker
                sourceSectorId={warrantyClaimDetail?.sourceSectorId}
                sourceSectorName={
                  warrantyClaimDetail?.sourceSectorName || "Source Store"
                }
                value={{
                  returnDestination: formData.returnDestination,
                  mainSectorId: formData.mainSectorId
                    ? Number(formData.mainSectorId)
                    : null,
                }}
                onChange={(nextValue) =>
                  setFormData((current) => ({
                    ...current,
                    returnDestination: nextValue.returnDestination,
                    mainSectorId: nextValue.mainSectorId
                      ? String(nextValue.mainSectorId)
                      : "",
                  }))
                }
                disabled={loading || warrantyClaimDetailLoading}
              />
            )}
          </div>
        )}

        {/* MATERIAL RETURN INSPECTION ITEMS */}
        {workflowKind === "material_return" &&
          selectedMethodName === "inspect" && (
            <div className="mt-4 space-y-4 rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-500/20 dark:bg-amber-500/10">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10">
                  <Icon
                    icon="solar:inbox-in-line-duotone"
                    className="text-xl text-amber-600"
                  />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    Inspect Return Items
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Enter accepted/rejected quantities for each pending item.
                  </p>
                </div>
              </div>

              {/* Progress Indicator */}
              <div className="rounded-lg bg-white p-3 dark:bg-slate-800">
                <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500">
                  <span>Inspection Progress</span>
                  <span>
                    {inspectionItems.filter((item) => item.inspected).length} /{" "}
                    {inspectionItems.length} items inspected
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-amber-500 transition-all"
                    style={{
                      width: `${
                        inspectionItems.length > 0
                          ? (inspectionItems.filter((item) => item.inspected)
                              .length /
                              inspectionItems.length) *
                            100
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>

              {/* Inspection Items List */}
              <div className="space-y-3">
                {inspectionItems.map((item) => (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-4 ${
                      item.inspected
                        ? "border-emerald-500 bg-emerald-50/60 dark:border-emerald-800/20 dark:bg-slate-950"
                        : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950"
                    }`}
                  >
                    <div className="grid gap-4 md:grid-cols-12">
                      {/* Item Info */}
                      <div className="md:col-span-5">
                        <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                          {item.productName}
                        </p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          Returned Qty: {item.returnedQty}
                        </p>
                      </div>

                      {/* Accepted Qty Input */}
                      <div className="md:col-span-2">
                        <label className="text-xs font-medium uppercase tracking-wide text-slate-500">
                          Accepted Qty *
                        </label>
                        <input
                          type="number"
                          min="0"
                          max={item.returnedQty}
                          step="any"
                          value={item.acceptedQty}
                          onChange={(e) => {
                            const val = e.target.value;
                            const newAccepted =
                              val === "" ? 0 : parseFloat(val);

                            // Limit upper boundary dynamically
                            const boundedAccepted = Math.min(
                              newAccepted,
                              item.returnedQty,
                            );
                            const newRejected = Math.max(
                              0,
                              item.returnedQty - boundedAccepted,
                            );

                            setInspectionItems((prev) =>
                              prev.map((i) =>
                                i.id === item.id
                                  ? {
                                      ...i,
                                      acceptedQty:
                                        val === "" ? "" : boundedAccepted,
                                      rejectedQty: parseFloat(
                                        newRejected.toFixed(4),
                                      ),
                                      inspected:
                                        Math.abs(
                                          boundedAccepted +
                                            newRejected -
                                            item.returnedQty,
                                        ) < 0.0001,
                                    }
                                  : i,
                              ),
                            );
                          }}
                          className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/10 dark:border-slate-600 dark:bg-slate-800"
                          placeholder="0"
                        />
                      </div>

                      {/* Rejected Qty Display */}
                      <div className="md:col-span-2">
                        <label className="text-xs font-medium uppercase tracking-wide text-slate-500">
                          Rejected Qty
                        </label>
                        <div className="mt-1 rounded-lg bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700 dark:bg-rose-950/30 dark:text-rose-300">
                          {item.rejectedQty}
                        </div>
                      </div>

                      {/* Condition Selector */}
                      <div className="md:col-span-3">
                        <label className="text-xs font-medium uppercase tracking-wide text-slate-500">
                          Condition *
                        </label>
                        <select
                          value={item.condition}
                          onChange={(e) => {
                            setInspectionItems((prev) =>
                              prev.map((i) =>
                                i.id === item.id
                                  ? { ...i, condition: e.target.value }
                                  : i,
                              ),
                            );
                          }}
                          className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-sm focus:border-emerald-500 dark:border-slate-600 dark:bg-slate-800"
                        >
                          <option value="good">Good</option>
                          <option value="damaged">Damaged</option>
                          <option value="expired">Expired</option>
                          <option value="needs_repair">Needs Repair</option>
                        </select>
                      </div>
                    </div>

                    {/* Status Indicator Bar */}
                    <div className="mt-3 flex items-center gap-2">
                      {item.inspected ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                          <Icon
                            icon="heroicons:check-circle"
                            className="text-sm"
                          />
                          Inspected
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-500 dark:bg-slate-700 dark:text-slate-400">
                          <Icon icon="heroicons:clock" className="text-sm" />
                          Pending
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={handleClose}
            className="rounded-md bg-red-500 px-4 py-2 text-white hover:bg-red-600"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={
              loading ||
              isQuarantineDecide ||
              (workflowKind === "vendor-return" &&
                isVendorReturnReceiveReplacement &&
                vendorReturnDetailLoading) ||
              (workflowKind === "material_return" &&
                selectedMethodName === "inspect" &&
                !inspectionItems.every((item) => item.inspected))
            }
            className={clsx(
              "rounded-md px-4 py-2 text-white transition",
              loading ||
                isQuarantineDecide ||
                (workflowKind === "vendor-return" &&
                  isVendorReturnReceiveReplacement &&
                  vendorReturnDetailLoading) ||
                (workflowKind === "material_return" &&
                  selectedMethodName === "inspect" &&
                  !inspectionItems.every((item) => item.inspected))
                ? "cursor-not-allowed bg-green-400"
                : "bg-green-500 hover:bg-green-600",
            )}
          >
            {loading ? (
              <span className="flex items-center gap-2">
                <Icon icon="line-md:loading-loop" className="text-lg" />
                Loading...
              </span>
            ) : isQuarantineDecide ? (
              "Confirm lines above"
            ) : workflowKind === "material_return" &&
              selectedMethodName === "inspect" &&
              !inspectionItems.every((item) => item.inspected) ? (
              `Inspect all items (${inspectionItems.filter((item) => item.inspected).length}/${inspectionItems.length})`
            ) : (
              "Run Action"
            )}
          </button>
        </div>
      </Modal>
    </>
  );
}
