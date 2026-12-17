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
import { ScmAttributionCell, ScmDataTable as DataTable, ScmSectionSyncButton } from "@/components/scm";
import { useSelector } from "react-redux";
// For custom dark theme
import initTheme from "@/components/ui/data-table-component/CustomTheme";
//  for CSV
import ExportCSV from "@/components/ui/data-table-component/ExportCSV";
// for custom styles
import customStyles from "@/components/ui/data-table-component/CustomStyles";
import PaymentInvoiceData from "@/components/encaps/payment-receives/payment-receive/PaymentInvoiceData";
import PaymentInvoiceTable from "@/components/encaps/payment-receives/payment-receive/PaymentInvoiceTable";

// Services
import PaymentReceiveInfoService from "@/services/PaymentReceiveInfoService";
import CompanyService from "@/services/CompanyService";
import DealerService from "@/services/DealerService";
import BankListService from "@/services/BankListService";

// specific components
import DeletePaymentReceiveDialog from "@/components/encaps/payment-receives/DeletePaymentReceiveDialog";
import UpdatePaymentReceiveStatus from "@/components/encaps/payment-receives/UpdatePaymentReceiveStatus";
import { FiRotateCw } from "react-icons/fi";
import { FaEdit, FaEye } from "react-icons/fa";
import useWidth from "@/hooks/useWidth";

import Renderer from "@/components/ui/authorization/Renderer";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";
import dayjs from "dayjs";

// Redux
import { handleSidebarCollapsed } from "@/store/layout";
import { useDispatch } from "react-redux";
import PaymentTypeService from "@/services/PaymentTypeService";
import { paymentModeMapping } from "@/util/data";

