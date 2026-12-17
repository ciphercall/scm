import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";
import RecheckRequisitionService from "@/services/RecheckRequisitionService";
import { toNumber } from "./purchaseRequisitionPlannerUtils";

const buildInitialPlans = (lines = []) =>
  Object.fromEntries(
    lines.map((line) => [
      line.quarantineItemId,
      {
        selected: false,
        purchaseQty: line.defaultPurchaseQty ?? line.outstandingQty ?? 0,
        remarks: "",
      },
    ]),
  );

/**
 * State + actions for the Recheck tab of the requisition planner.
 * Lives in the planner (not inside the tab) so the left grid, the
 * Processing Bucket and the action bar all read the same selections.
 */
export default function useRecheckRequisition({ active, onCreated }) {
  const serviceRef = useRef(null);
  if (!serviceRef.current) serviceRef.current = new RecheckRequisitionService();
  const service = serviceRef.current;

  const [snapshot, setSnapshot] = useState(null);
  const [plans, setPlans] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [showInactive, setShowInactive] = useState(false);

  const loadSnapshot = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const next = await service.getRecheckSnapshot({ includeInactive: showInactive });
      setSnapshot(next);
      setPlans((prev) => {
        const fresh = buildInitialPlans(next?.lines || []);
        Object.keys(fresh).forEach((id) => {
          if (prev[id]) fresh[id] = prev[id];
        });
        return fresh;
      });
    } catch (e) {
      setError(service.getErrorMessage(e, "Failed to load recheck planning data"));
    } finally {
      setLoading(false);
    }
  }, [service, showInactive]);

  useEffect(() => {
    if (active) loadSnapshot();
  }, [active, loadSnapshot]);

  const lines = useMemo(() => snapshot?.lines || [], [snapshot]);

  const filteredLines = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return lines;
    return lines.filter((l) =>
      [l.recheckNo, l.productName, l.productCode, l.sectorName, l.categoryName]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(term)),
    );
  }, [lines, search]);

  // category -> product -> recheck lines (same shape as the request grid)
  const groups = useMemo(() => {
    const categories = new Map();
    filteredLines.forEach((line) => {
      const categoryName = line.categoryName || "Uncategorized";
      if (!categories.has(categoryName)) {
        categories.set(categoryName, { groupName: categoryName, products: new Map(), lineCount: 0 });
      }
      const category = categories.get(categoryName);
      const productKey = String(line.productId);
      if (!category.products.has(productKey)) {
        category.products.set(productKey, {
          productId: line.productId,
          productName: line.productName || `Product #${line.productId}`,
          productCode: line.productCode,
          lines: [],
        });
      }
      category.products.get(productKey).lines.push(line);
      category.lineCount += 1;
    });
    return [...categories.values()]
      .map((c) => ({ ...c, products: [...c.products.values()] }))
      .sort((a, b) => a.groupName.localeCompare(b.groupName));
  }, [filteredLines]);

  const isSelectable = (line) => line.outstandingQty > 0;

  const selectedLines = useMemo(
    () => lines.filter((l) => plans[l.quarantineItemId]?.selected && isSelectable(l)),
    [lines, plans],
  );

  // Processing Bucket rows: category -> selected recheck lines
  const bucketRows = useMemo(() => {
    const byCategory = new Map();
    selectedLines.forEach((line) => {
      const category = line.categoryName || "Uncategorized";
      if (!byCategory.has(category)) byCategory.set(category, []);
      byCategory.get(category).push(line);
    });
    let serial = 0;
    return [...byCategory.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([category, rows]) => ({
        category,
        rows: rows.map((line) => ({ line, serial: ++serial })),
      }));
  }, [selectedLines]);

  const summary = useMemo(
    () => ({
      lineCount: lines.length,
      selectedCount: selectedLines.length,
      categoryCount: bucketRows.length,
      selectedQty: selectedLines.reduce(
        (sum, l) => sum + toNumber(plans[l.quarantineItemId]?.purchaseQty),
        0,
      ),
    }),
    [lines, selectedLines, bucketRows, plans],
  );

  const updatePlan = useCallback((id, patch) => {
    setPlans((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
  }, []);

  const setSelection = useCallback((targetLines, checked) => {
    setPlans((prev) => {
      const next = { ...prev };
      targetLines.forEach((l) => {
        if (l.outstandingQty > 0) {
          next[l.quarantineItemId] = { ...next[l.quarantineItemId], selected: checked };
        }
      });
      return next;
    });
  }, []);

  const removeFromBucket = useCallback(
    (id) => updatePlan(id, { selected: false }),
    [updatePlan],
  );

  const validate = (referenceMainSectorId) => {
    if (!referenceMainSectorId) return "Select the reference main inventory sector in Planner Settings.";
    if (!selectedLines.length) return "Select at least one recheck line.";
    for (const line of selectedLines) {
      const qty = toNumber(plans[line.quarantineItemId]?.purchaseQty);
      const label = `${line.recheckNo} • ${line.productName}`;
      if (qty <= 0) return `Enter a purchase quantity greater than zero for ${label}.`;
      if (qty > line.outstandingQty + 0.0001)
        return `${label}: quantity exceeds the outstanding ${line.outstandingQty}.`;
    }
    return "";
  };

  const submit = async ({ formData, referenceMainSectorId }) => {
    const problem = validate(referenceMainSectorId);
    if (problem) {
      setError(problem);
      toast.error(problem);
      return;
    }
    setSaving(true);
    setError("");
    try {
      const result = await service.processRecheck({
        referenceMainSectorId: Number(referenceMainSectorId),
        prType: formData.prType,
        priority: formData.priority,
        prDate: formData.prDate,
        requiredDate: formData.requiredDate,
        validUntil: formData.validUntil || null,
        justification: formData.justification || "",
        termsConditions: formData.termsConditions || "",
        note: formData.note || "",
        recheckPlans: selectedLines.map((l) => ({
          quarantineItemId: l.quarantineItemId,
          selected: true,
          purchaseQty: toNumber(plans[l.quarantineItemId].purchaseQty),
          remarks: plans[l.quarantineItemId].remarks || null,
        })),
      });
      const count = result?.summary?.requisitionCount || 0;
      toast.success(`${count} recheck purchase requisition${count === 1 ? "" : "s"} created.`);
      onCreated?.(result);
    } catch (e) {
      const message = service.getErrorMessage(e, "Failed to create recheck requisition");
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  return {
    loading,
    saving,
    error,
    search,
    setSearch,
    showInactive,
    setShowInactive,
    reload: loadSnapshot,
    plans,
    groups,
    bucketRows,
    selectedLines,
    summary,
    isSelectable,
    updatePlan,
    setSelection,
    removeFromBucket,
    submit,
  };
}
