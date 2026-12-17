import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { ScmAccessScopeNotice, ScmPageHeader, ScmSearchableSelect } from "@/components/scm";
import { ScmDetailSection } from "@/components/scm/ScmDetailParts";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import StockCustodyService from "@/services/StockCustodyService";
import StockService from "@/services/StockService";
import SectorService, { sectorLabel } from "@/services/SectorService";
import UserService from "@/services/UserService";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";

const custodyService = new StockCustodyService();
const stockService = new StockService();
const sectorService = new SectorService();
const userService = new UserService();

export default function UserStockForm() {
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [users, setUsers] = useState([]);
  const [sectors, setSectors] = useState([]);
  const [stockLines, setStockLines] = useState([]);
  const [form, setForm] = useState({
    custodyHolderId: "",
    sectorId: "",
    stockKey: "",
    assignedQty: "",
    expectedReturnAt: "",
    remarks: "",
  });
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canCreate = authorizationService.canRender(
    [permissions.stockCustody.create],
    user?.permissions || [],
  );

  const selectedStock = useMemo(
    () => stockLines.find((line) => line.key === form.stockKey) || null,
    [form.stockKey, stockLines],
  );

  useEffect(() => {
    async function loadReferences() {
      try {
        const [userList, sectorList] = await Promise.all([
          userService.getSelector(),
          sectorService.getSectorFilterList(),
        ]);
        setUsers(Array.isArray(userList) ? userList : userList?.items || []);
        setSectors(sectorService.normalizeList(sectorList));
      } catch (error) {
        toast.error("Failed to load assignment references.");
      } finally {
        setLoading(false);
      }
    }

    if (canCreate) loadReferences();
    else setLoading(false);
  }, [canCreate]);

  useEffect(() => {
    async function loadStockLines() {
      if (!form.sectorId) {
        setStockLines([]);
        return;
      }

      try {
        const snapshot = await stockService.getCurrentSnapshot({
          sectorId: form.sectorId,
          stockPool: "available",
        });
        setStockLines(
          (snapshot || []).map((line) => ({
            ...line,
            key: `${line.productId}-${line.sectorId}-${line.batchNo || "na"}-${line.stockCondition || "good"}`,
            label: `${line.productName} | ${line.sku} | Avail ${line.availableQty} | ${line.stockCondition}`,
          })),
        );
      } catch {
        setStockLines([]);
      }
    }

    loadStockLines();
  }, [form.sectorId]);

  async function handleSubmit() {
    if (!form.custodyHolderId || !selectedStock?.id) {
      toast.error("Select a user and stock line.");
      return;
    }

    setSaving(true);
    try {
      await custodyService.assign({
        custodyType: "employee",
        custodyHolderId: Number(form.custodyHolderId),
        stockId: selectedStock.id,
        assignedQty: Number(form.assignedQty),
        expectedReturnAt: form.expectedReturnAt || null,
        remarks: form.remarks || null,
      });
      toast.success("Stock assigned to user.");
      prefetchNavigate("/user-stock", { source: "workflow-action" });
    } catch (error) {
      toast.error(custodyService.getErrorMessage(error, "Unable to assign stock."));
    } finally {
      setSaving(false);
    }
  }

  if (!canCreate) {
    return (
      <ScmAccessScopeNotice
        title="Assign stock not allowed"
        message="This account does not have stock custody create permission."
      />
    );
  }

  if (loading) {
    return <div className="py-20 text-center text-slate-500">Loading assignment form...</div>;
  }

  return (
    <div className="space-y-6 pb-6">
      <ScmPageHeader title="Assign User Stock" backLink="/user-stock" />
      <ScmDetailSection title="Assignment details">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            User *
            <select
              value={form.custodyHolderId}
              onChange={(event) =>
                setForm((current) => ({ ...current, custodyHolderId: event.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900"
            >
              <option value="">Select user</option>
              {users.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name || entry.email || `User ${entry.id}`}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Source sector *
            <ScmSearchableSelect
              value={form.sectorId}
              onChange={(value) =>
                setForm((current) => ({ ...current, sectorId: value, stockKey: "" }))
              }
              options={sectors.map((sector) => ({
                value: String(sector.id || sector.value),
                label: sectorLabel(sector),
              }))}
              placeholder="Select sector"
            />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Stock line *
            <select
              value={form.stockKey}
              onChange={(event) =>
                setForm((current) => ({ ...current, stockKey: event.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900"
            >
              <option value="">Select available stock line</option>
              {stockLines.map((line) => (
                <option key={line.key} value={line.key}>
                  {line.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Assigned qty *
            <input
              type="number"
              min="0.0001"
              step="0.0001"
              value={form.assignedQty}
              onChange={(event) =>
                setForm((current) => ({ ...current, assignedQty: event.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900"
            />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Expected return
            <input
              type="date"
              value={form.expectedReturnAt}
              onChange={(event) =>
                setForm((current) => ({ ...current, expectedReturnAt: event.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900"
            />
          </label>
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300 md:col-span-2 xl:col-span-3">
            Remarks
            <textarea
              rows={3}
              value={form.remarks}
              onChange={(event) =>
                setForm((current) => ({ ...current, remarks: event.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900"
            />
          </label>
        </div>
      </ScmDetailSection>
      <div className="flex gap-3">
        <ScmActionButton
          icon="heroicons:check"
          label={saving ? "Saving..." : "Assign Stock"}
          variant="primary"
          onClick={handleSubmit}
          disabled={saving}
        />
        <ScmActionButton
          icon="heroicons:x-mark"
          label="Cancel"
          variant="secondary"
          onClick={() => navigate("/user-stock")}
        />
      </div>
    </div>
  );
}
