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
import CompanyService from "@/services/CompanyService";
import DealerService from "@/services/DealerService";
import BankListService from "@/services/BankListService";
import { FiRotateCw } from "react-icons/fi";

// specific components
import DeletePaymentPayableDialog from "@/components/encaps/payment-payables/DeletePaymentPayableDialog";
import UpdatePaymentPayableStatus from "@/components/encaps/payment-payables/UpdatePaymentPayableStatus";
import { paymentModeMapping } from "@/util/data";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";

import Renderer from "@/components/ui/authorization/Renderer";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";
import dayjs from "dayjs";

//react prime table
import { DataTable } from "primereact/datatable";
import { Column } from "primereact/column";
import { FaEdit, FaEye } from "react-icons/fa";
import { InputText } from "primereact/inputtext";
import useWidth from "@/hooks/useWidth";
// Redux
import { handleSidebarCollapsed } from "@/store/layout";
import { useDispatch } from "react-redux";
import PaymentPayableInfoService from "@/services/PaymentPayableInfoService";
import PaymentTypeService from "@/services/PaymentTypeService";
import { ScmAttributionCell, ScmDataTable, ScmSectionSyncButton } from "@/components/scm";

const PaymentPayableIndex = () => {
  const { width } = useWidth();
  const user = useSelector((state) => state.auth.user);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canPrint = authorizationService.canRender([permissions.ppInfo.print], user?.permissions || []);
  const printView = useDocumentPrintView("payment_payable_summary_report", { canPrint });

  // payment receive info list
  const [ppinfos, setPaymentPayableInfos] = useState([]);

  const [getLoading, setGetLoading] = useState(false);
  const [lookupSyncing, setLookupSyncing] = useState(false);
  const [tableSyncing, setTableSyncing] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [totalRows, setTotalRows] = useState(0);

  const { darkMode } = useSelector((state) => state.layout);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const dispatch = useDispatch();

  //  Call init theme like this
  initTheme();

  // Supplementary form states
  const [companies, setCompanies] = useState([]);
  const [dealers, setDealers] = useState([]);
  const [banks, setBanks] = useState([]);
  const [paymentfors, setPaymentFors] = useState(null);
  const [details, setDetails] = useState(null); // State to store sales order details

  async function getOne(id) {
    try {
      const data = await new PaymentPayableInfoService().getOne(id);
      setDetails(data);
    } catch (err) {
      console.log(err);
    }
  }

  async function getAll(
    filterPrInfoId,
    filterDealer,
    filterBank,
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
      const response = await new PaymentPayableInfoService().getPage(
        filterPrInfoId,
        filterDealer,
        filterBank,
        filterStatus,
        start,
        end,
        page,
        limit,
      );
      setPaymentPayableInfos(response.data);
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
        label: ban?.shortName || ban?.bankName,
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

  const syncPaymentPayableLookups = async () => {
    setLookupSyncing(true);
    try {
      await getSupplements();
    } finally {
      setLookupSyncing(false);
    }
  };

  const syncPaymentPayablesTable = async () => {
    setTableSyncing(true);
    try {
      await getAll(
        filterPpInfoId,
        filterDealer?.value,
        filterBank?.value,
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
      ppinfos?.map((ppi) => ({
        ...ppi,
        company: ppi?.company?.nameEn || "N/A",
        dealer: `${ppi?.dealer?.tradeName || "N/A"} (${
          ppi?.dealer?.dealerCode || "N/A"
        })`,
        bank: `${ppi?.bank?.bankName} (${ppi?.bank?.accountNo})`,
        pFor: ppi?.pFor?.name || "N/A",
        paymentMode: paymentModeMapping[ppi.paymentMode] || "Unknown",
        action: ppi?.id,
        status: {
          id: ppi?.id,
          status: ppi?.status,
        },
      })),
    [ppinfos],
  );

  //Filtering state
  const [filterPpInfoId, setFilterPpInfoId] = useState("");
  const [filterDealer, setFilterDealer] = useState(null);
  const [filterBank, setFilterBank] = useState(null);
  const [filterStatus, setFilterStatus] = useState("");
  const [start, setStart] = useState(null);
  const [end, setEnd] = useState(dayjs());

  const fetchPayablesWithCurrentFilters = (page = currentPage, limit = perPage) => getAll(
    filterPpInfoId,
    filterDealer?.value,
    filterBank?.value,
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

  // const rowExpansionTemplate = (data) => {
  //   return <PaymentPayInvoiceTable rowData={data} />;
  // };

  const handleResetFilters = () => {
    // Clear all filter states
    const defaultEnd = dayjs();
    setFilterPpInfoId("");
    setFilterDealer(null);
    setFilterBank(null);
    setFilterStatus("");
    setStart(null);
    setEnd(defaultEnd);
    getAll("", "", "", "", "", defaultEnd, 1, perPage);
  };

  const columns = [
    {
      name: "Status",
      cell: (row) => (
        <Renderer permissions={[permissions.ppInfo.approved]}>
          <UpdatePaymentPayableStatus
            onOpen={() => {}}
            label={
              row.status.status === 0
                ? "Pending"
                : row.status.status === 1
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
    { name: "Dealer", selector: (row) => row.dealer, sortable: true, wrap: true, grow: 1.1 },
    { name: "Amount", selector: (row) => row.amount, sortable: true, right: true },
    {
      name: "Paid Date",
      selector: (row) => row.paidDate,
      sortable: true,
      cell: (row) =>
        row?.paidDate && dayjs(row.paidDate).isValid()
          ? dayjs(row.paidDate).format("MMMM D, YYYY")
          : "N/A",
    },
    { name: "Paid Type", selector: (row) => row.paidType, sortable: true, wrap: true },
    { name: "Payment Type", selector: (row) => row.bank, sortable: true, wrap: true },
    { name: "Payment Mode", selector: (row) => row.paymentMode, sortable: true, wrap: true },
    { name: "Payment For", selector: (row) => row.pFor, sortable: true, wrap: true },
    { name: "Invoice Type", selector: (row) => row.invoiceType, sortable: true, wrap: true },
    { name: "Transaction No", selector: (row) => row.trxId || "N/A", sortable: true, wrap: true },
    { name: "Ref", selector: (row) => row.ref || "N/A", sortable: true, wrap: true },
    { name: "Check No", selector: (row) => row.checkNo || "N/A", sortable: true, wrap: true },
    {
      name: "Check Date",
      selector: (row) => row.checkDate,
      sortable: true,
      cell: (row) =>
        row?.checkDate && dayjs(row.checkDate).isValid()
          ? dayjs(row.checkDate).format("MMMM D, YYYY")
          : "N/A",
    },
    { name: "Note", selector: (row) => row.note, wrap: true, grow: 1.1 },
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
      ignoreRowClick: true,
      allowOverflow: true,
      button: true,
      cell: (row) => (
        <div className="flex justify-center space-x-2 rtl:space-x-reverse">
          <Renderer permissions={[permissions.ppInfo.read]}>
            <Link to={`/details-pp-info/${row?.action}`}>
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
          <Renderer permissions={[permissions.ppInfo.update]}>
            <Link to={`/update-pp-info/${row?.action}`}>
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
          <Renderer permissions={[permissions.ppInfo.delete]}>
            <DeletePaymentPayableDialog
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
    <div className="min-w-0 w-full">
      <h4>Search Payment Payable Info</h4>
      <div className="my-4 grid grid-cols-1 gap-2 rounded-xl border-[1px] border-primary-500 p-4 shadow-neutral-400 md:grid-cols-6">
        <Textinput
          label="Voucher No"
          type="text"
          placeholder={"Voucher No"}
          value={filterPpInfoId}
          onChange={(e) => setFilterPpInfoId(e.target.value)}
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
          <label className="form-label">Bank</label>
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
            onClick={() => fetchPayablesWithCurrentFilters(1, perPage)}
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
          onClick={syncPaymentPayableLookups}
          syncing={lookupSyncing}
          disabled={lookupSyncing}
          label="Sync payable lookups"
        />
        <Renderer permissions={[permissions.ppInfo.print]}>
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
        <Renderer permissions={[permissions.ppInfo.create]}>
          <Link to="/pp-info-create">
            <Button
              text={"Add Payment Payable"}
              icon={"heroicons:plus"}
              className="btn-sm bg-primary-500"
            />
          </Link>
        </Renderer>
      </div>
      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="payment_payable_summary_report"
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
          <ExportCSV data={ppinfos} />
          <ScmDataTable
            tableKey="payment-payable-index-v2"
            columns={columns}
            data={data}
            fixedHeader
            fixedHeaderScrollHeight="800px"
            onSync={syncPaymentPayablesTable}
            syncing={tableSyncing}
            syncDisabled={getLoading || tableSyncing}
            syncLabel="Sync payables"
            paginationServer
            paginationTotalRows={totalRows}
            paginationDefaultPage={currentPage}
            paginationPerPage={perPage}
            paginationRowsPerPageOptions={[25, 50, 75, 100]}
            onChangePage={(page) => fetchPayablesWithCurrentFilters(page, perPage)}
            onChangeRowsPerPage={(newPerPage, page) => fetchPayablesWithCurrentFilters(page, newPerPage)}
          />
        </Card>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="payment_payable_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
};
export default PaymentPayableIndex;
