import React, { useState, useMemo, useEffect } from "react";
import Card from "@/components/ui/Card";
import Textinput from "@/components/ui/Textinput";
import Textarea from "@/components/ui/Textarea";
// Redux
import { handleSidebarCollapsed } from "@/store/layout";
import { useDispatch } from "react-redux";
import CompanyService from "@/services/CompanyService";
import JournalEntryService from "@/services/JournalEntryService";
import { toast } from "react-toastify";
import AccountSubGroupService from "@/services/AccountSubGroupService";
import AccountLedgerNameService from "@/services/AccountLedgerNameService";
import { Link, useNavigate } from "react-router-dom";
import Button from "@/components/ui/Button";
// specific components
import DeleteJournalEntryDialog from "@/components/encaps/journal-entries/DeleteJournalEntryDialog";
import UpdateJournalEntryStatus from "@/components/encaps/journal-entries/UpdateJournalEntryStatus";
import ReactSelect from "react-select";
import Flatpickr from "react-flatpickr";
//react prime table
import { DataTable } from "primereact/datatable";
import { Column } from "primereact/column";
import { FaEdit, FaEye } from "react-icons/fa";
import { InputText } from "primereact/inputtext";
import useWidth from "@/hooks/useWidth";
import Renderer from "@/components/ui/authorization/Renderer";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";
import dayjs from "dayjs";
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
import Loading from "@/components/Loading";
import Tooltip from "@/components/ui/Tooltip";
import Select from "@/components/ui/Select";
import { FiRotateCw } from "react-icons/fi";
import { ScmDataTable, ScmSectionSyncButton } from "@/components/scm";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";

