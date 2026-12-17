// General imports
import React, { useState, useMemo, useEffect } from "react";
import Card from "@/components/ui/Card";
import Icon from "@/components/ui/Icon";
import Tooltip from "@/components/ui/Tooltip";
import Modal from "@/components/ui/Modal";
import Select from "@/components/ui/Select";
import Textarea from "@/components/ui/Textarea";
import Textinput from "@/components/ui/Textinput";
import Fileinput from "@/components/ui/Fileinput";
import Checkbox from "@/components/ui/Checkbox";
import Loading from "@/components/Loading";
import Button from "@/components/ui/Button";
import Alert from "@/components/ui/Alert";
import ReactSelect from "react-select";
import Flatpickr from "react-flatpickr";
import { toast } from "react-toastify";
import Select2 from "react-select";
import EffectModal from "@/components/ui/EffectModal";
import { Link } from "react-router-dom";
// New data table
//import DataTable from 'react-data-table-component';
import { useSelector } from "react-redux";
// For custom dark theme
import initTheme from "@/components/ui/data-table-component/CustomTheme";
//  for CSV
import ExportCSV from "@/components/ui/data-table-component/ExportCSV";
// for custom styles
import customStyles from "@/components/ui/data-table-component/CustomStyles";
// Services
import BankTransferInfoService from "@/services/BankTransferInfoService";
import SectorService from "@/services/SectorService";
import BankListService from "@/services/BankListService";
import CompanyService from "@/services/CompanyService";
import AccountLedgerNameService from "@/services/AccountLedgerNameService";
// specific components
import BankTransferDetails from "@/components/encaps/bank-transfers/BankTransferDetails";
import DeleteBankTransferDialog from "@/components/encaps/bank-transfers/DeleteBankTransferDialog";
import UpdateBankTransferStatus from "@/components/encaps/bank-transfers/UpdateBankTransferStatus";

import Renderer from "@/components/ui/authorization/Renderer";
import permissions from "@/constant/permissions";
import dayjs from "dayjs";
import AuthorizationService from "@/services/AuthorizationService";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";

//react prime table
import { DataTable } from "primereact/datatable";
import { Column } from "primereact/column";
import { FaEdit, FaEye } from "react-icons/fa";
import { InputText } from "primereact/inputtext";
import useWidth from "@/hooks/useWidth";
import { FiRotateCw } from "react-icons/fi";
import { ScmDataTable, ScmSectionSyncButton } from "@/components/scm";

// Redux
import { handleSidebarCollapsed } from "@/store/layout";
import { useDispatch } from "react-redux";

