import React, { useEffect, useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";

import VendorFilter from "./VendorFilter.jsx";
import VendorTable from "./VendorTable.jsx";
import VendorService from "@/services/VendorService";
import { actions } from "./action.js";
import StatusUpdateFrom from "@/components/common/StatusUpdateFrom.jsx";
import { handleSidebarCollapsed } from "@/store/layout";
import { handleSweetAction } from "@/utils/handleSweetAction.js";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";
import VendorPrint from "./VendorPrint.jsx"; // Use the PDF version
import ReloadButton from "@/components/ui/ReloadButton.jsx";
import SpinnerSquare from "@/components/common/SpinnerSquare.jsx";
import { DataNotFound } from "@/components/DataNotFound.jsx";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useScmSummaryPrint, {
  resolvePrintLoading,
  resolvePrintRows,
} from "@/hooks/useScmSummaryPrint";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";

const vendorService = new VendorService();

const statusOptions = [
  { label: "Active", value: "active" },
  { label: "Inactive", value: "inactive" },
  { label: "Suspended", value: "suspended" },
  { label: "Blacklisted", value: "blacklisted" },
];

export default function VendorIndex() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);

  const [vendors, setVendors] = useState([]);

  const [loading, setLoading] = useState(true);
  const [reloading, setReloading] = useState(false);
  const [tableSyncing, setTableSyncing] = useState(false);
  const [filters, setFilters] = useState({});
  const [selected, setSelected] = useState({ action: "", data: null });
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(50);
  const [totalRows, setTotalRows] = useState(0);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canPrint = authorizationService.canRender([permissions.vendor?.print], user?.permissions || []);
  const printView = useScmSummaryPrint("vendor_summary_report", {
    canPrint,
    buildListParams: () => appliedFilters,
    fetchListPage: (params) => vendorService.getAll(params),
  });
  const [appliedFilters, setAppliedFilters] = useState({}); 

const fetchData = async () => {
  try {
    setLoading(true);
    const vRes = await vendorService.getAll({ ...appliedFilters, page, limit });

    setVendors((vRes?.data || []).map((vendor) => ({
      ...vendor,
      latestKpi: vendor?.latestKpi || vendor?.latest_kpi || null,
    })));
    setTotalRows(resolveServerPaginationTotal({ meta: vRes?.meta, summary: vRes?.summary, items: vRes?.items ?? vRes?.data ?? [] }));
  } catch (error) {
    console.error("Failed to fetch data:", error);
  } finally {
    setLoading(false);
  }
};

  useEffect(() => {
  fetchData();
}, [page, limit, appliedFilters]);

  useEffect(() => {
    dispatch(handleSidebarCollapsed(true));
    return () => dispatch(handleSidebarCollapsed(false));
  }, [dispatch]);

  const mergedData = useMemo(() => vendors, [vendors]);

  const handleAction = async (value, id) => {
    const row = vendors.find((v) => v.id === id);
    setSelected({ action: value, data: row ? { id: row.id, status: row.status } : { id } });
    if (value === "view") prefetchNavigate(`/vendor-details/${id}`, { source: "action-button" });
    if (value === "edit") navigate(`/update-vendor/${id}`);
    if (value === "delete") {
      await handleSweetAction({
        value: "delete",
        service: vendorService,
        id: id,
        onSuccess: () => setVendors((prev) => prev.filter((v) => v.id !== id)),
      });
    }
  };

  const handleReload = async () => {
    setReloading(true);
    await fetchData();
    setReloading(false);
  };

  const syncVendorTable = async () => {
    setTableSyncing(true);
    try {
      await fetchData();
    } finally {
      setTableSyncing(false);
    }
  };

  return (
    <div className="min-w-0 w-full p-4">
      <VendorFilter
        filters={filters}
        setFilters={setFilters}
        onSearch={() => { 
        setPage(1); 
        setAppliedFilters(filters); 
      }}
      onReset={() => { 
        setFilters({}); 
        setPage(1); 
        setAppliedFilters({}); 
      }}
        print={printView.showPrintView}
        handlePrint={printView.toggleSummaryView}
        handleCreate={() => navigate("/create-vendors")}
        addPermission={permissions.vendor?.create}
        printPermission={permissions.vendor?.print}
      />

      <div className="flex justify-between items-center mb-4 mt-4">
        <h2 className="text-2xl font-semibold text-slate-800 dark:text-slate-100">
          Vendor Management
        </h2>
        <div className="flex items-center gap-2">
          {reloading && <SpinnerSquare />}
          <ReloadButton reloading={reloading} onClick={handleReload} />
        </div>
      </div>

      {/* FIXED LOGIC: Toggle between Print View and Table View */}
      {printView.showPrintView ? (
        <>
          <div className="mb-3 flex justify-end">
            <PrintOrientationToggle
              value={printView.printOrientation}
              onChange={printView.setPrintOrientation}
              className=""
            />
          </div>
          <DocumentPdfViewerPanel
          documentType="vendor_summary_report"
          rows={resolvePrintRows(printView, mergedData)}
          printRecord={printView.generatedPrintRecord}
          loading={resolvePrintLoading(printView)}
          fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
          onGenerateBarcode={() =>
            printView.generateSummaryBarcode(
              printView.printRows.length ? printView.printRows : mergedData,
              {
                orientation: printView.printOrientation,
              },
            )
          }
        />
        </>
      ) : (
        <div className="mt-4">
          {loading ? (
            <div className="flex justify-center p-10"><SpinnerSquare /></div>
          ) : vendors.length > 0 ? (
            <VendorTable
              data={vendors}
              actions={actions}
              handleAction={handleAction}
              handleReload={handleReload}
              statusOptions={statusOptions}
              vendorService={vendorService}
              onSync={syncVendorTable}
              syncing={tableSyncing}
              syncDisabled={loading || tableSyncing}
              syncLabel="Sync vendor table"
              renderIdentifierButton={(vendor) => printView.renderIdentifierButton({ ...vendor, code: vendor.vendor_code, vendorCode: vendor.vendor_code })}
              paginationServer
              paginationTotalRows={totalRows}
              paginationPerPage={limit}
              paginationDefaultPage={page}
              onChangePage={(newPage) => setPage(newPage)}
              onChangeRowsPerPage={(newLimit, newPage) => { setLimit(newLimit); setPage(newPage || 1); }}
            />
          ) : (
            <DataNotFound />
          )}
        </div>
      )}

      <StatusUpdateFrom
        selected={selected}
        setSelected={setSelected}
        service={vendorService}
        statusOptions={statusOptions}
        onStatusUpdated={(id, status) => {
          setVendors(prev => prev.map(v => v.id === id ? { ...v, status } : v));
        }}
        handleReload={handleReload}
      />

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="vendor_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
} 
