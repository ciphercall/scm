import { ScmDataTable } from "@/components/scm";
import { EllipsisVerticalIcon } from "@heroicons/react/16/solid";
import { useMemo, useState } from "react";
import StatusUpdateFrom from "@/components/common/StatusUpdateFrom.jsx";
import statusColors from "@/utils/statusColors.js";
import SimpleMenu from "./SimpleMenu";
import { toast } from "react-toastify";

function firstValue(value) {
  // API may return object (single) or array — normalise to single item
  if (Array.isArray(value)) return value[0] || null;
  if (value && typeof value === "object") return value;
  return value || null;
}

function fmt(value, fallback = "-") {
  if (value === null || value === undefined || value === "") return fallback;
  return String(value)
    .split("_")
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join(" ");
}

function Cell({ children }) {
  return (
    <div className="py-2 text-xs leading-5 text-left w-full">
      {children}
    </div>
  );
}

function Row({ label, value, fallback = "-" }) {
  const display = value === null || value === undefined || value === "" ? fallback : value;
  return (
    <p className="text-left whitespace-normal break-words">
      <span className="font-semibold text-slate-600 dark:text-slate-300">{label}: </span>
      <span className="text-slate-800 dark:text-slate-100">{display}</span>
    </p>
  );
}

function Divider() {
  return <div className="my-1 border-t border-slate-200 dark:border-slate-700" />;
}

const DEFAULT_HIDDEN_COLUMN_IDS = [
  "bank-details",
  "compliance",
  "capability",
  "contract",
  "contract-items",
  "kpi",
  "audit",
];