const BankTransferIndex = () => {
  const DEFAULT_PER_PAGE = 25;
  const { width } = useWidth();
  const user = useSelector((state) => state.auth.user);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canPrint = authorizationService.canRender([permissions.btInfo.print], user?.permissions || []);
  const printView = useDocumentPrintView("bank_transfer_summary_report", { canPrint });

  // bank transfer list
  const [banktransfers, setBankTransfers] = useState([]);

  const [getLoading, setGetLoading] = useState(false);
  const [lookupSyncing, setLookupSyncing] = useState(false);
  const [tableSyncing, setTableSyncing] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState(DEFAULT_PER_PAGE);
  const [totalRows, setTotalRows] = useState(0);

  const { darkMode } = useSelector((state) => state.layout);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const dispatch = useDispatch();

  //  Call init theme like this
  initTheme();

  // Supplementary form states
  const [companies, setCompanies] = useState([]);
  const [sectors, setSectors] = useState([]);
  const [banks, setBanks] = useState([]);
  const [banklists, setBankLists] = useState([]);
  const [heads, setHeads] = useState([]);

  const [details, setDetails] = useState(null); // State to store sales order details

  // Async function to fetch sales return details
  async function getOne(id) {
    try {
      const data = await new BankTransferInfoService().getOne(id);
      setDetails(data);
    } catch (err) {
      console.log(err);
    }
  }

  async function getAll(
    filterBtInfoId,
    filterTransferMode,
    filterStatus,
    start,
    end,
    page = 1,
    limit = perPage,
  ) {
    setGetLoading(true);
    try {
      start = start ? dayjs(start).format("YYYY-MM-DD") : "";
      end = dayjs(end).format("YYYY-MM-DD");
      const response = await new BankTransferInfoService().getPage(
        filterBtInfoId,
        filterTransferMode,
        filterStatus,
        start,
        end,
        page,
        limit,
      );
      setBankTransfers(response.data);
      setCurrentPage(response.meta?.currentPage || page);
      setPerPage(response.meta?.perPage || limit);
      setTotalRows(resolveServerPaginationTotal({ meta: response.meta, summary: response.summary, items: response.items ?? response.data ?? [] }));
    } catch (err) {
      console.log(err);
    }
    setGetLoading(false);
  }

  // Helper data
  async function getSupplements() {
    const results = await Promise.allSettled([
      new CompanyService().getSelector(),
      new SectorService().getSecList(),
      new BankListService().getBankList(),
      new AccountLedgerNameService().getSelector(),
    ]);

    const [comRes, secRes, bankRes, headRes] = results;

    if (comRes.status === "fulfilled") {
      setCompanies(comRes.value?.map((com) => ({
        label: com?.nameEn,
        value: com?.id,
      })) || []);
    }

    if (secRes.status === "fulfilled") {
      setSectors(secRes.value?.map((sec) => ({
        label: `${sec?.name} (${
          !!Number(sec?.isSalesPoint) ? "SalesPoint" : "Not SalesPoint"
        })`,
        value: sec?.id,
      })) || []);
    }

    if (bankRes.status === "fulfilled") {
      const bankOptions = bankRes.value?.map((ban) => ({
        label: ban?.bankName,
        value: ban?.id,
        comId: ban?.company?.id,
        comFId: ban?.company?.id,
      })) || [];
      setBanks(bankOptions);
      setBankLists(bankOptions);
    }

    if (headRes.status === "fulfilled") {
      setHeads(headRes.value?.map((ahd) => ({
        label: ahd?.name,
        value: ahd?.id,
      })) || []);
    }
  }
  // Runs once, to get data
  useEffect(() => {
    getAll();
    getSupplements();
    dispatch(handleSidebarCollapsed(true));
    // Detect dark mode based on a CSS class or theme setting
    setIsDarkMode(
      window.matchMedia &&
        window.matchMedia("(prefers-color-scheme: dark)").matches,
    );
    return () => {
      dispatch(handleSidebarCollapsed(false));
    };
  }, []);

  const syncBankTransferLookups = async () => {
    setLookupSyncing(true);
    try {
      await getSupplements();
    } finally {
      setLookupSyncing(false);
    }
  };

  const syncBankTransfersTable = async () => {
    setTableSyncing(true);
    try {
      await getAll(
        filterBtInfoId,
        filterTransferMode,
        filterStatus,
        start,
        end,
        currentPage,
        perPage,
      );
    } finally {
      setTableSyncing(false);
    }
  };

  const data = useMemo(
    () =>
      banktransfers?.map((bti) => ({
        ...bti,
        company: bti?.company?.nameEn,
        sector: bti?.sector?.name,
        bankTo: `${bti?.bankTo?.bankName} (${bti?.bankTo?.accountNo})`,
        bankFrom: `${bti?.bankFrom?.bankName} (${bti?.bankFrom?.accountNo})`,
        accountLedgerName: bti?.accountLedgerName?.name,
        action: bti?.id,
        status: {
          id: bti?.id,
          status: bti?.status,
        },
      })),
    [banktransfers],
  );

  //Filtering state
  const [filterBtInfoId, setFilterBtInfoId] = useState("");
  const [filterTransferMode, setFilterTransferMode] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [start, setStart] = useState(null);
  const [end, setEnd] = useState(dayjs());

  const fetchBankTransfersWithCurrentFilters = (page = currentPage, limit = perPage) => getAll(
    filterBtInfoId,
    filterTransferMode,
    filterStatus,
    start,
    end,
    page,
    limit,
  );

  // Modal states
  const [showCreateModal, setShowCreateModal] = useState(false);

  // UX state, for alerts and others
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [valMsgs, setValMsgs] = useState({});

  const handleResetFilters = () => {
    // Clear all filter states
    setFilterBtInfoId("");
    setFilterTransferMode("");
    setFilterStatus("");
    setStart(null);
    setEnd(dayjs());
    getAll("", "", "", null, dayjs(), 1, perPage);
  };

  const columns = [
    {
      name: "Transfer Code",
      selector: (row) => row.btrId || row.id,
      cell: (row) => printView.renderIdentifierButton(row),
      sortable: true,
      width: "120px",
    },
    {
      name: "Transfer Date",
      selector: (row) => row.transactionDate,
      sortable: true,
      cell: (row) => dayjs(row?.transactionDate).format("MMMM D, YYYY"),
    },
    { name: "Bank From", selector: (row) => row.bankFrom, sortable: true, wrap: true, grow: 1.1 },
    { name: "Bank To", selector: (row) => row.bankTo, sortable: true, wrap: true, grow: 1.1 },
    { name: "Transfer Type", selector: (row) => row.transferType, sortable: true, wrap: true },
    { name: "Transfer Purpose", selector: (row) => row.trPurpose, sortable: true, wrap: true },
    { name: "Transfer Mode", selector: (row) => row.modeOfTransfer, sortable: true, wrap: true },
    {
      name: "Transaction ID",
      selector: (row) => row.transactionId,
      sortable: true,
      wrap: true,
      cell: (row) => row?.transactionId || "N/A",
    },
    {
      name: "Check No",
      selector: (row) => row.chequeNo,
      sortable: true,
      wrap: true,
      cell: (row) => row?.chequeNo || "N/A",
    },
    {
      name: "Check Date",
      selector: (row) => row.chequeDate,
      sortable: true,
      cell: (row) =>
        row?.chequeDate ? dayjs(row.chequeDate).format("MMMM D, YYYY") : "N/A",
    },
    { name: "Amount", selector: (row) => row.amount, sortable: true, right: true },
    { name: "Note", selector: (row) => row.note, wrap: true, grow: 1.1 },
    {
      name: "Auth By",
      wrap: true,
      cell: (row) => (
        <div>
          <span className="text-purple-700 dark:text-purple-400">E: {row?.entryBy}</span>
          <br />
          <span className="text-green-700 dark:text-green-400">A: {row?.appBy}</span>
        </div>
      ),
    },
    {
      name: "Status",
      cell: (row) => (
        <Renderer
          permissions={[permissions.btInfo.approved]}
          status={row?.status?.status}
        >
          <UpdateBankTransferStatus
            onOpen={() => getOne(row?.status?.id)}
            label={row?.status?.status}
            details={details}
            onSuccess={getAll}
          />
        </Renderer>
      ),
    },
    {
      name: "Action",
      ignoreRowClick: true,
      allowOverflow: true,
      button: true,
      cell: (row) => (
        <div className="flex justify-center space-x-2 rtl:space-x-reverse">
          <Renderer permissions={[permissions.btInfo.read]}>
            <EffectModal
              title="Bank Transfer Details"
              label="Details"
              labelClass="btn-success"
              className="max-w-5xl"
              onOpen={() => getOne(row?.action)}
            >
              <BankTransferDetails details={details} />
            </EffectModal>
          </Renderer>
          <Renderer permissions={[permissions.btInfo.update]}>
            <Link to={`/update-bt-info/${row?.action}`}>
              <Tooltip
                content="Update"
                placement="top"
                arrow
                animation="shift-away"
                theme="warning"
              >
                <button
                  type="button"
                  className="action-btn bg-warning-600 p-0.5"
                >
                  <FaEdit size={14} color="white" />
                </button>
              </Tooltip>
            </Link>
          </Renderer>
          <Renderer permissions={[permissions.btInfo.delete]}>
            <DeleteBankTransferDialog
              id={row?.action}
              onSuccess={getAll}
              name={""}
            />
          </Renderer>
        </div>
      ),
    },
  ];
  return (
    <div className="space-y-4 min-w-0">
      <h4>Search BankTransfer Info</h4>
      <div className="my-4 grid grid-cols-1 gap-3 rounded-xl border-[1px] border-primary-500 p-4 shadow-neutral-400 md:grid-cols-2 xl:grid-cols-5">
        <Textinput
          label="Bt Info Id"
          type="text"
          placeholder={"Bt Info Id"}
          value={filterBtInfoId}
          onChange={(e) => setFilterBtInfoId(e.target.value)}
        />
        <Select
          label="Transfer Mode"
          value={filterTransferMode}
          onChange={(e) => setFilterTransferMode(e.target.value)}
          options={[
            { label: "Cash", value: "Cash" },
            { label: "Online Banking", value: "Online Banking" },
            { label: "Online Transfer", value: "Online Transfer" },
            { label: "Mobile Banking", value: "Mobile Banking" },
            { label: "Pay Order", value: "Pay Order" },
            { label: "Check", value: "Check" },
            { label: "DD", value: "DD" },
            { label: "TT", value: "TT" },
          ]}
        />
        <Select
          label={"Status"}
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          options={[
            { label: "Approved", value: "approved" },
            { label: "Declined", value: "declined" },
            { label: "Pending", value: "pending" },
          ]}
          className="my-2"
        />
        <div className="">
          <label className="form-label">Start date</label>
          <Flatpickr
            value={start}
            className="form-control py-2"
            onChange={(date) => setStart(date)}
          />
        </div>
        <div className="">
          <label className="form-label">End date</label>
          <Flatpickr
            value={end}
            className="form-control py-2"
            onChange={(date) => setEnd(date)}
          />
        </div>
        {/* <div></div> */}
        <div className="mt-2 flex flex-wrap items-end gap-2 md:col-span-2 xl:col-span-5">
          {printView.showPrintView ? (
          <PrintOrientationToggle
            value={printView.printOrientation}
            onChange={printView.setPrintOrientation}
          />
        ) : null}
        <Button
            className="btn-sm flex items-center justify-center gap-2 rounded-lg bg-gradient-to-br from-purple-600 to-blue-500 px-5 py-2 text-sm font-medium text-white transition-all duration-150 hover:bg-gradient-to-bl focus:outline-none focus:ring-4 focus:ring-blue-300 dark:focus:ring-blue-800"
            isLoading={getLoading}
            disabled={getLoading}
            onClick={() => fetchBankTransfersWithCurrentFilters(1, perPage)}
          >
            Search
          </Button>
          {/* Reset Button */}
          <Button
            className="btn-sm flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-purple-500 via-purple-600 to-purple-700 px-5 py-2 text-sm font-medium text-white transition-all duration-150 hover:bg-gradient-to-br focus:outline-none focus:ring-4 focus:ring-purple-300 dark:focus:ring-purple-800"
            onClick={handleResetFilters}
          >
            <FiRotateCw className="text-base" />
            Reset
          </Button>
        </div>
      </div>
      <div className="my-2 flex flex-col gap-3 sm:flex-row sm:justify-end">
        <ScmSectionSyncButton
          onClick={syncBankTransferLookups}
          syncing={lookupSyncing}
          disabled={lookupSyncing}
          label="Sync transfer lookups"
        />
        <Renderer permissions={[permissions.btInfo.print]}>
          <div>
            <Button
              text={printView.showPrintView ? "Back to Table" : "Print Report"}
              icon={printView.showPrintView ? "heroicons:table-cells" : "heroicons:printer"}
              className="btn-sm bg-success-600"
              textColor="text-black"
              onClick={printView.toggleSummaryView}
            />
          </div>
        </Renderer>
        <Renderer permissions={[permissions.btInfo.create]}>
          <Link to="/bt-info-create">
            <Button
              text={"Add Bank Transfer"}
              icon={"heroicons:plus"}
              className="btn-sm bg-primary-500"
            />
          </Link>
        </Renderer>
      </div>
      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="bank_transfer_summary_report"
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
        <Card className="overflow-hidden" bodyClass="p-3 sm:p-6">
          <ExportCSV data={banktransfers} />
          <ScmDataTable
            columns={columns}
            data={data}
            fixedHeader
            fixedHeaderScrollHeight="800px"
            onSync={syncBankTransfersTable}
            syncing={tableSyncing}
            syncDisabled={getLoading || tableSyncing}
            syncLabel="Sync bank transfers"
            paginationServer
            paginationTotalRows={totalRows}
            paginationDefaultPage={currentPage}
            paginationRowsPerPageOptions={[25, 50, 75, 100]}
            paginationPerPage={perPage}
            onChangePage={(page) => fetchBankTransfersWithCurrentFilters(page, perPage)}
            onChangeRowsPerPage={(newPerPage, page) => fetchBankTransfersWithCurrentFilters(page, newPerPage)}
          />
        </Card>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="bank_transfer_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
};
export default BankTransferIndex;
