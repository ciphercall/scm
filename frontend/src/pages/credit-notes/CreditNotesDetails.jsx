import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { toast } from "react-toastify";
import Button from "@/components/ui/Button";
import CreditNotesService from "@/services/CreditNotesService";
import { handleSidebarCollapsed } from "@/store/layout";
import { useDispatch } from "react-redux";
import { DocumentTextIcon } from "@heroicons/react/24/solid";
import { toDateTime } from "@/utils/dateOnly";

function formatDateTime(value) {
  return value ? toDateTime(value) : "-";
}

function formatAmount(value) {
  return Number(value || 0).toLocaleString();
}

export default function CreditNotesDetails() {
  const dispatch = useDispatch();
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const svc = new CreditNotesService();

  useEffect(() => {
    (async () => {
      try {
        const res = await svc.getOne(id);
        setData(res);
      } catch (err) {
        console.error("Failed to load credit note details:", err);
        toast.error("Failed to load credit note details.");
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  useEffect(() => {
    dispatch(handleSidebarCollapsed(true));
    return () => dispatch(handleSidebarCollapsed(false));
  }, [dispatch]);

  if (loading) {
    return <div className="p-10 text-center text-slate-400 dark:text-slate-300">Loading details...</div>;
  }

  if (!data) {
    return <div className="p-10 text-center text-slate-400 dark:text-slate-300">No data found.</div>;
  }

  const detailRows = [
    ["Credit Note No", data.creditNoteNo || data.id],
    ["Date", data.creditNoteDate],
    ["Vendor", data.vendor?.dealerName || data.vendor?.name || "-"],
    ["Company", data.company?.nameEn || data.company?.name || "-"],
    ["Supplier Invoice", data.invoice?.invoiceNo || data.invoiceId || "-"],
    ["GRN", data.grn?.grnNo || data.grnId || "-"],
    ["Reason", data.reason || "-"],
    ["Amount", formatAmount(data.amount)],
    ["Tax Amount", formatAmount(data.taxAmount)],
    ["Total Amount", formatAmount(data.totalAmount)],
    ["Balance", formatAmount(data.balanceAmount)],
    ["Status", data.status || "-"],
    ["Description", data.description || "-"],
    ["Created By", data.createdBy?.name || data.created_by || "-"],
    ["Updated By", data.updatedBy?.name || data.updated_by || "-"],
    ["Created At", formatDateTime(data.createdAt || data.created_at)],
    ["Updated At", formatDateTime(data.updatedAt || data.updated_at)],
  ];

  return (
    <div className="p-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-2xl font-bold text-slate-800 dark:text-slate-100">
            <DocumentTextIcon className="h-7 w-7 text-primary-500" />
            Credit Note Details
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Review party, amount, and status information for this credit note.
          </p>
        </div>

        <Link to="/credit-notes">
          <Button icon="heroicons:arrow-left" className="btn-sm bg-primary-500 text-white hover:bg-primary-600">
            Back
          </Button>
        </Link>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
        <div className="bg-gradient-to-r from-primary-600 to-primary-400 px-6 py-3 text-white">
          <h3 className="text-lg font-semibold">Credit Note #{data.creditNoteNo || data.id}</h3>
        </div>

        <div className="grid grid-cols-1 gap-4 p-6 md:grid-cols-2 xl:grid-cols-3">
          {detailRows.map(([label, value]) => (
            <div key={label} className="rounded-xl border border-slate-100 p-4 dark:border-slate-800">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</p>
              <p className="mt-2 text-sm font-medium text-slate-800 dark:text-slate-100">{value || "-"}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}