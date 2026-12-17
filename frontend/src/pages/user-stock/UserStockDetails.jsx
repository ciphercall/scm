import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { ScmAccessScopeNotice, ScmPageHeader, ScmStatusBadge } from "@/components/scm";
import { ScmDetailItem, ScmDetailSection } from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import Modal from "@/components/ui/Modal";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import StockCustodyService from "@/services/StockCustodyService";
import SectorService from "@/services/SectorService";

const custodyService = new StockCustodyService();
const sectorService = new SectorService();

export default function UserStockDetails() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { user } = useSelector((state) => state.auth);
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [returnOpen, setReturnOpen] = useState(false);
  const [returnQty, setReturnQty] = useState("");
  const [returnSectorId, setReturnSectorId] = useState("");
  const [returnPool, setReturnPool] = useState("available");
  const [sectors, setSectors] = useState([]);
  const [saving, setSaving] = useState(false);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender(
    [permissions.stockCustody.read],
    user?.permissions || [],
  );
  const canReturn = authorizationService.canRender(
    [permissions.stockCustody.return],
    user?.permissions || [],
  );

  async function loadRecord() {
    setLoading(true);
    try {
      const nextRecord = await custodyService.getOne(id);
      setRecord(nextRecord);
      setReturnSectorId(String(nextRecord.sectorId || ""));
    } catch (error) {
      toast.error(custodyService.getErrorMessage(error, "Failed to load custody record."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!canRead) {
      setLoading(false);
      return undefined;
    }
    loadRecord();
    sectorService.getSectorFilterList().then((list) => setSectors(sectorService.normalizeList(list)));
    return undefined;
  }, [canRead, id]);

  async function handleReturn() {
    setSaving(true);
    try {
      await custodyService.returnQty(id, {
        returnQty: Number(returnQty),
        returnSectorId: returnSectorId ? Number(returnSectorId) : undefined,
        returnPool,
      });
      toast.success("Stock returned from user custody.");
      setReturnOpen(false);
      setReturnQty("");
      await loadRecord();
    } catch (error) {
      toast.error(custodyService.getErrorMessage(error, "Return failed."));
    } finally {
      setSaving(false);
    }
  }

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="User stock access required"
        message="This account does not have stock custody read permission."
      />
    );
  }

  if (loading) {
    return <div className="py-20 text-center text-slate-500">Loading custody details...</div>;
  }

  if (!record) {
    return <div className="py-20 text-center text-slate-500">Record not found.</div>;
  }

  return (
    <div className="space-y-6 pb-6">
      <ScmPageHeader title={`User Stock #${record.id}`} backLink="/user-stock">
        {canReturn && record.balanceQty > 0 ? (
          <ScmActionButton
            icon="heroicons:arrow-uturn-left"
            label="Return Stock"
            variant="primary"
            onClick={() => setReturnOpen(true)}
          />
        ) : null}
      </ScmPageHeader>

      <ScmDetailSection title="Assignment overview">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <ScmDetailItem label="Status" value={<ScmStatusBadge status={record.status} />} />
          <ScmDetailItem label="User ID" value={record.custodyHolderId} />
          <ScmDetailItem label="Product" value={record.productName} />
          <ScmDetailItem label="SKU" value={record.sku} />
          <ScmDetailItem label="Sector" value={record.sectorName} />
          <ScmDetailItem label="Assigned qty" value={record.assignedQty} />
          <ScmDetailItem label="Returned qty" value={record.returnedQty} />
          <ScmDetailItem label="Balance qty" value={record.balanceQty} />
          <ScmDetailItem label="Condition" value={record.stockCondition} />
          <ScmDetailItem label="Assigned at" value={record.assignedAt} />
          <ScmDetailItem label="Expected return" value={record.expectedReturnAt || "-"} />
          <ScmDetailItem label="Assigned by" value={record.assignedByName} />
        </div>
      </ScmDetailSection>

      <Modal activeModal={returnOpen} onClose={() => setReturnOpen(false)} title="Return stock">
        <div className="space-y-4">
          <label className="block text-sm font-medium">
            Return qty
            <input
              type="number"
              min="0.0001"
              step="0.0001"
              max={record.balanceQty}
              value={returnQty}
              onChange={(event) => setReturnQty(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900"
            />
          </label>
          <label className="block text-sm font-medium">
            Return sector
            <select
              value={returnSectorId}
              onChange={(event) => setReturnSectorId(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900"
            >
              {sectors.map((sector) => (
                <option key={sector.id || sector.value} value={sector.id || sector.value}>
                  {sector.name || sector.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium">
            Return destination
            <select
              value={returnPool}
              onChange={(event) => setReturnPool(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900"
            >
              <option value="available">Good — back to available stock</option>
              <option value="quarantine">Damaged / unusable — send to quarantine</option>
            </select>
          </label>
          <div className="flex justify-end gap-2">
            <ScmActionButton label="Cancel" variant="secondary" onClick={() => setReturnOpen(false)} />
            <ScmActionButton
              label={saving ? "Returning..." : "Confirm Return"}
              variant="primary"
              onClick={handleReturn}
              disabled={saving}
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
