import React, { useEffect, useMemo, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { ScmAccessScopeNotice, ScmPageHeader, ScmStatusBadge } from "@/components/scm";
import { ScmDetailItem, ScmDetailSection, ScmItemsTable } from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import BomService from "@/services/BomService";

const bomService = BomService.forScope("feed"); // Finished Feed category only

export default function FeedBomDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [recordSyncing, setRecordSyncing] = useState(false);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender([permissions.bom.feed], user?.permissions || []);
  const canUpdate = authorizationService.canRender([permissions.bom.update], user?.permissions || []);
  const canPrint = authorizationService.canRender([permissions.bom.print], user?.permissions || []);
  const canCreateWorkOrder = authorizationService.canRender([permissions.workOrder.create], user?.permissions || []);
  // Same permission as BomIndex / BomForm.
  const canViewSecretName = authorizationService.canRender([permissions.bom.viewSecretName], user?.permissions || []);
  // On by default for permitted users; users without viewSecretName still only see the secretCode.
  const [revealSecretNames, setRevealSecretNames] = useState(true);
  // "name" = material A → Z (default), "desc" = highest qty first, "asc" = lowest qty first.
  const [qtySortOrder, setQtySortOrder] = useState("name");

  // Same rules as BomIndex / BomForm.
  const resolveProductName = (product, fallbackName) => {
    if (!product?.isSecretCode) {
      return fallbackName || product?.productName || "Unknown Product";
    }
    if (canViewSecretName && revealSecretNames) {
      return product?.productName || fallbackName || "Unknown Product";
    }
    return product?.secretCode || "Secret-coded product";
  };

  const sortedItems = useMemo(() => {
    const list = [...(record?.items || [])];
    const sortName = (item) => resolveProductName(item.product, item.product?.productName || item.productName);
    list.sort((a, b) => {
      if (qtySortOrder === "name") {
        // Alphabetical by the name actually shown (secret-coded products sort by their secretCode while masked).
        return sortName(a).localeCompare(sortName(b), undefined, { numeric: true, sensitivity: "base" });
      }
      const diff = (Number(a.quantity) || 0) - (Number(b.quantity) || 0);
      return qtySortOrder === "desc" ? -diff : diff;
    });
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [record?.items, qtySortOrder, revealSecretNames, canViewSecretName]);

  useEffect(() => {
    if (!canRead) {
      setLoading(false);
      return;
    }

    let active = true;

    async function loadRecord() {
      setLoading(true);
      setError("");

      try {
        const response = await bomService.getOne(id);

        if (active) {
          setRecord(response);
        }
      } catch (loadError) {
        if (active) {
          setError(bomService.getErrorMessage(loadError, "Failed to load BOM details."));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadRecord();

    return () => {
      active = false;
    };
  }, [canRead, id]);

  async function refreshRecord() {
    const response = await bomService.getOne(id);
    setRecord(response);
    return response;
  }

  async function syncRecordSections() {
    setRecordSyncing(true);
    setError("");

    try {
      await refreshRecord();
    } catch (loadError) {
      const message = bomService.getErrorMessage(loadError, "Failed to refresh BOM details.");
      setError(message);
      toast.error(message);
    } finally {
      setRecordSyncing(false);
    }
  }

  if (!canRead) {
    return <ScmAccessScopeNotice title="BOM access required" message="This account does not have BOM read permission, so the BOM detail screen is hidden." />;
  }

  if (loading) return <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">Loading BOM details...</div>;
  if (error && !record) return <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-6 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">{error}</div>;
  if (!record) return <div className="py-20 text-center text-slate-500">Record not found.</div>;

  const finishedProductName = resolveProductName(
    record.product,
    record.product?.productName || record.productName || record.product?.name || "",
  );

  return (
    <div>
      <ScmPageHeader title={record.code} subtitle={`Feed BOM for ${finishedProductName}`} backLink="/feed-bom">
        {canViewSecretName && (
          <ScmActionButton
            icon={revealSecretNames ? "heroicons:eye-slash" : "heroicons:eye"}
            label={revealSecretNames ? "Hide Secret Names" : "Reveal Secret Names"}
            variant="warning"
            onClick={() => setRevealSecretNames((prev) => !prev)}
          />
        )}
        {canUpdate && <ScmActionButton icon="heroicons:pencil-square" label="Edit" variant="secondary" onClick={() => navigate(`/feed-bom-update/${record.id}`)} />}
        {canCreateWorkOrder && record.status === "active" && (
          <ScmActionButton
            icon="heroicons:cog-6-tooth"
            label="Create Work Order"
            variant="primary"
            onClick={() => navigate("/work-order-create", { state: { bomId: record.id } })}
          />
        )}
        {canPrint && <ScmActionButton icon="heroicons:printer" label="Print" variant="secondary" onClick={() => window.print()} />}
      </ScmPageHeader>
      {error && <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">{error}</div>}
      <ScmDetailSection title="BOM summary" className="mb-6" onSync={syncRecordSections} syncing={recordSyncing} syncDisabled={recordSyncing} syncLabel="Sync BOM summary">
        <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-4">
          <ScmDetailItem label="BOM Code" value={record.code} />
          <ScmDetailItem label="Product" value={finishedProductName} />
          <ScmDetailItem label="Version" value={record.version || "1.0"} />
          <ScmDetailItem label="Output Qty" value={record.outputQty || 1} />
          <ScmDetailItem label="Output UOM" value={record.outputUom || "-"} />
          <ScmDetailItem label="Expected Yield" value={`${record.expectedYield || 0}%`} />
          <ScmDetailItem label="Total Cost" value={`৳${record.totalCost?.toLocaleString()}`} />
          <ScmDetailItem label="Per Unit Cost" value={`৳${((Number(record.totalCost) || 0) / (Number(record.outputQty) || 1)).toLocaleString(undefined, { maximumFractionDigits: 2 })}`} />
          <ScmDetailItem
            label="Running Per Unit Cost"
            value={`৳${(
              (record.items || []).reduce((sum, item) => {
                const runningUnitCost = Number(item.product?.basePrice || 0);
                const quantityWithScrap = Number(item.quantityWithScrap || item.quantity || 0);
                return sum + (runningUnitCost * quantityWithScrap);
              }, 0) / (Number(record.outputQty) || 1)
            ).toLocaleString(undefined, { maximumFractionDigits: 2 })}`}
          />
          <ScmDetailItem label="Status" value={<ScmStatusBadge status={record.status} />} />
        </div>
      </ScmDetailSection>

      {record.items?.length > 0 && (
        <ScmDetailSection title="Components" className="mb-6" onSync={syncRecordSections} syncing={recordSyncing} syncDisabled={recordSyncing} syncLabel="Sync BOM components">
          <div className="mb-3 flex justify-end">
            <ScmActionButton
              icon={qtySortOrder === "desc" ? "heroicons:bars-arrow-down" : qtySortOrder === "asc" ? "heroicons:bars-arrow-up" : "heroicons:bars-3-bottom-left"}
              label={qtySortOrder === "desc" ? "Qty: Highest first" : qtySortOrder === "asc" ? "Qty: Lowest first" : "Material: A → Z"}
              variant="secondary"
              onClick={() => setQtySortOrder((prev) => (prev === "desc" ? "asc" : prev === "asc" ? "name" : "desc"))}
            />
          </div>
          <ScmItemsTable
            columns={[
              { header: "Material", accessor: "productName" },
              { header: "Qty Required", accessor: "quantity" },
              { header: "Unit", accessor: "uom" },
              { header: "BOM wise unit cost", accessor: "bomWiseUnitCost" },
              { header: "BOM wise total cost", accessor: "bomWiseTotalCost" },
              { header: "Running unit cost", accessor: "runningUnitCost" },
              { header: "Running total cost", accessor: "runningTotalCost" },
            ]}
            data={sortedItems.map((item) => {
              const runningUnitCost = Number(item.product?.basePrice || 0);
              const quantityWithScrap = Number(item.quantityWithScrap || item.quantity || 0);
              return {
                productName: resolveProductName(item.product, item.product?.productName || item.productName),
                quantity: item.quantity,
                uom: item.uom || "pc",
                bomWiseUnitCost: Number(item.unitCost || 0).toFixed(2),
                bomWiseTotalCost: Number(item.totalCost || 0).toFixed(2),
                runningUnitCost: runningUnitCost.toFixed(2),
                runningTotalCost: (runningUnitCost * quantityWithScrap).toFixed(2),
              };
            })}
          />
          {(() => {
            const totalQty = record.items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
            const totalBomWiseCost = record.items.reduce((sum, item) => sum + (Number(item.totalCost) || 0), 0);
            const totalRunningCost = record.items.reduce((sum, item) => {
              const runningUnitCost = Number(item.product?.basePrice || 0);
              const quantityWithScrap = Number(item.quantityWithScrap || item.quantity || 0);
              return sum + (runningUnitCost * quantityWithScrap);
            }, 0);
            const outputQtyNum = Number(record.outputQty) || 1;
            const perUnitCost = totalBomWiseCost / outputQtyNum;
            const runningPerUnitCost = totalRunningCost / outputQtyNum;
            return (
              <div className="mt-3 flex flex-wrap items-center justify-end gap-x-6 gap-y-1 border-t border-slate-200 pt-3 text-sm dark:border-slate-700">
                <span className="text-slate-500 dark:text-slate-400">
                  Total Qty: <span className="font-semibold text-slate-700 dark:text-slate-200">{totalQty.toLocaleString(undefined, { maximumFractionDigits: 4 })}</span>
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  BOM wise total cost: <span className="font-semibold text-slate-700 dark:text-slate-200">৳{totalBomWiseCost.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  Per unit cost: <span className="font-semibold text-slate-700 dark:text-slate-200">৳{perUnitCost.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  Running total cost: <span className="font-semibold text-emerald-600 dark:text-emerald-400">৳{totalRunningCost.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  Running per unit cost: <span className="font-semibold text-emerald-600 dark:text-emerald-400">৳{runningPerUnitCost.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
                </span>
                <span className="font-semibold text-slate-700 dark:text-slate-200">Total BOM Cost: ৳{record.totalCost?.toLocaleString()}</span>
              </div>
            );
          })()}
        </ScmDetailSection>
      )}
    </div>
  );
}