const JournalEntryIndex = () => {
  const { width } = useWidth();
  const user = useSelector((state) => state.auth.user);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canPrint = authorizationService.canRender([permissions.jEntry.print], user?.permissions || []);
  const printView = useDocumentPrintView("journal_entry_summary_report", { canPrint });

  // payment receive info list
  const [entries, setEntries] = useState([]);

  const [getLoading, setGetLoading] = useState(false);
  const [lookupSyncing, setLookupSyncing] = useState(false);
  const [tableSyncing, setTableSyncing] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [totalRows, setTotalRows] = useState(0);

  const { darkMode } = useSelector((state) => state.layout);
  const [expandedRows, setExpandedRows] = useState(null);

  const [isDarkMode, setIsDarkMode] = useState(false);
  const dispatch = useDispatch();

  //  Call init theme like this
  initTheme();

  // Supplementary form states
  const [companies, setCompanies] = useState([]);
  //AccountLedgerName
  const [debitHeads, setDebitHeads] = useState([]);
  const [creditHeads, setCreditHeads] = useState([]);
  //AccountSubGroup
  const [debitSubGroups, setDebitSubGroups] = useState([]);
  const [creditSubGroups, setCreditSubGroups] = useState([]);

  const [details, setDetails] = useState(null);

  // Async function to fetch sales return details
  async function getOne(id) {
    try {
      const data = await new JournalEntryService().getOne(id);
      setDetails(data);
    } catch (err) {
      console.log(err);
    }
  }

  async function getAll(
    filterJrEntryId,
    filterCompany,
    filterDebitHead,
    filterCreditHead,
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
      const response = await new JournalEntryService().getPage(
        filterJrEntryId,
        filterCompany,
        filterDebitHead,
        filterCreditHead,
        filterStatus,
        start,
        end,
        page,
        limit,
      );
      setEntries(response.data);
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
      new CompanyService().getAll(),
      new AccountLedgerNameService().getAll(),
      new AccountSubGroupService().getAll(),
    ]);

    const [comRes, headRes, subGroupRes] = results;

    if (comRes.status === "fulfilled") {
      setCompanies(comRes.value?.map((com) => ({
        label: com?.nameEn,
        value: com?.id,
      })) || []);
    }

    if (headRes.status === "fulfilled") {
      const headOptions = headRes.value?.map((ahd) => ({
        label: ahd?.name,
        value: ahd?.id,
      })) || [];
      setDebitHeads(headOptions);
      setCreditHeads(headOptions);
    }

    if (subGroupRes.status === "fulfilled") {
      setDebitSubGroups(subGroupRes.value?.map((asg) => ({
        label: asg?.name,
        value: asg?.id,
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

  const syncJournalLookups = async () => {
    setLookupSyncing(true);
    try {
      await getSupplements();
    } finally {
      setLookupSyncing(false);
    }
  };

  const syncJournalEntriesTable = async () => {
    setTableSyncing(true);
    try {
      await getAll(
        filterJrEntryId,
        filterCompany?.value,
        filterDebitHead?.value,
        filterCreditHead?.value,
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
      entries?.map((jre) => ({
        ...jre,
        company: jre?.company?.nameEn || "N/A",
        debitHead: jre?.debitHead?.name,
        debitSubGroup: jre?.debitSubGroup?.name,
        creditHead: jre?.creditHead?.name,
        creditSubGroup: jre?.creditSubGroup?.name,
        action: jre?.id,
        status: {
          id: jre?.id,
          status: jre?.status,
        },
      })),
    [entries],
  );

  //Filtering state
  const [filterJrEntryId, setFilterJrEntryId] = useState("");
  const [filterCompany, setFilterCompany] = useState(null);
  const [filterDebitHead, setFilterDebitHead] = useState(null);
  const [filterCreditHead, setFilterCreditHead] = useState(null);
  const [filterStatus, setFilterStatus] = useState("");
  const [start, setStart] = useState(null);
  const [end, setEnd] = useState(dayjs());

  const fetchJournalEntriesWithCurrentFilters = (page = currentPage, limit = perPage) => getAll(
    filterJrEntryId,
    filterCompany?.value,
    filterDebitHead?.value,
    filterCreditHead?.value,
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
    setFilterJrEntryId("");
    setFilterCompany(null);
    setFilterDebitHead(null);
    setFilterCreditHead(null);
    setFilterStatus("");
    setStart(null);
    const defaultEnd = dayjs();
    setEnd(defaultEnd);
    getAll("", "", "", "", "", "", defaultEnd, 1, perPage);
  };

  const columns = [
    {
      name: "Status",
      cell: (row) => (
        <Renderer permissions={[permissions.jEntry.approved]}>
          <UpdateJournalEntryStatus
            onOpen={() => {}}
            label={
              row.status.status == 0
                ? "Pending"
                : row.status.status == 1
                  ? "Approved"
                  : "Rejected"
            }
            details={{ id: row.id, status: row.status.status }}
            onSuccess={getAll}
          />
        </Renderer>
      ),
    },
    { name: "#", cell: (_, index) => index + 1, sortable: false, width: "70px" },
    {
      name: "Voucher No",
      selector: (row) => row.voucherNo,
      sortable: true,
      cell: (row) => printView.renderIdentifierButton({ ...row, code: row?.voucherNo }),
    },
    { name: "Company", selector: (row) => row.company, sortable: true, wrap: true },
    { name: "Debit SubGroup", selector: (row) => row.debitSubGroup, sortable: true, wrap: true },
    { name: "Debit Ledger", selector: (row) => row.debitHead, sortable: true, wrap: true },
    { name: "Credit SubGroup", selector: (row) => row.creditSubGroup, sortable: true, wrap: true },
    { name: "Credit Ledger", selector: (row) => row.creditHead, sortable: true, wrap: true },
    { name: "Amount", selector: (row) => row.debit, sortable: true, right: true },
    {
      name: "Voucher Date",
      selector: (row) => row.voucherDate,
      sortable: true,
      cell: (row) =>
        row?.voucherDate && dayjs(row.voucherDate).isValid()
          ? dayjs(row.voucherDate).format("MMMM D, YYYY")
          : "N/A",
    },
    {
      name: "Tr No & Ref",
      wrap: true,
      grow: 1.1,
      cell: (row) => (
        <div>
          <span>Transaction: {row?.trxId || "N/A"}</span>
          <br />
          <span>Reference: {row?.ref || "N/A"}</span>
        </div>
      ),
    },
    {
      name: "Check No & Date",
      wrap: true,
      grow: 1.1,
      cell: (row) => (
        <div>
          <span>Check No: {row?.checkNo || "N/A"}</span>
          <br />
          <span>
            Check D:{" "}
            {row?.checkDate && dayjs(row.checkDate).isValid()
              ? dayjs(row.checkDate).format("MMMM D, YYYY")
              : "N/A"}
          </span>
        </div>
      ),
    },
    { name: "Note", selector: (row) => row.note, wrap: true, grow: 1.1 },
    {
      name: "Auth By",
      wrap: true,
      cell: (row) => (
        <div>
          <span className="text-purple-700 dark:text-purple-400">C: {row?.createdBy}</span>
          <br />
          <span className="text-green-700 dark:text-green-400">A: {row?.appBy}</span>
        </div>
      ),
    },
    {
      name: "Action",
      ignoreRowClick: true,
      allowOverflow: true,
      button: true,
      cell: (row) => (
        <div className="flex justify-center space-x-2 rtl:space-x-reverse">
          <Renderer permissions={[permissions.jEntry.read]}>
            <Link to={`/details-jr-entries/${row?.action}`}>
              <Tooltip
                content="View"
                className="max-w-5xl"
                placement="top"
                arrow
                animation="shift-away"
                theme="success"
              >
                <button
                  type="button"
                  className="action-btn bg-success-600 p-0.5 text-white"
                >
                  <FaEye color="white" size={15} />
                </button>
              </Tooltip>
            </Link>
          </Renderer>
          <Renderer permissions={[permissions.jEntry.update]}>
            <Link to={`/update-jr-entries/${row?.action}`}>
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
          <Renderer permissions={[permissions.jEntry.delete]}>
            <DeleteJournalEntryDialog id={row?.action} onSuccess={getAll} name={""} />
          </Renderer>
        </div>
      ),
    },
  ];
  return (
    <div>
      <h4>Search Journal Entry</h4>
      <div className="my-4 grid grid-cols-1 gap-2 rounded-xl border-[1px] border-primary-500 p-4 shadow-neutral-400 md:grid-cols-4">
        <Textinput
          label="Journal No"
          type="text"
          placeholder={"Journal No"}
          value={filterJrEntryId}
          onChange={(e) => setFilterJrEntryId(e.target.value)}
        />
        <div className="z-10">
          <label className="form-label">Company</label>
          <ReactSelect
            className="react-select"
            classNamePrefix="select"
            options={companies}
            value={filterCompany}
            onChange={setFilterCompany}
          />
        </div>
        <div className="z-10">
          <label className="form-label">Debit Head</label>
          <ReactSelect
            className="react-select"
            classNamePrefix="select"
            options={debitHeads}
            value={filterDebitHead}
            onChange={setFilterDebitHead}
          />
        </div>
        <div className="z-10">
          <label className="form-label">Credit Head</label>
          <ReactSelect
            className="react-select"
            classNamePrefix="select"
            options={creditHeads}
            value={filterCreditHead}
            onChange={setFilterCreditHead}
          />
        </div>
        <Select
          label={"Status"}
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          options={[
            { label: "Pending", value: 0 },
            { label: "Approved", value: 1 },
            { label: "Rejected", value: 2 },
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
        <div></div>
        {/* <div></div> */}
        <div className="mt-2 flex flex-wrap items-end gap-2">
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
            onClick={() => fetchJournalEntriesWithCurrentFilters(1, perPage)}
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
      <div className="my-2 flex justify-end gap-4">
        <ScmSectionSyncButton
          onClick={syncJournalLookups}
          syncing={lookupSyncing}
          disabled={lookupSyncing}
          label="Sync journal lookups"
        />
        <Renderer permissions={[permissions.jEntry.print]}>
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
        <Renderer permissions={[permissions.jEntry.create]}>
          <Link to="/j-entries-create">
            <Button
              text={"Add Journal Entry"}
              icon={"heroicons:plus"}
              className="btn-sm bg-primary-500"
            />
          </Link>
        </Renderer>
      </div>
      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="journal_entry_summary_report"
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
        <Card>
          <ExportCSV data={entries} />
          <ScmDataTable
            columns={columns}
            data={data}
            fixedHeader
            fixedHeaderScrollHeight="800px"
            onSync={syncJournalEntriesTable}
            syncing={tableSyncing}
            syncDisabled={getLoading || tableSyncing}
            syncLabel="Sync journal entries"
            paginationServer
            paginationTotalRows={totalRows}
            paginationDefaultPage={currentPage}
            paginationPerPage={perPage}
            paginationRowsPerPageOptions={[25, 50, 75, 100]}
            onChangePage={(page) => fetchJournalEntriesWithCurrentFilters(page, perPage)}
            onChangeRowsPerPage={(newPerPage, page) => fetchJournalEntriesWithCurrentFilters(page, newPerPage)}
          />
        </Card>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="journal_entry_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
};
export default JournalEntryIndex;
