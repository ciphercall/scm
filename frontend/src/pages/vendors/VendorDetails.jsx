import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "react-toastify";
import Button from "@/components/ui/Button";
import PrefetchNavLink from "@/prefetch/PrefetchNavLink";
import VendorService from "@/services/VendorService";
import { ScmSectionSyncButton } from "@/components/scm";
import VendorActivityPanel from "./VendorActivityPanel";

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
  BanknotesIcon,
  BuildingStorefrontIcon,
  UsersIcon,
  ChartBarIcon,
  TagIcon,
} from "@heroicons/react/24/solid";

export default function VendorDetails() {
  const dispatch = useDispatch();
  const { id } = useParams();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  const svc = new VendorService();

  const loadVendorDetails = async () => {
    try {
      const res = await svc.getOne(id);
      setData(res);
    } catch (err) {
      console.error("❌ Failed to load vendor details:", err);
      toast.error("Failed to load vendor details.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVendorDetails();
  }, [id]);

  const syncVendorRecord = async () => {
    setSyncing(true);
    try {
      await loadVendorDetails();
    } finally {
      setSyncing(false);
    }
  };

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

  const profileState = data.profile_state || {};
  const profileStatusLabel = profileState.hasDetailedProfile
    ? "Fixed-ready profile"
    : data.category === "fixed"
      ? "Details pending"
      : "Local quick profile";

  const InfoRow = ({ label, value }) => (
    <div className="flex justify-between border-b border-slate-100 py-2 dark:border-slate-700">
      <span className="text-sm font-medium text-slate-500 dark:text-slate-300">
        {label}
      </span>
      <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
        {value ?? "-"}
      </span>
    </div>
  );

  const SectionHeader = ({ Icon, title }) => (
    <div className="mb-3 flex items-center gap-2">
      <Icon className="h-5 w-5 text-primary-500" />
      <h4 className="text-lg font-semibold text-slate-800 dark:text-slate-100">
        {title}
      </h4>
    </div>
  );

  const Flag = ({ label, active }) => (
    <span
      className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ${
        active
          ? "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300"
          : "bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500"
      }`}
    >
      {label}
    </span>
  );

  const formatCurrency = (value, currency) => {
    if (value === null || value === undefined || value === "") return null;
    const num = Number(value);
    return `${Number.isNaN(num) ? value : num.toLocaleString()}${currency ? ` ${currency}` : ""}`;
  };

  return (
    <div className="p-6">
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-2xl font-bold text-slate-800 dark:text-slate-100">
            <TruckIcon className="h-7 w-7 text-primary-500" />
            Vendor Details
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Detailed overview of vendor profile, compliance, commercial and
            approval information.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <ScmSectionSyncButton
            onClick={syncVendorRecord}
            syncing={syncing}
            disabled={loading || syncing}
            label="Sync vendor record"
          />
          <PrefetchNavLink to="/vendors">
            <Button
              icon="heroicons:arrow-left"
              className="btn-sm bg-primary-500 text-white hover:bg-primary-600"
            >
              Back
            </Button>
          </PrefetchNavLink>
        </div>
      </div>

      {/* Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
        {/* Header Strip */}
        <div className="flex items-center justify-between bg-gradient-to-r from-primary-600 to-primary-400 px-6 py-3 text-white">
          <h3 className="flex items-center gap-2 text-lg font-semibold">
            <DocumentTextIcon className="h-5 w-5" /> Vendor Information
          </h3>

          {data.approval_status === "approved" ? (
            <span className="flex items-center gap-1 rounded-lg bg-green-500/30 px-3 py-1 text-sm font-semibold text-green-100">
              <CheckCircleIcon className="h-4 w-4" /> {data.approvalStatus}
            </span>
          ) : (
            <span className="flex items-center gap-1 rounded-lg bg-yellow-500/30 px-3 py-1 text-sm font-semibold text-yellow-100">
              <ExclamationCircleIcon className="h-4 w-4" />{" "}
              {data.approvalStatus}
            </span>
          )}
        </div>

        {/* Body */}
        <div className="grid grid-cols-1 gap-6 p-6 md:grid-cols-2 xl:grid-cols-3">
          {/* Basic Info */}
          <div className="space-y-2">
            <InfoRow label="Vendor ID" value={data.id} />
            <InfoRow label="Vendor Code" value={data.vendorCode} />
            <InfoRow label="Legal Name" value={data.legalName} />
            <InfoRow label="Display Name" value={data.displayName} />
            <InfoRow label="Onboarding" value={data.category} />
            <InfoRow label="Business type" value={data.type} />
            <InfoRow
              label="Opening Balance"
              value={formatCurrency(data.openingBalance, data.default_currency)}
            />
            <InfoRow label="Profile state" value={profileStatusLabel} />
            <InfoRow label="Status" value={data.status} />
            <InfoRow label="Sales Ledger ID" value={data.sales_ledger_id} />
            <InfoRow
              label="Sales Synced At"
              value={
                data.sales_synced_at
                  ? new Date(data.sales_synced_at).toLocaleString()
                  : "-"
              }
            />
            {data.profile_state && (
              <div className="flex flex-wrap gap-2 pt-2">
                <Flag label="Local" active={data.profile_state.isLocal} />
                <Flag label="Fixed" active={data.profile_state.isFixed} />
                <Flag
                  label="Manufacturer"
                  active={data.profile_state.isManufacturer}
                />
                <Flag label="Reseller" active={data.profile_state.isReseller} />
                <Flag
                  label="Detailed Profile"
                  active={data.profile_state.hasDetailedProfile}
                />
              </div>
            )}
          </div>

          {/* Contact Info */}
          <div className="space-y-2">
            <InfoRow label="Phone" value={data.contact?.phone} />
            <InfoRow label="Email" value={data.contact?.email} />
            <InfoRow
              label="Contact name"
              value={data.defaultInfo?.contact_name}
            />
            <InfoRow label="Role" value={data.defaultInfo?.role} />
            <InfoRow label="Alt Phone" value={data.defaultInfo?.alt_phone} />
            <InfoRow
              label="Address Line 1"
              value={data.defaultInfo?.address_line1}
            />
            <InfoRow
              label="Address Line 2"
              value={data.defaultInfo?.address_line2}
            />
            <InfoRow label="District" value={data.defaultInfo?.district} />
            <InfoRow
              label="Postal Code"
              value={data.defaultInfo?.postal_code}
            />
            <InfoRow label="Zone" value={data.defaultInfo?.zone} />
            <InfoRow label="Company" value={data.company?.name} />
          </div>

          {/* Commercial Info */}
          <div className="space-y-2">
            <InfoRow
              label="Payment Term (Days)"
              value={data.payment_term_days}
            />
            <InfoRow
              label="Credit Limit"
              value={formatCurrency(data.credit_limit, data.default_currency)}
            />
            <InfoRow label="Risk Level" value={data.risk_level} />
            <InfoRow label="Default Currency" value={data.default_currency} />
          </div>
        </div>

        {/* Additional Contacts */}
        {data.contactInfos && data.contactInfos.length > 0 && (
          <div className="border-t border-slate-100 px-6 py-4 dark:border-slate-700">
            <SectionHeader Icon={UsersIcon} title="Additional Contacts" />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {data.contactInfos.map((c, idx) => (
                <div
                  key={c.id || idx}
                  className="rounded-xl border border-slate-100 p-3 dark:border-slate-700"
                >
                  <InfoRow label="Name" value={c.contact_name} />
                  <InfoRow label="Role" value={c.role} />
                  <InfoRow label="Phone" value={c.phone} />
                  <InfoRow label="Alt Phone" value={c.alt_phone} />
                  <InfoRow label="Email" value={c.email} />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Bank Details Section */}
        <div className="border-t border-slate-100 px-6 py-4 dark:border-slate-700">
          <SectionHeader Icon={BanknotesIcon} title="Bank Details" />
          {data.bankDetails ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              <InfoRow label="Bank Name" value={data.bankDetails.bank_name} />
              <InfoRow label="Branch" value={data.bankDetails.branch_name} />
              <InfoRow
                label="Account Name"
                value={data.bankDetails.account_name}
              />
              <InfoRow label="Account No" value={data.bankDetails.account_no} />
              <InfoRow label="Routing No" value={data.bankDetails.routing_no} />
              <InfoRow label="SWIFT Code" value={data.bankDetails.swift_code} />
              <InfoRow
                label="Default"
                value={data.bankDetails.is_default ? "Yes" : "No"}
              />
            </div>
          ) : (
            <p className="text-sm italic text-slate-400">
              No bank details on file.
            </p>
          )}
        </div>

        {/* Capability Section */}
        <div className="border-t border-slate-100 px-6 py-4 dark:border-slate-700">
          <SectionHeader Icon={TagIcon} title="Capability" />
          {data.capability ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              <InfoRow
                label="Category"
                value={data.capability.category?.name}
              />
              <InfoRow label="Product" value={data.capability.product?.name} />
              <InfoRow
                label="Vendor Group"
                value={data.capability.vendor_group}
              />
              <InfoRow
                label="Capability Level"
                value={data.capability.capability_level}
              />
              <InfoRow
                label="Default Lead Days"
                value={data.capability.default_lead_days}
              />
              <InfoRow label="MOQ" value={data.capability.moq} />
              <InfoRow
                label="All Category IDs"
                value={data.capability.category_ids?.join(", ")}
              />
              <InfoRow
                label="All Product IDs"
                value={data.capability.product_ids?.join(", ")}
              />
            </div>
          ) : (
            <p className="text-sm italic text-slate-400">No capability data.</p>
          )}
        </div>

        {/* Counts Section */}
        <div className="border-t border-slate-100 px-6 py-4 dark:border-slate-700">
          <SectionHeader
            Icon={BuildingStorefrontIcon}
            title="Related Records"
          />
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <InfoRow label="Vendor Info" value={data.counts?.vendorInfo ?? 0} />
            <InfoRow
              label="Capabilities"
              value={data.counts?.capabilities ?? 0}
            />
            <InfoRow label="Contracts" value={data.counts?.contracts ?? 0} />
            <InfoRow
              label="Contract Items"
              value={data.counts?.contractItems ?? 0}
            />
          </div>
        </div>

        {/* Balance & Latest Activity */}
        <VendorActivityPanel vendor={data} />

        {/* KPI Section */}
        <div className="border-t border-slate-100 px-6 py-4 dark:border-slate-700">
          <SectionHeader Icon={ChartBarIcon} title="Latest KPI" />
          {data.latest_kpi ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              <InfoRow
                label="Period"
                value={`${data.latest_kpi.period?.month}/${data.latest_kpi.period?.year}`}
              />
              <InfoRow
                label="PO Count"
                value={data.latest_kpi.volume?.poCount}
              />
              <InfoRow
                label="GRN Count"
                value={data.latest_kpi.volume?.grnCount}
              />
              <InfoRow
                label="Total Spend"
                value={
                  data.latest_kpi.volume?.totalSpend != null
                    ? Number(data.latest_kpi.volume.totalSpend).toLocaleString()
                    : null
                }
              />
              <InfoRow
                label="On-Time Rate"
                value={data.latest_kpi.performance?.onTimeRate}
              />
              <InfoRow
                label="Avg Lead Days"
                value={data.latest_kpi.performance?.avgLeadDays}
              />
              <InfoRow
                label="QC Pass Rate"
                value={data.latest_kpi.performance?.qcPassRate}
              />
              <InfoRow
                label="Defect Rate"
                value={data.latest_kpi.performance?.defectRate}
              />
            </div>
          ) : (
            <p className="text-sm italic text-slate-400">
              No KPI data available yet.
            </p>
          )}
        </div>

        {/* Compliance Section */}
        <div className="border-t border-slate-100 px-6 py-4 dark:border-slate-700">
          <div className="mb-2 flex items-center gap-2">
            <ClipboardDocumentListIcon className="h-5 w-5 text-primary-500" />
            <h4 className="text-lg font-semibold text-slate-800 dark:text-slate-100">
              Compliance Information
            </h4>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            <InfoRow label="TIN No" value={data.tin_no} />
            <InfoRow label="VAT No" value={data.vat_no} />
            <InfoRow label="BIN No" value={data.bin_no} />
            <InfoRow label="Trade License No" value={data.trade_license_no} />
            <InfoRow label="Registered City" value={data.defaultInfo?.city} />
            <InfoRow label="Country" value={data.defaultInfo?.country_code} />
          </div>
        </div>

        {/* Authorization Section */}
        <div className="border-t border-slate-100 px-6 py-4 dark:border-slate-700">
          <div className="mb-3 flex items-center gap-2">
            <UserCircleIcon className="h-5 w-5 text-primary-500" />
            <h4 className="text-lg font-semibold text-slate-800 dark:text-slate-100">
              Authorization Info
            </h4>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            <InfoRow label="Created By" value={data.created_by || "-"} />
            <InfoRow label="Updated By" value={data.updated_by || "-"} />
            <InfoRow
              label="Created At"
              value={
                data.created_at
                  ? new Date(data.created_at).toLocaleString()
                  : "-"
              }
            />
          </div>
        </div>
      </div>
    </div>
  );
}
