import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { toast } from "react-toastify";
import Button from "@/components/ui/Button";
import QcParameterService from "@/services/QcParameterService";

// Redux Sidebar
import { handleSidebarCollapsed } from "@/store/layout";
import { useDispatch } from "react-redux";

import {
  TruckIcon,
  DocumentTextIcon,
  ClipboardDocumentListIcon,
  UserCircleIcon,
  CheckCircleIcon,
  ExclamationCircleIcon,
} from "@heroicons/react/24/solid";

const formatLabel = (value) =>
  String(value || "")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());

export default function QcParaDetails() {
  const dispatch = useDispatch();
  const { id } = useParams();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const svc = new QcParameterService();

  useEffect(() => {
    (async () => {
      try {
        const res = await svc.getOne(id);
        setData(res?.data ? res.data : res);
      } catch (err) {
        console.error("❌ Failed to load QC parameter details:", err);
        toast.error("Failed to load QC parameter details.");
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
      <div className="p-10 text-center text-slate-400 dark:text-slate-300">
        Loading details...
      </div>
    );

  if (!data)
    return (
      <div className="p-10 text-center text-slate-400 dark:text-slate-300">
        No data found.
      </div>
    );

  const InfoRow = ({ label, value }) => (
    <div className="flex justify-between border-b border-slate-100 py-2 dark:border-slate-700">
      <span className="text-sm font-medium text-slate-500 dark:text-slate-300">
        {label}
      </span>
      <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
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
            <TruckIcon className="h-7 w-7 text-primary-500" />
            QC Parameter Details
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Review parameter thresholds, data type, and enforcement flags.
          </p>
        </div>

        <Link to="/qc-para">
          <Button
            icon="heroicons:arrow-left"
            className="btn-sm bg-primary-500 text-white hover:bg-primary-600"
          >
            Back
          </Button>
        </Link>
      </div>

      {/* Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
        
        {/* Header Strip */}
        <div className="flex items-center justify-between bg-gradient-to-r from-primary-600 to-primary-400 px-6 py-3 text-white">
          <h3 className="flex items-center gap-2 text-lg font-semibold">
            <DocumentTextIcon className="h-5 w-5" /> Parameter Configuration
          </h3>

          {Number(data.isActive ?? 1) ? (
            <span className="flex items-center gap-1 rounded-lg bg-green-500/30 px-3 py-1 text-sm font-semibold text-green-100">
              <CheckCircleIcon className="h-4 w-4" /> Active
            </span>
          ) : (
            <span className="flex items-center gap-1 rounded-lg bg-yellow-500/30 px-3 py-1 text-sm font-semibold text-yellow-100">
              <ExclamationCircleIcon className="h-4 w-4" /> Inactive
            </span>
          )}
        </div>

        {/* Body */}
        <div className="grid grid-cols-1 gap-6 p-6 md:grid-cols-2 xl:grid-cols-3">
          
          {/* Basic Info */}
          <div className="space-y-2">
            <InfoRow label="Parameter Code" value={data.parameterCode} />
            <InfoRow label="Parameter Name" value={data.parameterName} />
            <InfoRow label="Parameter Name BN" value={data.parameterNameBn} />
            <InfoRow label="Data Type" value={formatLabel(data.dataType)} />
            <InfoRow label="Status" value={Number(data.isActive ?? 1) ? "Active" : "Inactive"} />
          </div>

          {/* Scope */}
          <div className="space-y-2">
            <InfoRow label="Category" value={data.category?.name} />
            <InfoRow label="Product" value={data.product?.productName} />
            <InfoRow label="Unit" value={data.unit} />
          </div>

          {/* Validation */}
          <div className="space-y-2">
            <InfoRow label="Min Value" value={data.minValue} />
            <InfoRow label="Max Value" value={data.maxValue} />
            <InfoRow label="Tolerance" value={data.tolerance} />
            <InfoRow label="Mandatory" value={Number(data.isMandatory ?? 1) ? "Yes" : "No"} />
            <InfoRow label="Fail On Out Of Range" value={Number(data.failOnOutOfRange ?? 1) ? "Yes" : "No"} />
            <InfoRow label="Display Order" value={data.displayOrder} />
          </div>
        </div>

        {/* Audit Section */}
        <div className="border-t border-slate-100 px-6 py-4 dark:border-slate-700">
          <div className="mb-2 flex items-center gap-2">
            <ClipboardDocumentListIcon className="h-5 w-5 text-primary-500" />
            <h4 className="text-lg font-semibold text-slate-800 dark:text-slate-100">
              Audit Information
            </h4>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            <InfoRow label="Created By" value={data.createdBy?.name || data.created_by || "-"} />
            <InfoRow label="Updated By" value={data.updatedBy?.name || data.updated_by || "-"} />
            <InfoRow label="Created At" value={data.created_at ? new Date(data.created_at).toLocaleString() : "-"} />
            <InfoRow label="Updated At" value={data.updated_at ? new Date(data.updated_at).toLocaleString() : "-"} />
          </div>
        </div>
      </div>
    </div>
  );
}