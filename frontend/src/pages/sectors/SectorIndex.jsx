// General imports
import React, { useState, useMemo, useEffect } from "react";
import Card from "@/components/ui/Card";
import Icon from "@/components/ui/Icon";
import Modal from "@/components/ui/Modal";
import Textarea from "@/components/ui/Textarea";
import Textinput from "@/components/ui/Textinput";
import Checkbox from "@/components/ui/Checkbox";
import Button from "@/components/ui/Button";
import Loading from "@/components/Loading";
import Alert from "@/components/ui/Alert";
import Select from "@/components/ui/Select";
import { toast } from "react-toastify";
import EffectModal from "@/components/ui/EffectModal";

// New data table
import {
  ScmAttributionCell,
  ScmDataTable as DataTable,
  ScmSectorBadge,
  ScmSectionSyncButton,
} from "../../components/scm";

// Services
import SectorService, {
  hasSectorCode,
  sectorCodeDisplay,
  sectorCodeOf,
  sectorLabel,
} from "@/services/SectorService";

// specific components
import UpdateSectorModal from "@/components/encaps/sectors/UpdateSectorModal";
import DeleteSectorDialog from "@/components/encaps/sectors/DeleteSectorDialog";
import SectorDetails from "@/components/encaps/sectors/SectorDetails";
import UpdateSectorStatus from "@/components/encaps/sectors/UpdateSectorStatus";
import Renderer from "@/components/ui/authorization/Renderer";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";
import { useSelector } from "react-redux";
// For custom dark theme
import initTheme from "@/components/ui/data-table-component/CustomTheme";
//  for CSV
import ExportCSV from "@/components/ui/data-table-component/ExportCSV";
// for custom styles
import { getCustomStyles } from "@/components/ui/data-table-component/CustomStyles";import CompanyService from "@/services/CompanyService";
import ManagementWorkspace from "@/components/admin/ManagementWorkspace";
import ScmFilterBar from "@/components/scm/ScmFilterBar";
import { InputField, SearchableSelect } from "@/components/ui/FromField";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import {
  resolveAccessibleSectorIdSet,
  sectorIdIsAllowed,
  allSectorsPlaceholderLabel,
} from "@/utils/scmSectorAccess";
import useScmRowLevelAccess from "@/hooks/useScmRowLevelAccess";
import { getErrorMessage } from "@/lib/errorEnvelope";