export default function VendorTable({
  data,
  handleAction,
  actions = [],
  handleReload,
  vendorService,
  statusOptions,
  onSync,
  syncing = false,
  syncDisabled = false,
  syncLabel,
  renderIdentifierButton,
  paginationServer = false,
  paginationTotalRows = 0,
  paginationPerPage,
  paginationDefaultPage,
  onChangePage,
  onChangeRowsPerPage,
}) {
  const [selectedItems, setSelectedItems] = useState([]);
  const [openModel, setOpenModel] = useState(false);
  const [permission, setPermission] = useState("");
  const [clearSelectedRows, setClearSelectedRows] = useState(false);

  const handleOpenModel = () => {
    if (selectedItems.length > 0) {
      setPermission("multi");
      setOpenModel(true);
    } else {
      toast.error("Please select at least one vendor");
    }
  };

  const handleCloseModel = () => {
    setOpenModel(false);
    setPermission("");
    setSelectedItems([]);
    setClearSelectedRows((prev) => !prev);
  };

  const columns = useMemo(
    () => [
      // ── 1. Action ────────────────────────────────────────────────
      {
        id: "action",
        name: "Action",
        width: "60px",
        minWidth: "60px",
        ignoreRowClick: true,
        allowOverflow: true,
        button: true,
        cell: (vendor) => (
          <div onClick={(e) => e.stopPropagation()}>
            <SimpleMenu
              actions={actions}
              handleAction={handleAction}
              id={vendor.id}
              DropClassName="left-0"
            />
          </div>
        ),
      },

      // ── 2. ID ────────────────────────────────────────────────────
      {
        id: "id",
        name: "ID",
        selector: (v) => v.id,
        sortable: true,
        width: "80px",
        minWidth: "80px",
        cell: (vendor) =>
          renderIdentifierButton
            ? renderIdentifierButton(vendor)
            : <span className="text-xs">{vendor.id}</span>,
      },

      // ── 3. Vendor Info ───────────────────────────────────────────
      {
        id: "vendor-info",
        name: "Vendor Info",
        width: "200px",
        minWidth: "200px",
        wrap: true,
        cell: (vendor) => {
          const { bg, text, ring } =
            statusColors[vendor.status?.toLowerCase()] || statusColors.default;
          const { bg: abg, text: atext, ring: aring } =
            statusColors[vendor.approval_status?.toLowerCase()] || statusColors.default;

          return (
            <Cell>
              <Row label="Code"     value={vendor.vendor_code} />
              <Row label="Legal"    value={vendor.legal_name} />
              <Row label="Display"  value={vendor.display_name} />
              <Row label="Category" value={fmt(vendor.vendor_category)} />
              <Row label="Type"     value={fmt(vendor.vendor_type)} />
              <Row label="Risk"     value={fmt(vendor.risk_level)} />
              <Row label="Currency" value={vendor.default_currency} />
              <Row label="Pay Term" value={vendor.payment_term_days != null ? `${vendor.payment_term_days} days` : null} />
              <Row label="Credit"   value={vendor.credit_limit != null ? Number(vendor.credit_limit).toLocaleString() : null} />
              <Row label="Opening Balance" value={vendor.opening_balance != null ? Number(vendor.opening_balance).toLocaleString() : null} />
              <div className="mt-1 flex flex-wrap gap-1">
                <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize ${bg} ${text} ${ring}`}>
                  {vendor.status}
                </span>
                {vendor.approval_status && (
                  <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize ${abg} ${atext} ${aring}`}>
                    {vendor.approval_status}
                  </span>
                )}
              </div>
              {vendor.company?.name && (
                <>
                  <Divider />
                  <Row label="Company" value={vendor.company.name} />
                </>
              )}
            </Cell>
          );
        },
      },

      // ── 4. Contact / Address ─────────────────────────────────────
      {
        id: "contact-address",
        name: "Contact / Address",
        width: "210px",
        minWidth: "210px",
        wrap: true,
        cell: (vendor) => {
          const info = vendor.defaultInfo;
          return (
            <Cell>
              <Row label="Phone"  value={vendor.contact?.phone} />
              <Row label="Email"  value={vendor.contact?.email} />
              {info ? (
                <>
                  <Divider />
                  <Row label="Contact" value={info.contact_name} />
                  <Row label="Role"    value={fmt(info.role)} />
                  {info.alt_phone && <Row label="Alt Ph" value={info.alt_phone} />}
                  <Divider />
                  {info.address_line1 && <p className="text-slate-600 dark:text-slate-400">{info.address_line1}</p>}
                  {info.address_line2 && <p className="text-slate-600 dark:text-slate-400">{info.address_line2}</p>}
                  <Row label="City"     value={info.city} />
                  <Row label="District" value={info.district} />
                  <Row label="Postal"   value={info.postal_code} />
                  <Row label="Country"  value={info.country_code} />
                  {info.zone && <Row label="Zone" value={info.zone} />}
                </>
              ) : (
                <p className="italic text-slate-400">No contact details</p>
              )}
            </Cell>
          );
        },
      },

      // ── 5. Bank Details ──────────────────────────────────────────
      {
        id: "bank-details",
        name: "Bank Details",
        width: "190px",
        minWidth: "190px",
        wrap: true,
        cell: (vendor) =>
          vendor.bankDetails ? (
            <Cell>
              <Row label="Bank"    value={vendor.bankDetails.bank_name} />
              <Row label="Branch"  value={vendor.bankDetails.branch_name} />
              <Row label="Acc Name" value={vendor.bankDetails.account_name} />
              <Row label="Acc No"  value={vendor.bankDetails.account_no} />
              <Row label="Routing" value={vendor.bankDetails.routing_no} />
              <Row label="SWIFT"   value={vendor.bankDetails.swift_code} />
              {vendor.bankDetails.is_default && (
                <span className="mt-1 inline-block rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-semibold text-blue-700 dark:bg-blue-900 dark:text-blue-300">
                  Default
                </span>
              )}
            </Cell>
          ) : (
            <Cell><p className="italic text-slate-400">No bank info</p></Cell>
          ),
      },

      // ── 6. Compliance ────────────────────────────────────────────
      {
        id: "compliance",
        name: "Compliance",
        width: "180px",
        minWidth: "180px",
        wrap: true,
        cell: (vendor) => {
          const c = vendor.compliance || {};
          return (
            <Cell>
              <Row label="TIN"   value={c.tin || vendor.tin_no} />
              <Row label="BIN"   value={c.bin || vendor.bin_no} />
              <Row label="VAT"   value={c.vat || vendor.vat_no} />
              <Row label="Trade" value={c.tradeLicense || vendor.trade_license_no} />
              <Divider />
              <Row
                label="Profile"
                value={
                  vendor.profile_state?.hasDetailedProfile
                    ? "✓ Full profile"
                    : vendor.vendor_category === "fixed"
                    ? "⚠ Missing details"
                    : "Local entry"
                }
              />
            </Cell>
          );
        },
      },

      // ── 7. Category / Capability ─────────────────────────────────
      {
        id: "capability",
        name: "Capability",
        width: "180px",
        minWidth: "180px",
        wrap: true,
        cell: (vendor) =>
          vendor.capability ? (
            <Cell>
              <Row label="Group"     value={fmt(vendor.capability.vendor_group)} />
              <Row label="Level"     value={fmt(vendor.capability.capability_level)} />
              <Row label="Lead Days" value={vendor.capability.default_lead_days} />
              <Row label="MOQ"       value={vendor.capability.moq} />
              {vendor.capability.category_id && (
                <Row label="Cat" value={vendor.capability.category?.name} />
              )}
              {vendor.capability.product_id && (
                <Row label="Prod" value={vendor.capability.product?.name} />
              )}
              <Divider />
              <Row label="Capabilities" value={vendor.counts?.capabilities} />
            </Cell>
          ) : (
            <Cell>
              <p className="text-slate-400">No capability</p>
              <Row label="Count" value={vendor.counts?.capabilities ?? "-"} />
            </Cell>
          ),
      },

      // ── 8. Contracts ─────────────────────────────────────────────
      {
        id: "contract",
        name: "Contract",
        width: "190px",
        minWidth: "190px",
        wrap: true,
        cell: (vendor) => {
          const contract = firstValue(vendor.contracts);
          return (
            <Cell>
              {contract ? (
                <>
                  <Row label="No"     value={contract.contract_no} />
                  <Row label="Start"  value={contract.start_date ? contract.start_date.split("T")[0] : null} />
                  <Row label="End"    value={contract.end_date ? contract.end_date.split("T")[0] : null} />
                  <Row label="Status" value={fmt(contract.status)} />
                  <Row label="Terms"  value={
                    contract.terms
                      ? typeof contract.terms === "object"
                        ? JSON.stringify(contract.terms)
                        : contract.terms
                      : null
                  } />
                </>
              ) : (
                <p className="text-slate-400">No contract</p>
              )}
              <Divider />
              <Row label="Total" value={vendor.counts?.contracts} />
            </Cell>
          );
        },
      },

      // ── 9. Contract Items ────────────────────────────────────────
      {
        id: "contract-items",
        name: "Contract Items",
        width: "190px",
        minWidth: "190px",
        wrap: true,
        cell: (vendor) => {
          // API returns object (single) or array — normalise
          const raw = vendor.contractItems;
          const items = Array.isArray(raw) ? raw : raw ? [raw] : [];
          const item = items[0] || null;

          return (
            <Cell>
              {item ? (
                <>
                  <Row label="Product" value={item.product_name || item.product_id} />
                  <Row label="Price"   value={item.contract_price != null ? Number(item.contract_price).toLocaleString() : null} />
                  <Row label="Rebate"  value={
                    item.rebate != null
                      ? typeof item.rebate === "object"
                        ? JSON.stringify(item.rebate)
                        : item.rebate
                      : null
                  } />
                  {items.length > 1 && (
                    <p className="mt-1 text-slate-400">+{items.length - 1} more</p>
                  )}
                </>
              ) : (
                <p className="text-slate-400">No items</p>
              )}
              <Divider />
              <Row label="Total" value={vendor.counts?.contractItems} />
            </Cell>
          );
        },
      },

      // ── 10. KPI ──────────────────────────────────────────────────
      {
        id: "kpi",
        name: "KPI",
        width: "190px",
        minWidth: "190px",
        wrap: true,
        cell: (vendor) => {
          const kpi = vendor.latestKpi || vendor.latest_kpi;
          return (
            <Cell>
              {kpi ? (
                <>
                  <Row label="Period"  value={`${kpi.period?.month}/${kpi.period?.year}`} />
                  <Divider />
                  <p className="font-semibold text-slate-500">Volume</p>
                  <Row label="PO"    value={kpi.volume?.poCount} />
                  <Row label="GRN"   value={kpi.volume?.grnCount} />
                  <Row label="Spend" value={kpi.volume?.totalSpend != null ? Number(kpi.volume.totalSpend).toLocaleString() : null} />
                  <Divider />
                  <p className="font-semibold text-slate-500">Performance</p>
                  <Row label="On-Time"  value={kpi.performance?.onTimeRate} />
                  <Row label="Lead Days" value={kpi.performance?.avgLeadDays} />
                  <Row label="QC Pass"  value={kpi.performance?.qcPassRate} />
                  <Row label="Defect"   value={kpi.performance?.defectRate} />
                </>
              ) : (
                <p className="text-slate-400">No KPI data</p>
              )}
            </Cell>
          );
        },
      },

      // ── 11. Audit ────────────────────────────────────────────────
      {
        id: "audit",
        name: "Audit",
        width: "180px",
        minWidth: "180px",
        wrap: true,
        cell: (vendor) => {
          const audit = vendor.audit || {};
          return (
            <Cell>
              <Row label="Created By" value={audit.created_by || vendor.created_by} />
              <Row label="Updated By" value={audit.updated_by || vendor.updated_by} />
              <Divider />
              <Row label="Created"    value={audit.created_at || vendor.created_at} />
              <Row label="Updated"    value={audit.updated_at || vendor.updated_at} />
              <Divider />
              <Row label="Info Count" value={vendor.counts?.vendorInfo} />
            </Cell>
          );
        },
      },
    ],
    [actions, handleAction, renderIdentifierButton],
  );

  const tableCustomStyles = {
    headCells: {
      style: {
        textAlign: "left",
        justifyContent: "flex-start",
        fontWeight: "600",
        fontSize: "11px",
        paddingLeft: "8px",
        paddingRight: "8px",
        whiteSpace: "normal",
        wordBreak: "break-word",
      },
    },
    cells: {
      style: {
        textAlign: "left",
        justifyContent: "flex-start",
        alignItems: "flex-start",
        paddingLeft: "8px",
        paddingRight: "8px",
        paddingTop: "6px",
        paddingBottom: "6px",
      },
    },
  };

  return (
    <>
      <ScmDataTable
        tableKey="vendor-index-v3"
        defaultHiddenColumnIds={DEFAULT_HIDDEN_COLUMN_IDS}
        responsive={false}
        columns={columns}
        data={data}
        customStyles={tableCustomStyles}
        onSync={onSync}
        syncing={syncing}
        syncDisabled={syncDisabled}
        syncLabel={syncLabel}
        paginationServer={paginationServer}
        paginationTotalRows={paginationTotalRows}
        paginationPerPage={paginationPerPage}
        paginationDefaultPage={paginationDefaultPage}
        onChangePage={onChangePage}
        onChangeRowsPerPage={onChangeRowsPerPage}
        selectableRows
        selectableRowsHighlight
        clearSelectedRows={clearSelectedRows}
        onSelectedRowsChange={({ selectedRows }) => {
          setSelectedItems(
            selectedRows.map((v) => ({ id: v.id, status: v.status || "active" })),
          );
        }}
        headerActions={
          <button
            type="button"
            onClick={handleOpenModel}
            className="inline-flex items-center justify-center rounded-lg border border-slate-300 px-2 py-1 text-amber-600 transition hover:bg-amber-50 dark:border-slate-600 dark:text-amber-400 dark:hover:bg-slate-800"
          >
            <EllipsisVerticalIcon className="h-5 w-5" />
          </button>
        }
      />
      <StatusUpdateFrom
        openModel={openModel}
        handleCloseModel={handleCloseModel}
        permission={permission}
        setPermission={setPermission}
        service={vendorService}
        statusOptions={statusOptions}
        handleReload={handleReload}
        multiSelect={selectedItems}
        setMultiSelect={setSelectedItems}
      />
    </>
  );
}