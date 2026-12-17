import React, { useEffect, useMemo, useState,useRef } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { ScmAccessScopeNotice, ScmPageHeader, ScmStatusBadge } from "@/components/scm";
import { ScmDetailItem, ScmDetailSection } from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import WarrantyService from "@/services/WarrantyService";
import useSidebar from "@/hooks/useSidebar";

const warrantyService = new WarrantyService();

export default function WarrantyDetails() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { user } = useSelector((state) => state.auth);
  
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [runningAction, setRunningAction] = useState(false);
  const [recordSyncing, setRecordSyncing] = useState(false);
   const [sidebarCollapsed, setSidebarCollapsed] = useSidebar();
  const sidebarCollapsedOnEnterRef = useRef(sidebarCollapsed);

  // Default the sidebar to collapsed 
  useEffect(() => {
    setSidebarCollapsed(true);

    return () => {
      setSidebarCollapsed(sidebarCollapsedOnEnterRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender([permissions.warranty.read], user?.permissions || []);
  const canUpdate = authorizationService.canRender([permissions.warranty.update], user?.permissions || []);
  const canApprove = authorizationService.canRender([permissions.warranty.approve], user?.permissions || []); // e.g. for Voiding
  const canPrint = authorizationService.canRender([permissions.warranty.print], user?.permissions || []);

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
        const nextRecord = await warrantyService.getWarranty(id);
        if (active) {
          setRecord(nextRecord);
        }
      } catch (loadError) {
        if (active) {
          setError(warrantyService.getErrorMessage(loadError, "Failed to load warranty details."));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadRecord();
    return () => { active = false; };
  }, [canRead, id]);

  async function refreshRecord() {
    const nextRecord = await warrantyService.getWarranty(id);
    setRecord(nextRecord);
  }

  async function runAction(action, successMessage) {
    setRunningAction(true);
    setError("");

    try {
      await action();
      await refreshRecord();
      toast.success(successMessage);
    } catch (actionError) {
      const message = warrantyService.getErrorMessage(actionError, "Action failed.");
      setError(message);
      toast.error(message);
    } finally {
      setRunningAction(false);
    }
  }

  async function syncRecordSections() {
    setRecordSyncing(true);
    setError("");

    try {
      await refreshRecord();
    } catch (loadError) {
      const message = warrantyService.getErrorMessage(loadError, "Failed to refresh warranty details.");
      setError(message);
      toast.error(message);
    } finally {
      setRecordSyncing(false);
    }
  }

  const handleVoid = () => {
    if (window.confirm("Are you sure you want to void this warranty? This cannot be undone.")) {
      runAction(() => warrantyService.voidWarranty(record.id), "Warranty has been voided.");
    }
  };

  if (!canRead) {
    return <ScmAccessScopeNotice title="Warranty access required" message="You do not have permission to view warranty details." />;
  }

  if (loading) return <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">Loading warranty...</div>;
  if (error && !record) return <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-6 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">{error}</div>;
  if (!record) return <div className="py-20 text-center text-slate-500">Warranty record not found.</div>;

  const syncDisabled = recordSyncing || runningAction;

  return (
    <div>
      <ScmPageHeader 
        title={record.serialNo || `WARR-${record.id}`} 
        subtitle="Warranty Information & Coverage" 
        backLink="/warranties"
      >
        {canUpdate && (
          <ScmActionButton 
            icon="heroicons:pencil-square" 
            label="Edit" 
            variant="secondary" 
            onClick={() => navigate(`/warranty-update/${record.id}`)} 
          />
        )}
        
        {/* Contextual Action: Create Claim from this Warranty */}
        {record.status === 'active' && (
          <ScmActionButton 
            icon="heroicons:plus-circle" 
            label="File Claim" 
            variant="primary" 
            onClick={() => navigate(`/warranty-claim-create?warrantyId=${record.id}`)} 
          />
        )}

        {record.status === 'active' && canApprove && (
          <ScmActionButton 
            icon="heroicons:no-symbol" 
            label="Void" 
            variant="danger" 
            onClick={handleVoid} 
            disabled={runningAction} 
          />
        )}

        {canPrint && <ScmActionButton icon="heroicons:printer" label="Print" variant="secondary" onClick={() => window.print()} />}
      </ScmPageHeader>

      {error && <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">{error}</div>}

      <ScmDetailSection title="Warranty summary" className="mb-6" onSync={syncRecordSections} syncing={recordSyncing} syncDisabled={syncDisabled} syncLabel="Sync warranty summary">
        <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-4">
          <ScmDetailItem label="Product" value={record.productName} />
          <ScmDetailItem label="Vendor" value={record.vendorName} />
          <ScmDetailItem label="Serial No" value={record.serialNo || "-"} />
          <ScmDetailItem label="Batch No" value={record.batchNo || "-"} />
          <ScmDetailItem label="Asset Tag" value={record.assetTag || "-"} />
          <ScmDetailItem label="Warranty Type" value={<span className="capitalize">{record.warrantyType}</span>} />
          <ScmDetailItem label="Status" value={<ScmStatusBadge status={record.status} />} />
          <ScmDetailItem label="Purchase Date" value={record.purchaseDate} />
          <ScmDetailItem label="Start Date" value={record.warrantyStartDate} />
          <ScmDetailItem label="End Date" value={record.warrantyEndDate} />
          <ScmDetailItem label="Duration" value={`${record.warrantyMonths} Months`} />
          <ScmDetailItem label="Total Claims" value={record.totalClaims || "0"} />
          <ScmDetailItem label="Claim Value" value={`৳${Number(record.totalClaimValue || 0).toLocaleString()}`} />
          <ScmDetailItem label="PO Reference" value={record.poCode || "-"} />
          <ScmDetailItem label="GRN Reference" value={record.grnCode || "-"} />
        </div>
      </ScmDetailSection>

      <ScmDetailSection title="Coverage & Terms" className="mb-6" onSync={syncRecordSections} syncing={recordSyncing} syncDisabled={syncDisabled} syncLabel="Sync coverage terms">
        <div className="grid gap-6 md:grid-cols-2">
          <div>
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Coverage Details</h4>
            <p className="text-sm text-slate-600 dark:text-slate-400">{record.coverageDetails || "Standard manufacturer warranty terms apply."}</p>
          </div>
          <div>
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Exclusions</h4>
            <p className="text-sm text-slate-600 dark:text-slate-400">{record.exclusions || "Physical damage, liquid spills, and unauthorized repairs."}</p>
          </div>
        </div>
      </ScmDetailSection>

      <ScmDetailSection title="Support Contact" className="mb-6" onSync={syncRecordSections} syncing={recordSyncing} syncDisabled={syncDisabled} syncLabel="Sync support contact">
        <div className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
          <ScmDetailItem label="Vendor Contact" value={record.vendorContact || "-"} />
          <ScmDetailItem label="Service Center" value={record.serviceCenter || "-"} />
          <ScmDetailItem label="Center Phone" value={record.serviceCenterPhone || "-"} />
        </div>
      </ScmDetailSection>

      <ScmDetailSection title="Remarks" className="mb-6" onSync={syncRecordSections} syncing={recordSyncing} syncDisabled={syncDisabled} syncLabel="Sync warranty remarks">
        <p className="text-sm text-slate-600 dark:text-slate-400">{record.remarks || "No additional remarks."}</p>
      </ScmDetailSection>
    </div>
  );
}