const SectorIndex = () => {
  const prefetchNavigate = usePrefetchNavigate();
  const user = useSelector((state) => state.auth.user);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canPrint = authorizationService.canRender(
    [permissions.sector.print],
    user?.permissions || [],
  );
  const printView = useDocumentPrintView("sector_summary_report", { canPrint });

  // Sector list
  const [sectors, setSectors] = useState([]);

  const [getLoading, setGetLoading] = useState(false);
  const [lookupSyncing, setLookupSyncing] = useState(false);
  const [tableSyncing, setTableSyncing] = useState(false);
  const [selectorList, setSelectorList] = useState([]);
  const [selectorLoading, setSelectorLoading] = useState(false);

  const { darkMode } = useSelector((state) => state.layout);

  //  Call init theme like this
  initTheme();

  // Supplementary form states
  const [companies, setCompanies] = useState([]);
  const yesNoOptions = useMemo(
    () => [
      { label: "Yes", value: 1 },
      { label: "No", value: 0 },
    ],
    [],
  );
  const statusOptions = useMemo(
    () => [
      { label: "Approved", value: "approved" },
      { label: "Pending", value: "pending" },
      { label: "Rejected", value: "rejected" },
    ],
    [],
  );
  const [draftFilters, setDraftFilters] = useState({
    search: "",
    companyId: "",
    isFarm: "",
    isSalesPoint: "",
    status: "",
    isMainInventory: "",
  });
  const [appliedFilters, setAppliedFilters] = useState({
    search: "",
    companyId: "",
    isFarm: "",
    isSalesPoint: "",
    status: "",
    isMainInventory: "",
  });

  // Stage A: which sectors this user may see — same source ProductRequestIndex.jsx
  // uses (UserManagesSectors intersected with UserDataAccess row-level ACL via
  // `records`), not just the bare user object.
  const {
    records,
    status: rowAccessStatus,
    isAdminBypass,
  } = useScmRowLevelAccess();

  const accessibleSectorIds = useMemo(
    () => resolveAccessibleSectorIdSet(user, records),
    [user, records],
  );
  const sectorAccessBypass =
    accessibleSectorIds == null || isAdminBypass;

  useEffect(() => {
    // Temporary trace — remove once you've confirmed which case you're in.
    console.log("[SectorIndex] Stage A debug", {
      bypass: sectorAccessBypass,
      rowAccessStatus,
      isAdminBypass,
      allowedIdsSize: accessibleSectorIds ? accessibleSectorIds.size : null,
      allowedIds: accessibleSectorIds ? [...accessibleSectorIds] : null,
    });
  }, [sectorAccessBypass, rowAccessStatus, isAdminBypass, accessibleSectorIds]);

  // Free-text search haystack. The server already filters on name / incharge /
  // type; this local pass additionally matches the read-only `sectorCode` (which
  // the legacy endpoint does not search).
  const searchTerm = String(appliedFilters?.search || "").trim().toLowerCase();

  const data = useMemo(
    () =>
      sectors
        ?.filter((sec) =>
          sectorAccessBypass
            ? true
            : sectorIdIsAllowed(sec?.id, accessibleSectorIds),
        )
        ?.filter((sec) => {
          if (!searchTerm) {
            return true;
          }

          const code = sectorCodeOf(sec);
          const haystack = [
            sec?.name,
            sec?.salesPointName,
            sec?.sectorType,
            sec?.storeType,
            sec?.inchargeName,
            sec?.inchargePhone,
            sec?.inchargeAddress,
            sec?.description,
            sec?.company?.nameEn,
            sec?.company?.name,
            sec?.status,
            code === "" ? "" : String(code),
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();

          return haystack.includes(searchTerm);
        })
        ?.map((sec) => ({
          ...sec,
          companyId: sec?.company?.id ?? sec?.companyId ?? null,
          company: sec?.company?.nameEn,
          action: sec?.id,
          // Promoted for CSV / print / inline cells. `—` when the sync layer has
          // not assigned a code yet — never the local row id.
          sectorCode: sectorCodeOf(sec),
          sectorCodeDisplay: sectorCodeDisplay(sec),
          status: {
            id: sec?.id,
            status: sec?.status,
          },
        })),
    [sectors, sectorAccessBypass, accessibleSectorIds, searchTerm],
  );

  // Form state
  const [companyId, setCompanyId] = useState("");
  const [name, setName] = useState("");
  const [isFarm, setIsFarm] = useState(false);
  const [isSalesPoint, setIsSalesPoint] = useState(false);
  const [salesPointName, setSalesPointName] = useState("");
  const [feedDepotCost, setFeedDepotCost] = useState("");
  const [chicksDepotCost, setChicksDepotCost] = useState("");
  const [sectorType, setSectorType] = useState("");
  const [inchargeName, setInchargeName] = useState("");
  const [inchargePhone, setInchargePhone] = useState("");
  const [inchargeAddress, setInchargeAddress] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState("");
  const [isMainInventoryCreate, setIsMainInventoryCreate] = useState(false);
  const [storeType, setStoreType] = useState("");
  // Modal states
  const [showCreateModal, setShowCreateModal] = useState(false);

  // UX state, for alerts and others
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [valMsgs, setValMsgs] = useState({});

  async function handleCreate(e) {
    e.preventDefault();

    setLoading(true);
    try {
      setSuccess("");
      setError("");
      setValMsgs({});

      if (isMainInventoryCreate && !companyId) {
        setError(
          "Select a company when marking this sector as main inventory.",
        );
        setValMsgs({
          companyId: ["Company is required for a main inventory sector."],
        });
        setLoading(false);
        return;
      }

      const payload = new FormData();
      payload.append("companyId", companyId);
      payload.append("name", name);
      payload.append("isFarm", isFarm ? 1 : 0);
      payload.append("isSalesPoint", isSalesPoint ? 1 : 0);
      payload.append("salesPointName", salesPointName);
      payload.append("feedDepotCost", feedDepotCost);
      payload.append("chicksDepotCost", chicksDepotCost);
      payload.append("sectorType", sectorType);
      payload.append("storeType", storeType);
      payload.append("inchargeName", inchargeName);
      payload.append("inchargePhone", inchargePhone);
      payload.append("inchargeAddress", inchargeAddress);
      payload.append("description", description);
      payload.append("status", status);
      payload.append("isMainInventory", isMainInventoryCreate ? 1 : 0);

      const data = await new SectorService().create(payload);

      const msg = "Sector added!";
      setSuccess(msg);
      await getAll(appliedFilters);
      await loadSelector();
      setShowCreateModal(false);
      toast.success(msg);

      setCompanyId("");
      setName("");
      setIsFarm("");
      setSalesPointName("");
      setFeedDepotCost("");
      setChicksDepotCost("");
      setSectorType("");
      setStoreType("");
      setInchargeName("");
      setInchargePhone("");
      setInchargeAddress("");
      setDescription("");
      setStatus("");
      setIsMainInventoryCreate(false);
    } catch (err) {
      console.log(err);
      setError(getErrorMessage(err, "Could not save your changes. Check the highlighted fields and try again."));
      setValMsgs(err?.response?.data?.errors);
    }
    setLoading(false);
  }

  async function getAll(filters = appliedFilters) {
    setGetLoading(true);
    try {
      const data = await new SectorService().getAll(filters);
      setSectors(data);
    } catch (err) {
      console.log(err);
    }
    setGetLoading(false);
  }

  async function loadSelector() {
    setSelectorLoading(true);
    try {
      const data = await new SectorService().getSelector();
      setSelectorList(Array.isArray(data) ? data : []);
    } catch (err) {
      console.log(err);
      setSelectorList([]);
    }
    setSelectorLoading(false);
  }

  async function refreshTableAndSelector(filters = appliedFilters) {
    await getAll(filters);
    await loadSelector();
  }

  // Helper data
  async function getSupplements() {
    try {
      const comData = await new CompanyService().getAll();

      const coms = comData?.map((com) => ({
        label: com?.nameEn,
        value: com?.id,
      }));

      setCompanies(coms);
    } catch (err) {
      console.log(err);
    }
  }
  // Runs once, to get data
  useEffect(() => {
    getAll(appliedFilters);
    getSupplements();
    loadSelector();
  }, []);

  const companiesMissingMain = useMemo(() => {
    if (selectorLoading) return [];

    const byId = new Map();
    (companies || []).forEach((c) => {
      if (c?.value !== undefined && c?.value !== null && c?.value !== "") {
        const id = Number(c.value);
        if (Number.isFinite(id)) {
          byId.set(id, { value: id, label: c.label });
        }
      }
    });
    (selectorList || []).forEach((s) => {
      const id = Number(s?.companyId);
      if (!Number.isFinite(id) || id <= 0) return;
      if (!byId.has(id)) byId.set(id, { value: id, label: `Company #${id}` });
    });

    if (byId.size === 0) return [];

    const out = [];
    byId.forEach((c) => {
      const hasMain = (selectorList || []).some(
        (s) =>
          Number(s.companyId) === c.value &&
          s.status === "approved" &&
          (Boolean(s.isMainInventory) || Number(s.isMainInventory) === 1),
      );
      if (!hasMain) out.push(c);
    });
    return out.sort((a, b) =>
      String(a.label).localeCompare(String(b.label), undefined, {
        sensitivity: "base",
      }),
    );
  }, [companies, selectorList, selectorLoading]);

  const mainInventoryByCompany = useMemo(() => {
    const map = new Map();
    (selectorList || []).forEach((s) => {
      const id = Number(s?.companyId);
      if (!Number.isFinite(id) || id <= 0) return;
      if (s.status !== "approved") return;
      if (!(Boolean(s.isMainInventory) || Number(s.isMainInventory) === 1))
        return;
      if (!map.has(id)) map.set(id, []);
      const label = sectorLabel(s, s.name || s.salesPointName || `Sector #${s.id}`);
      if (!map.get(id).includes(label)) map.get(id).push(label);
    });
    map.forEach((arr) =>
      arr.sort((a, b) => String(a).localeCompare(String(b))),
    );
    return map;
  }, [selectorList]);

  const COLUMNS = useMemo(
    () =>
      [

        {
          name: "Status",
          selector: (row) => row?.status,
          cell: (row) => {
            const [details, setDetails] = useState(null);

            async function getOne(id) {
              try {
                const data = await new SectorService().getOne(id);
                setDetails(data);
              } catch (err) {
                console.log(err);
              }
            }

            return (
              <Renderer
                permissions={[permissions.sector.approved]}
                status={row?.status?.status}
              >
                <UpdateSectorStatus
                  onOpen={() => getOne(row?.status?.id)}
                  label={row?.status?.status}
                  details={details}
                  onSuccess={refreshTableAndSelector}
                />
              </Renderer>
            );
          },
        },
        {
          name: "ID",
          selector: (row) => row?.id,
          cell: (row) => printView.renderIdentifierButton(row),
          sortable: true,
          width: "8rem",
        },
        {
          // Canonical cross-project identifier (assigned by HRM / the sync
          // layer, read-only here). Distinct from the local row id above.
          name: "Sector Code",
          selector: (row) => sectorCodeOf(row),
          sortable: true,
          width: "8rem",
          cell: (row) =>
            hasSectorCode(row) ? (
              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-100">
                {String(sectorCodeOf(row))}
              </span>
            ) : (
              <span className="text-xs text-slate-400 dark:text-slate-500">—</span>
            ),
        },
        {
          name: "Company",
          selector: (row) => row?.company,
          sortable: true,
          wrap: true,
          width: "11rem",
          cell: (row) => {
            const idRaw = row?.companyId;
            const id = idRaw == null || idRaw === "" ? NaN : Number(idRaw);
            const mains =
              Number.isFinite(id) && id > 0
                ? mainInventoryByCompany.get(id) || []
                : [];
            return (
              <div className="flex w-full flex-col leading-tight">
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  {row?.company || "-"}
                </span>
                {mains.length ? (
                  <span
                    className="mt-0.5 text-[10px] text-emerald-700 dark:text-emerald-400"
                    title={`Main inventory sector${mains.length > 1 ? "s" : ""}: ${mains.join(", ")}`}
                  >
                    {mains.length > 1 ? "Main sectors: " : "Main: "}
                    {mains.join(", ")}
                  </span>
                ) : (
                  <span className="mt-0.5 text-[10px] italic text-rose-600 dark:text-rose-400">
                    Main: not configured
                  </span>
                )}
              </div>
            );
          },
        },
        {
          name: "Sector",
          selector: (row) => row?.name,
          sortable: true,
          wrap: true,
          width: "8.5rem",
          cell: (row) => <ScmSectorBadge name={row} />,
        },
        {
  name: "Is Farm",
  selector: (row) => row?.isFarm,
  sortable: true,
  cell: (row) => (
    <span>{Boolean(row?.isFarm) ? "Farm" : "Not Farm"}</span>
  ),
},
        {
  name: "Sales Point",
  selector: (row) => row?.isSalesPoint,
  sortable: true,
  width: "8.5rem",
  cell: (row) => (
    <span>
      {Boolean(row?.isSalesPoint)
        ? "Sales Point"
        : "Not Sales Point"}
    </span>
  ),
},
        {
          name: "Main Inventory",
          selector: (row) => row?.isMainInventory,
          sortable: true,
          width: "8.5rem",
          cell: (row) =>
            Number(row?.isMainInventory) ? (
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                Main
              </span>
            ) : (
              <span className="text-xs text-slate-400">-</span>
            ),
        },
        {
          name: "Type",
          selector: (row) => row?.sectorType,
          cell: (row) => <span>{row?.sectorType || "-"}</span>,
          sortable: true,
          wrap: true,
          width: "8rem",
        },

        {
          name: "Store Type",
          selector: (row) => row?.storeType,
          cell: (row) => <span>{row?.storeType || "-"}</span>,
          sortable: true,
          wrap: true,
          width: "9rem",
        },

        {
          name: "Sales Point Name",
          selector: (row) => row?.salesPointName,
          sortable: true,
          wrap: true,
          width: "10rem",
        },
        {
          name: "F & C DepotCost",
          cell: (row) => (
            <div>
              <span className="text-green-700 dark:text-green-400">
                Feed: {row?.feedDepotCost || "N/A"}
              </span>
              <br />
              <span className="text-blue-700 dark:text-blue-400">
                Chicks: {row?.chicksDepotCost || "N/A"}
              </span>
            </div>
          ),
          sortable: true,
          wrap: true,
          width: "9rem",
        },
        {
          name: "Incharge Info",
          cell: (row) => (
            <div>
              <span className="text-green-700 dark:text-green-400">
                Name: {row?.inchargeName || "N/A"}
              </span>
              <br />
              <span className="text-blue-700 dark:text-blue-400">
                Phone: {row?.inchargePhone || "N/A"}
              </span>
              <br />
              <span className="text-purple-700 dark:text-purple-400">
                Add: {row?.inchargeAddress || "N/A"}
              </span>
            </div>
          ),
          sortable: true,
          wrap: true,
          width: "9rem",
        },
        {
          name: "Description",
          selector: (row) => row?.description,
          sortable: true,
          wrap: true,
          width: "8.5rem",
        },
        
        {
          id: "attribution",
          name: "Attribution",
          sortable: false,
          grow: 0,
          minWidth: "160px",
          style: { overflow: "hidden" },
          cell: (row) => <ScmAttributionCell record={row} />,
        },
        {
          name: "Action",
          selector: (row) => row?.action,
         
           minWidth: "280px",
           
          cell: (row) => {
            const [details, setDetails] = useState(null);

            const { id } = row;

            async function getOne(id) {
              try {
                const data = await new SectorService().getOne(id);
                setDetails(data);
              } catch (err) {
                console.log(err);
              }
            }
            return (
              <div className="flex space-x-3 rtl:space-x-reverse">
                <Renderer permissions={[permissions.sectorStock.read]}>
                  {printView.showPrintView ? (
          <PrintOrientationToggle
            value={printView.printOrientation}
            onChange={printView.setPrintOrientation}
          />
        ) : null}
        <Button
                    text="Manage Stock"
                    className="btn-outline-primary btn-sm"
                    onClick={() =>
                      prefetchNavigate(`/sector-stock?sectorId=${id}`, {
                        source: "sector-index",
                      })
                    }
                  />
                </Renderer>
                <Renderer permissions={[permissions.sector.read]}>
                  <EffectModal
                    title="Sector Details"
                    label="Details"
                    className="max-w-4xl"
                    labelClass="btn-success"
                    onOpen={() => getOne(id)}
                  >
                    <SectorDetails details={details} />
                  </EffectModal>
                </Renderer>
                <Renderer permissions={[permissions.sector.update]}>
                  <UpdateSectorModal
                    onOpen={() => getOne(id)}
                    details={details}
                    onSuccess={refreshTableAndSelector}
                  />
                </Renderer>
                <Renderer permissions={[permissions.sector.delete]}>
                  <DeleteSectorDialog
                    id={id}
                    onSuccess={refreshTableAndSelector}
                    name={row?.name || row?.salesPointName || ""}
                    code={sectorCodeOf(row)}
                  />
                </Renderer>
              </div>
            );
          },
        },
      ]?.map((item) => ({ ...item, center: true })),
    [printView, refreshTableAndSelector, mainInventoryByCompany],
  );

  const columns = useMemo(() => COLUMNS, [COLUMNS]);

  const syncSectorLookups = async () => {
    setLookupSyncing(true);
    try {
      await getSupplements();
    } finally {
      setLookupSyncing(false);
    }
  };

  const syncSectorsTable = async () => {
    setTableSyncing(true);
    try {
      await getAll(appliedFilters);
      await loadSelector();
    } finally {
      setTableSyncing(false);
    }
  };

  const totalSalesPoints = data.length;
  const linkedCompanies = new Set(
    data.map((sector) => sector.company).filter(Boolean),
  ).size;
  const farmSites = data.filter((sector) => !!parseInt(sector.isFarm)).length;

  return (
    <div className="min-w-0 w-full">
    <ManagementWorkspace
      tone="emerald"
      eyebrow="Settings"
      title="Sales Points"
      description="Manage company-linked sales points, farm flags, and depot metadata from one refreshed workspace instead of the older flat admin grid."
      metrics={[
        { label: "Total Records", value: totalSalesPoints },
        { label: "Companies Linked", value: linkedCompanies },
        { label: "Farm Sites", value: farmSites },
      ]}
      actionSlot={
        <>
          <ScmSectionSyncButton
            onClick={syncSectorLookups}
            syncing={lookupSyncing}
            disabled={lookupSyncing}
            label="Sync sales-point lookups"
          />
          <Renderer permissions={[permissions.sector.print]}>
            <Button
              text={printView.showPrintView ? "Back to Table" : "Print Report"}
              icon={
                printView.showPrintView
                  ? "heroicons:table-cells"
                  : "heroicons:printer"
              }
              className="btn-sm bg-success-600"
              textColor="text-black"
              onClick={printView.toggleSummaryView}
            />
          </Renderer>
          <Renderer permissions={[permissions.sector.create]}>
            <Modal
              title="Add Sector"
              label="Add"
              className="max-w-xl"
              themeClass="bg-primary-500"
              activeModal={showCreateModal}
              setActiveModal={() => setShowCreateModal(true)}
              onClose={() => setShowCreateModal(false)}
            >
              <form
                className="text-base text-slate-600 dark:text-slate-300"
                onSubmit={handleCreate}
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <Select
                      label="Company"
                      placeholder="Select company"
                      options={companies}
                      value={companyId}
                      onChange={(e) => setCompanyId(e.target.value)}
                    />
                  </div>
                  <div>
                    <Textinput
                      label="Name"
                      placeholder="Enter Name here"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    {/* Read-only: the sector code is assigned by HRM / the sync
                        layer and must never be posted from this form. */}
                    <Textinput
                      label="Sector Code"
                      type="text"
                      value="Auto-assigned"
                      readOnly
                      disabled
                      className="cursor-not-allowed bg-slate-100 dark:bg-slate-800"
                    />
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Assigned automatically by HRM sync after the sector is
                      created.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <Checkbox
                      label="Is Farm"
                      type="checkbox"
                      value={isFarm}
                      onChange={() => setIsFarm(!isFarm)}
                      activeClass="outline-1 outline-primary-500 bg-primary-500"
                    />
                  </div>
                  <div>
                    <Checkbox
                      label="Is Sales Point"
                      type="checkbox"
                      value={isSalesPoint}
                      onChange={() => setIsSalesPoint(!isSalesPoint)}
                      activeClass="outline-1 outline-primary-500 bg-primary-500"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Checkbox
                      label="Is Main Inventory"
                      type="checkbox"
                      value={isMainInventoryCreate}
                      onChange={() =>
                        setIsMainInventoryCreate(!isMainInventoryCreate)
                      }
                      activeClass="outline-1 outline-primary-500 bg-primary-500"
                    />
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      A company can have several main inventory sectors. Each
                      flagged sector is linked in the main-inventory list after
                      approval.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-2">
                  <div>
                    <Select
                      label="SalesPoint Type"
                      placeholder="sales point type"
                      options={[
                        {
                          label: "Chicks",
                          value: "Chicks",
                        },
                        { label: "Feed", value: "Feed" },
                        { label: "Egg", value: "Egg" },
                        {
                          label: "Live Bird",
                          value: "Live Bird",
                        },
                        {
                          label: "Cull Bird",
                          value: "Cull Bird",
                        },
                        {
                          label: "Fertilizer",
                          value: "Fertilizer",
                        },
                        {
                          label: "Feed And Chicks",
                          value: "Feed And Chicks",
                        },
                        {
                          label: "Vehicle",
                          value: "Vehicle",
                        },
                      ]}
                      value={sectorType}
                      onChange={(e) => setSectorType(e.target.value)}
                    />
                  </div>
                  <div>
                    <Select
                      label="Store Type"
                      placeholder="Select Store Type"
                      options={[
                        { label: "Main Store", value: "Main Store" },
                        { label: "Sub Store", value: "Sub Store" },
                      ]}
                      value={storeType}
                      onChange={(e) => setStoreType(e.target.value)}
                    />
                  </div>
                  <div>
                    <Textinput
                      label="Sales PointName"
                      placeholder="Enter Name here"
                      type="text"
                      value={salesPointName}
                      onChange={(e) => setSalesPointName(e.target.value)}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <Textinput
                      label="Feed DepotCost"
                      placeholder="Enter Feed DepotCost"
                      type="text"
                      value={feedDepotCost}
                      onChange={(e) => setFeedDepotCost(e.target.value)}
                    />
                  </div>
                  <div>
                    <Textinput
                      label="Chicks DepotCost"
                      placeholder="Enter Chicks DepotCost"
                      type="text"
                      value={chicksDepotCost}
                      onChange={(e) => setChicksDepotCost(e.target.value)}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-2">
                  <div>
                    <Textinput
                      label="Incharge Name"
                      placeholder="Enter Incharge Name"
                      type="text"
                      value={inchargeName}
                      onChange={(e) => setInchargeName(e.target.value)}
                    />
                  </div>
                  <div>
                    <Textinput
                      label="Incharge Phone"
                      placeholder="Enter Incharge Phone"
                      type="number"
                      value={inchargePhone}
                      onChange={(e) => setInchargePhone(e.target.value)}
                    />
                  </div>
                  <div>
                    <Textarea
                      label="Incharge Address"
                      placeholder="Address here"
                      type="text"
                      value={inchargeAddress}
                      onChange={(e) => setInchargeAddress(e.target.value)}
                    />
                  </div>
                  <div>
                    <Textarea
                      label="Description"
                      placeholder="Description Details here"
                      type="text"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                    />
                  </div>
                </div>
                {success ? (
                  <Alert label={success} className="alert-success my-2" />
                ) : null}
                {error ? (
                  <Alert label={error} className="alert-danger my-2" />
                ) : null}
                {valMsgs && Object.keys(valMsgs).length > 0 ? (
                  <div className="my-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
                    {Object.entries(valMsgs).map(([key, msgs]) => (
                      <p key={key}>
                        {Array.isArray(msgs) ? msgs.join(" ") : String(msgs)}
                      </p>
                    ))}
                  </div>
                ) : null}

                <div className="flex justify-end">
                  <Button
                    className="btn-primary my-2"
                    type="submit"
                    isLoading={loading}
                  >
                    Create
                  </Button>
                </div>
              </form>
            </Modal>
          </Renderer>
        </>
      }
    >
      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="sector_summary_report"
          rows={data}
          printRecord={printView.generatedPrintRecord}
          loading={printView.printLoading}
          fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
          onGenerateBarcode={() =>
            printView.generateSummaryBarcode(data, {
              orientation: printView.printOrientation,
            })
          }
        />
      ) : getLoading ? (
        <Loading />
      ) : (
        <section className="rounded-[28px] border border-slate-200/80 bg-white/95 p-5 shadow-[0_24px_55px_-36px_rgba(15,23,42,0.45)] dark:border-slate-700/80 dark:bg-slate-900/90">
          {!selectorLoading && companiesMissingMain.length > 0 ? (
            <Alert
              className="alert-warning mb-3"
              label={
                <div className="text-sm">
                  <p className="font-semibold">
                    No main inventory configured for{" "}
                    {companiesMissingMain.length} compan
                    {companiesMissingMain.length === 1 ? "y" : "ies"}.
                  </p>
                  <p className="mt-1">
                    Open or create a sector for{" "}
                    {companiesMissingMain.map((c) => (
                      <button
                        key={c.value}
                        type="button"
                        onClick={() => {
                          const next = { ...draftFilters, companyId: c.value };
                          setDraftFilters(next);
                          setAppliedFilters(next);
                          getAll(next);
                        }}
                        className="mx-1 underline decoration-dotted underline-offset-2 hover:text-amber-900 dark:hover:text-amber-200"
                      >
                        {c.label}
                      </button>
                    ))}
                    , toggle <em>Is Main Inventory</em>, then approve it. The PR
                    planner ignores pending or unflagged sectors.
                  </p>
                </div>
              }
            />
          ) : null}
          <ScmFilterBar
            title="Sales Point Filters"
            description={`Use typing-enabled selectors and server-side filters to narrow down records. Showing ${allSectorsPlaceholderLabel(user)}.`}
            onSearch={() => {
              setAppliedFilters(draftFilters);
              getAll(draftFilters);
            }}
            onReset={() => {
              const reset = {
                search: "",
                companyId: "",
                isFarm: "",
                isSalesPoint: "",
                status: "",
                isMainInventory: "",
              };
              setDraftFilters(reset);
              setAppliedFilters(reset);
              getAll(reset);
            }}
          >
            <InputField
              type="text"
              placeholder="Search by name / code / incharge / type"
              value={draftFilters.search}
              onChange={(event) =>
                setDraftFilters((prev) => ({
                  ...prev,
                  search: event.target.value,
                }))
              }
            />
            <SearchableSelect
              options={companies}
              value={draftFilters.companyId}
              onChange={(event) =>
                setDraftFilters((prev) => ({
                  ...prev,
                  companyId: event.target.value,
                }))
              }
              placeholder="Select company"
            />
            <SearchableSelect
              options={yesNoOptions}
              value={draftFilters.isSalesPoint}
              onChange={(event) =>
                setDraftFilters((prev) => ({
                  ...prev,
                  isSalesPoint: event.target.value,
                }))
              }
              placeholder="Sales point?"
            />
            <SearchableSelect
              options={yesNoOptions}
              value={draftFilters.isFarm}
              onChange={(event) =>
                setDraftFilters((prev) => ({
                  ...prev,
                  isFarm: event.target.value,
                }))
              }
              placeholder="Farm?"
            />
            <SearchableSelect
              options={yesNoOptions}
              value={draftFilters.isMainInventory}
              onChange={(event) =>
                setDraftFilters((prev) => ({
                  ...prev,
                  isMainInventory: event.target.value,
                }))
              }
              placeholder="Main inventory?"
            />
            <SearchableSelect
              options={statusOptions}
              value={draftFilters.status}
              onChange={(event) =>
                setDraftFilters((prev) => ({
                  ...prev,
                  status: event.target.value,
                }))
              }
              placeholder="Select status"
            />
          </ScmFilterBar>
          <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700">
            <ExportCSV
              data={data}
              filename="sectors.csv"
              label="Export"
              columns={[
                { key: "id", label: "ID" },
                { key: "sectorCode", label: "Code", value: (row) => sectorCodeDisplay(row) },
                { key: "name", label: "Sector" },
                { key: "company", label: "Company" },
                { key: "isFarm", label: "Is Farm", value: (row) => (Boolean(row?.isFarm) ? "Farm" : "Not Farm") },
                { key: "isSalesPoint", label: "Is Sales Point", value: (row) => (Boolean(row?.isSalesPoint) ? "Sales Point" : "Not Sales Point") },
                { key: "isMainInventory", label: "Main Inventory", value: (row) => (Number(row?.isMainInventory) ? "Main" : "-") },
                { key: "sectorType", label: "SalesPoint Type" },
                { key: "storeType", label: "Store Type" },
                { key: "salesPointName", label: "Sales Point Name" },
                { key: "feedDepotCost", label: "Feed Depot Cost" },
                { key: "chicksDepotCost", label: "Chicks Depot Cost" },
                { key: "inchargeName", label: "Incharge Name" },
                { key: "inchargePhone", label: "Incharge Phone" },
                { key: "inchargeAddress", label: "Incharge Address" },
                { key: "description", label: "Description" },
                { key: "status", label: "Status", value: (row) => row?.status?.status ?? "" },
              ]}
            />
            <DataTable
              theme={darkMode ? "solarized" : "default"}
              title="Manage Sales Point"
              columns={columns}
              fixedHeader
              fixedHeaderScrollHeight="800px"
              data={data}
              customStyles={getCustomStyles}
              onSync={syncSectorsTable}
              syncing={tableSyncing}
              syncDisabled={getLoading || tableSyncing}
              syncLabel="Sync sales points"
              tableKey="sector-index-v2"
              pagination
            />
          </div>
        </section>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="sector_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </ManagementWorkspace>
    </div>
  );
};
export default SectorIndex;
