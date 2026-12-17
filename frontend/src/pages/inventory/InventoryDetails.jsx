import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { toast } from "react-toastify";
import Button from "@/components/ui/Button";
import InventoryService from "@/services/InventoryService";

// Redux Sidebar
import { handleSidebarCollapsed } from "@/store/layout";
import { useDispatch } from "react-redux";

import {
  CubeIcon,
  DocumentTextIcon,
  ClipboardDocumentListIcon,
  UserCircleIcon,
  CheckCircleIcon,
  ClockIcon,
  ArrowPathIcon,
} from "@heroicons/react/24/solid";

export default function InventoryDetails() {
  const dispatch = useDispatch();
  const { id } = useParams();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const svc = new InventoryService();

  useEffect(() => {
    (async () => {
      try {
        const res = await svc.getOne(id);
        // Assuming your API returns { data: { ... } } or just the object
        setData(res?.data || res);
      } catch (err) {
        console.error("❌ Failed to load inventory details:", err);
        toast.error("Failed to load inventory details.");
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  // Auto collapse sidebar
  useEffect(() => {
    dispatch(handleSidebarCollapsed(true));
    return () => dispatch(handleSidebarCollapsed(false));
  }, [dispatch]);

  if (loading)
    return (
      <div className="flex h-96 items-center justify-center text-slate-400">
        <ArrowPathIcon className="h-8 w-8 animate-spin text-primary-500" />
        <span className="ml-2">Loading details...</span>
      </div>
    );

  if (!data)
    return (
      <div className="p-10 text-center text-slate-400">No data found.</div>
    );

  const InfoRow = ({ label, value, className = "" }) => (
    <div className="flex justify-between border-b border-slate-100 py-2 dark:border-slate-700">
      <span className="text-sm font-medium text-slate-500 dark:text-slate-300">
        {label}
      </span>
      <span className={`text-sm font-semibold text-slate-800 dark:text-slate-100 ${className}`}>
        {value || "-"}
      </span>
    </div>
  );

  return (
    <div className="p-6">
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-2xl font-bold text-slate-800 dark:text-slate-100">
            <CubeIcon className="h-7 w-7 text-primary-500" />
            Inventory Transaction Details
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Comprehensive overview of stock movement, product specs, and authorization status.
          </p>
        </div>

        <Link to="/inventories">
          <Button
            icon="heroicons:arrow-left"
            className="btn-sm bg-primary-500 text-white hover:bg-primary-600"
          >
            Back to List
          </Button>
        </Link>
      </div>

      {/* Card Wrapper */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
        
        {/* Status Header Strip */}
        <div className="flex items-center justify-between bg-gradient-to-r from-slate-800 to-slate-700 px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="rounded-full bg-primary-500 p-2">
              <DocumentTextIcon className="h-5 w-5 text-white" />
            </div>
            <div>
              <h3 className="text-lg font-bold leading-none">INV-{data.id}</h3>
              <p className="text-[10px] uppercase tracking-widest text-slate-300">Transaction Reference</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {data.approvedBy ? (
              <span className="flex items-center gap-1 rounded-full bg-green-500/20 px-3 py-1 text-xs font-bold text-green-400 border border-green-500/30">
                <CheckCircleIcon className="h-4 w-4" /> APPROVED
              </span>
            ) : (
              <span className="flex items-center gap-1 rounded-full bg-amber-500/20 px-3 py-1 text-xs font-bold text-amber-400 border border-amber-500/30">
                <ClockIcon className="h-4 w-4" /> PENDING APPROVAL
              </span>
            )}
          </div>
        </div>

        {/* Main Body */}
        <div className="grid grid-cols-1 gap-8 p-6 lg:grid-cols-3">
          
          {/* Section 1: Product & Quantity */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b pb-2 text-primary-600">
              <CubeIcon className="h-5 w-5" />
              <h4 className="font-bold uppercase tracking-wider">Stock Info</h4>
            </div>
            <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/50">
                <InfoRow label="Product Name" value={data.product?.productName} className="text-primary-600" />
                <InfoRow label="Quantity" value={Number(data.quantity).toLocaleString()} className="text-lg text-green-600" />
                <InfoRow label="Unit" value={data.unit?.name} />
                <InfoRow label="Transaction Date" value={data.date} />
            </div>
          </div>

          {/* Section 2: Entity & Location */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b pb-2 text-primary-600">
              <ClipboardDocumentListIcon className="h-5 w-5" />
              <h4 className="font-bold uppercase tracking-wider">Ownership & Location</h4>
            </div>
            <div className="space-y-2">
                <InfoRow label="Company" value={data.company?.nameEn} />
                <InfoRow label="Sales Endpoint" value={data.salesEndpoint?.name || "Main Branch"} />
            </div>
          </div>

          {/* Section 3: Authorization */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b pb-2 text-primary-600">
              <UserCircleIcon className="h-5 w-5" />
              <h4 className="font-bold uppercase tracking-wider">System Audit</h4>
            </div>
            <div className="space-y-2">
                <InfoRow label="Created By" value={data.createdBy?.name} />
                <InfoRow label="Approved By" value={data.approvedBy?.name || "Not Yet Approved"} />
                <InfoRow 
                    label="Created At" 
                    value={data.created_at ? new Date(data.created_at).toLocaleString() : "-"} 
                />
            </div>
          </div>
        </div>

        {/* Footer Note */}
        <div className="bg-slate-50 px-6 py-3 text-[11px] text-slate-400 dark:bg-slate-800/30">
          * This is a system-generated detail view for Inventory ID {data.id}. For physical verification, please check the warehouse ledger.
        </div>
      </div>
    </div>
  );
}