const PaymentReceiveIndex = () => {
  const user = useSelector((state) => state.auth.user);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canPrint = authorizationService.canRender([permissions.prInfo.print], user?.permissions || []);
  const printView = useDocumentPrintView("payment_receive_summary_report", { canPrint });
  const [selectedIds, setSelectedIds] = useState([]);
  const [toggleCleared, setToggleCleared] = useState(false); // State to manage clearing selected rows
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [totalRows, setTotalRows] = useState(0);

  // Handle selected rows
  const handleSelectedRowsChange = (state) => {
    const ids = state.selectedRows.map((row) => row.id);
    setSelectedIds(ids);
  };

  const handleStatusChange = (e) => {
    setStatus(e.target.value); // Set status from event target value
  };

  const handleMultiStatusUpdate = async () => {
    if (!status || selectedIds.length === 0) {
      toast.error("Please select at least one record and a status.");
      return;
    }
    try {
      setLoading(true);
      const payload = {
        status,
        ids: selectedIds,
      };
      // Use the service class method instead of directly using axios
      const paymentReceiveInfoService = new PaymentReceiveInfoService();
      const response =
        await paymentReceiveInfoService.updateMultiStatus(payload);
      toast.success("Statuses updated successfully");
      setSelectedIds([]); // Clear selected rows in UI
      setToggleCleared(!toggleCleared); // Additional toggle to force DataTable to clear selected rows
      setStatus(""); // Reset status input
      await getAll(); // Refresh table data after the update
      setLoading(false);
    } catch (error) {
      toast.error("Error updating statuses: " + error.message);
      setLoading(false);
    }
  };
  // Columns for showing data
  const COLUMNS = [
    {
      name: "Status",
      selector: (row) => row?.status,
      cell: (row) => {
        //  PaymentReceive details
        const [details, setDetails] = useState(null);

        // Get details
        async function getOne(id) {
          try {
            const data = await new PaymentReceiveInfoService().getOne(id);
            setDetails(data);
          } catch (err) {
            console.log(err);
          }
        }
        return (
          <Renderer
            permissions={[permissions.prInfo.approved]}
            status={
              row.status.status === 0
                ? "Pending"
                : row.status.status === 1
                  ? "Approved"
                  : "Rejected"
            }
          >
            <UpdatePaymentReceiveStatus
              onOpen={() => {}}
              label={
                row.status.status === 0
                  ? "Pending"
                  : row.status.status === 1
                    ? "Approved"
                    : "Rejected"
              }
              details={{
                id: row.id,
                status: row.status.status,
              }}
              onSuccess={getAll}
            />
          </Renderer>
        );
      },
    },

    {
      name: "#",
      cell: (_, index) => index + 1,
      sortable: true,
      width: "3.5rem",
    },
    // {
    //   name: 'Voucher No',
    //   selector: (row) => row?.voucherNo,
    //   sortable: true,
    //   wrap: true,
    //   width: '9rem',
    // },
    {
      name: "Voucher",
      cell: (row) => (
        <div>
          <div className="text-xs font-semibold text-green-600 dark:text-green-400">
            {printView.renderIdentifierButton({ ...row, code: row?.voucherNo }, "font-semibold text-emerald-700 hover:text-emerald-900 hover:underline")}
          </div>
          <br />
          <span className="text-xs">
            V Date:{" "}
            {row?.recDate && dayjs(row.recDate).isValid()
              ? dayjs(row.recDate).format("MMMM D, YYYY")
              : "N/A"}
          </span>
        </div>
      ),
      sortable: true,
      wrap: true,
      width: "9rem",
    },
    {
      name: "Company & PayFor",
      cell: (row) => (
        <div>
          <span className="text-xs text-blue-600 dark:text-blue-400">
            Com: {row?.company}
          </span>
          <br />
          <span className="text-xs">P For: {row?.pFor}</span>
        </div>
      ),
      sortable: true,
      wrap: true,
      width: "10.5rem",
    },
    // {
    //   name: 'Company',
    //   selector: (row) => row?.company,
    //   sortable: true,
    //   width: '9rem',
    //   wrap: true,
    // },
    // {
    //   name: 'P For',
    //   selector: (row) => row?.pFor,
    //   sortable: true,
    //   width: '9rem',
    //   wrap: true,
    // },
    {
      name: "Dealer",
      selector: (row) => row?.dealer,
      sortable: true,
      width: "9rem",
      wrap: true,
    },
    {
      name: "Bank",
      selector: (row) => row?.bank,
      sortable: true,
      width: "10rem",
      wrap: true,
    },
    {
      name: "Amount",
      selector: (row) => row?.amount,
      sortable: true,
      width: "8.5rem",
      wrap: true,
    },
    // {
    //   name: 'Voucher Date',
    //   selector: (row) => row?.recDate,
    //   sortable: true,
    //   format: (row) => dayjs(row?.recDate)?.format('MMMM D, YYYY'),
    //   wrap: true,
    //   width: '9rem',
    // },
    {
      name: "Transaction Details",
      cell: (row) => (
        <div>
          <span className="text-blue-600 dark:text-blue-400">
            Rec. Type: {row?.recType}
          </span>
          <br />
          <span className="text-green-700 dark:text-green-400">
            P. Mode: {row?.paymentMode}
          </span>
          <br />
          <span className="text-xs text-gray-800 dark:text-gray-200">
            Inv Type: {row.invoiceType}
          </span>
        </div>
      ),
      sortable: true,
      wrap: true,
      width: "10.5rem",
    },
    {
      name: "Payment Info",
      cell: (row) => (
        <div>
          {/* Transaction No */}
          <span className="text-xs">Trx No: {row?.trxId || "N/A"}</span>
          <br />
          {/* Reference */}
          <span className="text-xs">Ref: {row?.ref || "N/A"}</span>
          <br />
          {/* Check No */}
          <span className="text-xs">Check No: {row?.checkNo || "N/A"}</span>
          <br />
          {/* Check Date */}
          <span className="text-xs">
            Date:{" "}
            {row?.checkDate && dayjs(row.checkDate).isValid()
              ? dayjs(row.checkDate).format("MMMM D, YYYY")
              : "N/A"}
          </span>
        </div>
      ),
      sortable: true,
      wrap: true,
      width: "10.5rem",
    },

    {
      name: "Note",
      selector: (row) => row?.note,
      sortable: true,
      wrap: true,
    },
    {
      id: "attribution",
      name: "Attribution",
      sortable: false,
      grow: 1,
      minWidth: "150px",
      style: { overflow: "hidden" },
      cell: (row) => <ScmAttributionCell record={row} />,
    },
    {
      name: "Action",
      selector: (row) => row?.action, // Action is id
      cell: (row) => {
        const [details, setDetails] = useState(null);

        const { id } = row;

        async function getOne(id) {
          try {
            const data = await new PaymentReceiveInfoService().getOne(id);
            setDetails(data);
          } catch (err) {
            console.log(err);
          }
        }
        return (
          <div className="flex space-x-3 rtl:space-x-reverse">
            <Renderer permissions={[permissions.prInfo.read]}>
              <Link to={`/details-pr-info/${row?.action}`}>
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
                    className={`action-btn bg-success-600 p-0.5 text-white`}
                  >
                    <FaEye color="white" size={15} />
                  </button>
                </Tooltip>
              </Link>
            </Renderer>
            <Renderer permissions={[permissions.prInfo.update]}>
              <Link to={`/update-pr-info/${row?.action}`}>
                <Tooltip
                  content="Update"
                  placement="top"
                  arrow
                  animation="shift-away"
                  theme="warning"
                >
                  <button
                    type="button"
                    className={`action-btn bg-warning-600 p-0.5`}
                  >
                    <FaEdit size={14} color="white" />
                  </button>
                </Tooltip>
              </Link>
            </Renderer>
            <Renderer permissions={[permissions.prInfo.delete]}>
              <DeletePaymentReceiveDialog
                id={row?.action}
                onSuccess={getAll}
                name={""}
              />
            </Renderer>
          </div>
        );
      },
    },
  ]?.map((item) => ({ ...item, center: true }));

  const columns = useMemo(() => COLUMNS, []);

  // payment receive info list
  const [prinfos, setPaymentReceiveInfos] = useState([]);

  const [totalItems, setTotalItems] = useState(0);

  const [getLoading, setGetLoading] = useState(false);
  const [lookupSyncing, setLookupSyncing] = useState(false);
  const [tableSyncing, setTableSyncing] = useState(false);

  const { darkMode } = useSelector((state) => state.layout);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const dispatch = useDispatch();

  //console.log('prinfos', prinfos);

  //  Call init theme like this
  initTheme();

  // Supplementary form states
  const [companies, setCompanies] = useState([]);
  const [dealers, setDealers] = useState([]);
  const [banks, setBanks] = useState([]);
  const [paymentfors, setPaymentFors] = useState(null);

  async function getAll(
    filterPrInfoId,
    filterDealer,
    filterCompany,
    filterPaymentFor,
    filterBank,
    filterStatus,
    start,
    end,
    page = currentPage,
    limit = rowsPerPage,
  ) {
    setGetLoading(true);
    try {
      start = start ? dayjs(start).format("YYYY-MM-DD") : "";
      end = dayjs(end).format("YYYY-MM-DD");
      const data = await new PaymentReceiveInfoService().getAll(
        filterPrInfoId,
        filterDealer,
        filterCompany,
        filterPaymentFor,
        filterBank,
        filterStatus,
        start,
        end,
        page,
        limit,
      );
      setPaymentReceiveInfos(data.mergedData);
      setTotalItems(data.total);
      setTotalRows(data.total); // Set total rows for pagination
    } catch (err) {
      console.log(err);
    }
    setGetLoading(false);
  }

  // Handle page change
  const handlePageChange = (page) => {
    setCurrentPage(page);
    getAll(
      filterPrInfoId,
      filterDealer?.value,
      filterCompany?.value,
      filterPaymentFor?.value,
      filterBank?.value,
      filterStatus,
      start,
      end,
      page,
      rowsPerPage,
    );
  };

  // Handle rows per page change
  const handleRowsPerPageChange = (newRowsPerPage, page) => {
    setRowsPerPage(newRowsPerPage);
    setCurrentPage(1); // Reset to first page when changing rows per page
    getAll(
      filterPrInfoId,
      filterDealer?.value,
      filterCompany?.value,
      filterPaymentFor?.value,
      filterBank?.value,
      filterStatus,
      start,
      end,
      1, // Always go to first page when changing rows per page
      newRowsPerPage,
    );
  };

  // Helper data
  async function getSupplements() {
    const results = await Promise.allSettled([
      new CompanyService().getAll(),
      new DealerService().getDealList(),
      new BankListService().getBankList(),
      new PaymentTypeService().getAll(),
    ]);

    const [comRes, dealRes, bankRes, payRes] = results;

    if (comRes.status === "fulfilled") {
      setCompanies(comRes.value?.map((com) => ({
        label: com?.nameEn,
        value: com?.id,
      })) || []);
    }

    if (dealRes.status === "fulfilled") {
      setDealers(dealRes.value?.map((del) => ({
        label: `${del?.tradeName} (${del?.dealerCode})`,
        value: del?.id,
      })) || []);
    }

    if (bankRes.status === "fulfilled") {
      setBanks(bankRes.value?.map((ban) => ({
        label: ban?.shortName,
        value: ban?.id,
      })) || []);
    }

    if (payRes.status === "fulfilled") {
      setPaymentFors(payRes.value?.map((pay) => ({
        label: pay?.name,
        value: pay?.id,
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

  const syncPaymentReceiveLookups = async () => {
    setLookupSyncing(true);
    try {
      await getSupplements();
    } finally {
      setLookupSyncing(false);
    }
  };

  const syncPaymentReceivesTable = async () => {
    setTableSyncing(true);
    try {
      await getAll(
        filterPrInfoId,
        filterDealer?.value,
        filterCompany?.value,
        filterPaymentFor?.value,
        filterBank?.value,
        filterStatus,
        start,
        end,
        currentPage,
        rowsPerPage,
      );
    } finally {
      setTableSyncing(false);
    }
  };

  const data = useMemo(
    () =>
      prinfos?.map((pri) => ({
        ...pri,
        company: pri?.company?.nameEn || "N/A",
        dealer: `${pri?.dealer?.tradeName || "N/A"} (${
          pri?.dealer?.dealerCode || "N/A"
        })`,
        // bank: `${pri?.bank?.bankName}`,
        bank: `${pri?.bank?.shortName}`,
        // bank: `${pri?.bank?.bankName} (${pri?.bank?.accountNo})`,
        pFor: pri?.pFor?.name || "N/A",
        paymentMode: paymentModeMapping[pri.paymentMode] || "Unknown",
        action: pri?.id,
        status: {
          id: pri?.id,
          status: pri?.status,
        },
      })),
    [prinfos],
  );

  //Filtering state
  const [filterPrInfoId, setFilterPrInfoId] = useState("");
  const [filterDealer, setFilterDealer] = useState(null);
  const [filterCompany, setFilterCompany] = useState(null);
  const [filterPaymentFor, setFilterPaymentFor] = useState(null);
  const [filterBank, setFilterBank] = useState(null);
  const [filterStatus, setFilterStatus] = useState("");
  const [start, setStart] = useState(null);
  const [end, setEnd] = useState(dayjs());

  // Modal states
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [status, setStatus] = useState("");
  const [details, setDetails] = useState(null); // State to store sales order details

  // UX state, for alerts and others
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [valMsgs, setValMsgs] = useState({});

  const statusOptions = [
    { label: "Pending", value: 0 },
    { label: "Approved", value: 1 },
    { label: "Rejected", value: 2 },
  ];

  const handleResetFilters = () => {
    // Clear all filter states
    const defaultEnd = dayjs();
    setFilterPrInfoId("");
    setFilterDealer(null);
    setFilterCompany(null);
    setFilterPaymentFor(null);
    setFilterBank(null);
    setFilterStatus("");
    setStart(null);
    setEnd(defaultEnd);
    setCurrentPage(1);
    getAll("", "", "", "", "", "", "", defaultEnd, 1, rowsPerPage);
  };
  return (
    <div className="min-w-0 w-full">
      <h4>Search Payment Receive Info</h4>
      <div className="my-4 grid grid-cols-1 gap-2 rounded-xl border-[1px] border-primary-500 p-4 shadow-neutral-400 md:grid-cols-4">
        <Textinput
          label="Voucher No"
          type="text"
          placeholder={"Voucher No"}
          value={filterPrInfoId}
          onChange={(e) => setFilterPrInfoId(e.target.value)}
        />
        <div className="z-10">
          <label className="form-label">Dealer</label>
          <ReactSelect
            className="react-select"
            classNamePrefix="select"
            options={dealers}
            value={filterDealer}
            onChange={setFilterDealer}
          />
        </div>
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
          <label className="form-label">Payment For</label>
          <ReactSelect
            className="react-select"
            classNamePrefix="select"
            options={paymentfors}
            value={filterPaymentFor}
            onChange={setFilterPaymentFor}
          />
        </div>

        <div className="z-10">
          <label className="form-label">Payment Type</label>
          <ReactSelect
            className="react-select"
            classNamePrefix="select"
            options={banks}
            value={filterBank}
            onChange={setFilterBank}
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
            onClick={() => {
              getAll(
                filterPrInfoId,
                filterDealer?.value,
                filterCompany?.value,
                filterPaymentFor?.value,
                filterBank?.value,
                filterStatus,
                start,
                end,
              );
            }}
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
          onClick={syncPaymentReceiveLookups}
          syncing={lookupSyncing}
          disabled={lookupSyncing}
          label="Sync receive lookups"
        />
        <Renderer permissions={[permissions.prInfo.print]}>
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
        <Renderer permissions={[permissions.prInfo.create]}>
          <Link to="/pr-info-create">
            <Button
              text={"Add Payment Receive"}
              icon={"heroicons:plus"}
              className="btn-sm bg-primary-500"
            />
          </Link>
        </Renderer>
      </div>
      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="payment_receive_summary_report"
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
          <ExportCSV data={prinfos} />
          <Renderer permissions={[permissions.prInfo.status]}>
            {selectedIds.length > 0 && (
              <div className="float-right mb-4 flex items-center">
                <div className="mr-4">
                  <h6 className="font-semibold">Multi Select Status</h6>
                  <Select
                    value={status}
                    onChange={handleStatusChange}
                    options={statusOptions}
                    placeholder="Select Option"
                    className="block w-full rounded-lg border border-blue-600 p-2.5 text-sm text-gray-900 ring-blue-500 focus:border-blue-500 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-700 dark:text-white dark:placeholder-gray-400 dark:focus:border-blue-500 dark:focus:ring-blue-500"
                  />
                </div>
                <Button
                  text={loading ? "Updating..." : "Update Status"}
                  onClick={handleMultiStatusUpdate}
                  className="mt-67 rounded bg-green-600 px-2 py-1 text-white"
                  disabled={loading}
                />
              </div>
            )}
          </Renderer>
          <DataTable
            tableKey="payment-receive-index-v2"
            // Must use the name solarzied
            theme={darkMode ? "solarized" : "default"}
            title="Manage Payment Receive"
            columns={columns}
            // These two lines for fixed header and scroll size

            fixedHeader
            fixedHeaderScrollHeight="800px"
            data={data}
            // custom styles, imported above
            customStyles={customStyles}
            pagination
            paginationServer // Enable server-side pagination
            paginationTotalRows={totalRows} // Total rows from backend
            paginationDefaultPage={currentPage} // Current page
            paginationPerPage={rowsPerPage} // Rows per page
            paginationRowsPerPageOptions={[25, 50, 100]} // Rows per page options
            onChangePage={handlePageChange} // Handle page change
            onChangeRowsPerPage={handleRowsPerPageChange} // Handle rows per page change
            selectableRows
            onSelectedRowsChange={handleSelectedRowsChange}
            clearSelectedRows={toggleCleared} // Clear selected rows after update
            onSync={syncPaymentReceivesTable}
            syncing={tableSyncing}
            syncDisabled={getLoading || tableSyncing}
            syncLabel="Sync receives"
          />
        </Card>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="payment_receive_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
};
export default PaymentReceiveIndex;
