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
import Button from "@/components/ui/Button";
import Loading from "@/components/Loading";
import Alert from "@/components/ui/Alert";
import Select2 from "react-select";
import Checkbox from "@/components/ui/Checkbox";

import { toast } from "react-toastify";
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
import { FiRotateCw } from "react-icons/fi";

// Services
import BankListService from "@/services/BankListService";
import CompanyService from "@/services/CompanyService";

// specific components
import UpdateBankListModal from "@/components/encaps/banklists/UpdateBankListModal";
import DeleteBankListDialog from "@/components/encaps/banklists/DeleteBankListDialog";
import BankListDetails from "@/components/encaps/banklists/BankListDetails";
import UpdateBankListStatus from "@/components/encaps/banklists/UpdateBankListStatus";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";
import Renderer from "@/components/ui/authorization/Renderer";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";

// Redux
import { handleSidebarCollapsed } from "@/store/layout";
import { useDispatch } from "react-redux";
import { getErrorMessage } from "@/lib/errorEnvelope";

const BankListIndex = () => {
  const DEFAULT_PER_PAGE = 25;
  const user = useSelector((state) => state.auth.user);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canPrint = authorizationService.canRender([permissions.bankList.print], user?.permissions || []);
  const printView = useDocumentPrintView("bank_list_summary_report", { canPrint });

  // Columns for showing data
  const COLUMNS = [
    {
      name: "Bank Code",
      selector: (row) => row?.shortName || row?.accountNo || row?.id,
      cell: (row) => printView.renderIdentifierButton(row),
      sortable: true,
      width: "7rem",
    },
    {
      name: "Company",
      selector: (row) => row?.company,
      sortable: true,
      wrap: true,
      width: "9rem",
    },
    {
      name: "Bank Info",
      cell: (row) => (
        <div>
          <span className="font-bold">{row?.shortName || "N/A"}</span>
          <br />
          <span className="">{row?.bankName}</span>
          <br />

          <span className="">({row?.accountNo})</span>
        </div>
      ),
      sortable: true,
      wrap: true,
      width: "9rem",
    },
    // {
    //   name: 'Opening Balance',
    //   selector: (row) => row?.openingBalance,
    //   sortable: true,
    //   wrap: true,
    //   width: '9.5rem',
    // },
    {
      name: "Balance",
      selector: (row) => row?.partyCurrentBalance,
      sortable: true,
      wrap: true,
      width: "9.5rem",
    },
    {
      name: "Account Type",
      selector: (row) => row?.bankaAccountType,
      sortable: true,
      wrap: true,
      width: "9.5rem",
    },
    {
      name: "Branch",
      selector: (row) => row?.bankBranch || "N/A",
      sortable: true,
      wrap: true,
    },
    {
      name: "Account Holder",
      selector: (row) => row?.accountHolder,
      sortable: true,
      wrap: true,
      width: "10rem",
    },
    {
      name: "Routing No",
      selector: (row) => row?.routingNo || "N/A",
      sortable: true,
      wrap: true,
      width: "8rem",
    },

    {
      name: "Is Cash",
      selector: (row) => row.isCash,
      sortable: true,
      wrap: true,
      width: "9.5rem",
      cell: (row) => (
        <>
          <span>
            {row.isCash?.toLowerCase() === "yes" ? "Cash" : "Not Cash"}
          </span>
        </>
      ),
    },
    {
      name: "Is Mobile Banking",
      selector: (row) => row.isMobileBanking,
      sortable: true,
      wrap: true,
      width: "9.5rem",
      cell: (row) => (
        <>
          <span>
            {row.isMobileBanking?.toLowerCase() === "yes"
              ? "MobileBanking"
              : "Not MobileBanking"}
          </span>
        </>
      ),
    },
    {
      name: "Phone",
      selector: (row) => row?.contactNo,
      sortable: true,
      wrap: true,
    },
    {
      name: "Address",
      selector: (row) => row?.bankAddress || "N/A",
      sortable: true,
      wrap: true,
    },
    {
      name: "Note",
      selector: (row) => row?.note,
      sortable: true,
      wrap: true,
    },
    {
      name: "Status",
      selector: (row) => row?.status,
      cell: (row) => {
        //  banklist details
        const [details, setDetails] = useState(null);

        // Get details
        async function getOne(id) {
          try {
            const data = await new BankListService().getOne(id);
            setDetails(data);
          } catch (err) {
            console.log(err);
          }
        }

        return (
          <Renderer
            permissions={[permissions.bankList.approved]}
            status={row?.status?.status}
          >
            <UpdateBankListStatus
              onOpen={() => getOne(row?.status?.id)}
              label={row?.status?.status}
              details={details}
              onSuccess={getAll}
            />
          </Renderer>
        );
      },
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
            const data = await new BankListService().getOne(id);
            setDetails(data);
          } catch (err) {
            console.log(err);
          }
        }

        // EffectModal is for showing details
        return (
          <div className="flex space-x-3 rtl:space-x-reverse">
            <Renderer permissions={[permissions.bankList.read]}>
              <EffectModal
                title="Bank List Details"
                label="Details"
                className="max-w-4xl"
                labelClass="btn-success"
                onOpen={() => getOne(id)}
              >
                <BankListDetails details={details} />
              </EffectModal>
            </Renderer>
            <Renderer permissions={[permissions.bankList.update]}>
              <UpdateBankListModal
                onOpen={() => getOne(id)}
                details={details}
                onSuccess={getAll}
              />
            </Renderer>
            <Renderer permissions={[permissions.bankList.delete]}>
              <DeleteBankListDialog id={id} onSuccess={getAll} name={""} />
            </Renderer>
          </div>
        );
      },
    },
  ]?.map((item) => ({ ...item, center: true }));

  const columns = useMemo(() => COLUMNS, []);

  // banklist list
  const [banklists, setBankLists] = useState([]);

  console.log("banklists", banklists);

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

  async function getAll(
    filterBankName,
    filterBankBranch,
    filterAccountType,
    filterAccountNo,
    filterStatus,
    page = 1,
    limit = perPage,
  ) {
    setGetLoading(true);
    try {
      const response = await new BankListService().getPage(
        filterBankName,
        filterBankBranch,
        filterAccountType,
        filterAccountNo,
        filterStatus,
        page,
        limit,
      );
      setBankLists(response.data);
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

  const syncBankListLookups = async () => {
    setLookupSyncing(true);
    try {
      await getSupplements();
    } finally {
      setLookupSyncing(false);
    }
  };

  const syncBankListsTable = async () => {
    setTableSyncing(true);
    try {
      await getAll(
        filterBankName,
        filterBankBranch,
        filterAccountType,
        filterAccountNo,
        filterStatus,
        currentPage,
        perPage,
      );
    } finally {
      setTableSyncing(false);
    }
  };

  const data = useMemo(
    () =>
      banklists?.map((bank) => ({
        ...bank,
        company: bank?.company?.nameEn,
        action: bank?.id,
        status: {
          id: bank?.id,
          status: bank?.status,
        },
      })),
    [banklists],
  );

  // Form state
  const [bankName, setBankName] = useState("");
  const [bankBranch, setBankBranch] = useState("");
  const [accountHolder, setAccountHolder] = useState("");
  const [accountNo, setAccountNo] = useState("");
  const [routingNo, setRoutingNo] = useState("");
  const [isMobileBanking, setIsMobileBanking] = useState(false);
  const [isCash, setIsCash] = useState(false);
  const [contactNo, setContactNo] = useState("");
  const [bankAddress, setBankAddress] = useState("");
  const [openingBalance, setOpeningBalance] = useState("");
  const [bankaAccountType, setBankaAccountType] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [shortName, setShortName] = useState("");
  const [crBy, setCrBy] = useState("");
  const [note, setNote] = useState("");
  const [status, setStatus] = useState("");

  // Filtering state
  const [filterBankName, setFilterBankName] = useState("");
  const [filterBankBranch, setFilterBankBranch] = useState("");
  const [filterAccountType, setFilterAccountType] = useState("");
  const [filterAccountNo, setFilterAccountNo] = useState("");
  const [filterStatus, setFilterStatus] = useState("");

  const fetchBankListsWithCurrentFilters = (page = currentPage, limit = perPage) => getAll(
    filterBankName,
    filterBankBranch,
    filterAccountType,
    filterAccountNo,
    filterStatus,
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

  async function handleCreate(e) {
    e.preventDefault();

    setLoading(true);
    try {
      setSuccess("");
      setError("");
      setValMsgs({});

      const payload = new FormData();
      payload.append("bankName", bankName);
      payload.append("bankBranch", bankBranch);
      payload.append("accountHolder", accountHolder);
      payload.append("accountNo", accountNo);
      payload.append("routingNo", routingNo);
      payload.append("isMobileBanking", isMobileBanking ? "Yes" : "No");
      payload.append("isCash", isCash ? "Yes" : "No");
      payload.append("contactNo", contactNo);
      payload.append("bankAddress", bankAddress);
      payload.append("openingBalance", openingBalance);
      payload.append("bankaAccountType", bankaAccountType);
      payload.append("companyId", companyId);
      payload.append("shortName", shortName);
      payload.append("crBy", crBy);
      payload.append("note", note);
      payload.append("status", status);

      if (!isMobileBanking) {
        payload.append("bankBranch", bankBranch);
        payload.append("routingNo", routingNo);
        payload.append("bankAddress", bankAddress);
        payload.append("shortName", shortName);
      }

      await new BankListService().create(payload);

      const msg = "Bank List added!";
      setSuccess(msg);
      await getAll(undefined, undefined, undefined, undefined, undefined, 1, perPage);
      setShowCreateModal(false);
      toast.success(msg);

      setBankName("");
      setBankBranch("");
      setAccountHolder("");
      setAccountNo("");
      setRoutingNo("");
      setIsMobileBanking(false);
      setContactNo("");
      setBankAddress("");
      setOpeningBalance("");
      setBankaAccountType("");
      setCompanyId("");
      setShortName("");
      setCrBy("");
      setNote("");
      setStatus("");
    } catch (err) {
      console.log(err);
      setError(getErrorMessage(err, "Could not save your changes. Check the highlighted fields and try again."));
      setValMsgs(err?.response?.data?.errors);
    }
    setLoading(false);
  }

  const handleResetFilters = () => {
    // Clear all filter states
    setFilterBankName("");
    setFilterBankBranch("");
    setFilterAccountType("");
    setFilterAccountNo("");
    setFilterStatus("");
    getAll("", "", "", "", "", 1, perPage);
  };

  return (
    <div className="min-w-0 w-full space-y-4">
      <h4>Search Bank List</h4>
      <div className="my-4 grid grid-cols-1 gap-3 rounded-xl border-[1px] border-primary-500 p-4 shadow-neutral-400 md:grid-cols-2 xl:grid-cols-5">
        <Textinput
          label="Bank Name"
          type="text"
          placeholder={"Bank Name"}
          value={filterBankName}
          onChange={(e) => setFilterBankName(e.target.value)}
        />
        <Textinput
          label="Bank Branch"
          type="text"
          placeholder={"Bank Branch"}
          value={filterBankBranch}
          onChange={(e) => setFilterBankBranch(e.target.value)}
        />
        <Select
          label="Account Type"
          value={filterAccountType}
          onChange={(e) => setFilterAccountType(e.target.value)}
          options={[
            {
              label: "Cash",
              value: "Cash",
            },
            { label: "Mobile Banking", value: "Mobile Banking" },
            {
              label: "Current Account",
              value: "Current Account",
            },
            { label: "Savings Account", value: "Savings Account" },
            { label: "Loan Account", value: "Loan Account" },
          ]}
        />
        <Textinput
          label="Account Number"
          type="text"
          placeholder={"Account Number"}
          value={filterAccountNo}
          onChange={(e) => setFilterAccountNo(e.target.value)}
        />
        <Select
          label={"Status"}
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          options={[
            { label: "Active", value: "active" },
            { label: "Inactive", value: "inactive" },
          ]}
          className=""
        />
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
            onClick={() => fetchBankListsWithCurrentFilters(1, perPage)}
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
          onClick={syncBankListLookups}
          syncing={lookupSyncing}
          disabled={lookupSyncing}
          label="Sync bank-list lookups"
        />
        <Renderer permissions={[permissions.bankList.print]}>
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
        <Renderer permissions={[permissions.bankList.create]}>
          <Modal
            title="Add Bank List"
            label="Add Bank List"
            className="max-w-5xl"
            themeClass="bg-primary-500"
            activeModal={showCreateModal}
            setActiveModal={() => setShowCreateModal(true)}
            onClose={() => setShowCreateModal(false)}
          >
            <form
              className="text-base text-slate-600 dark:text-slate-300"
              onSubmit={handleCreate}
            >
              <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
                <Select
                  className="whitespace-nowrap text-xs"
                  classNamePrefix="select"
                  label="Company"
                  placeholder="Company"
                  options={companies}
                  value={companyId}
                  onChange={(e) => setCompanyId(e.target.value)}
                  required
                />
                <div className="flex flex-col gap-1">
                  <Checkbox
                    label="Is Mobile Banking"
                    type="checkbox"
                    value={isMobileBanking}
                    onChange={() => setIsMobileBanking(!isMobileBanking)}
                    activeClass="outline-1 outline-primary-500 bg-primary-500"
                  />
                  <Checkbox
                    label="Is Cash"
                    type="checkbox"
                    value={isCash}
                    onChange={() => setIsCash(!isCash)}
                    activeClass="outline-1 outline-primary-500 bg-primary-500"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="">
                  <Textinput
                    label="Bank/MBank Name"
                    placeholder="Enter Bank/MBank Name"
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    required
                  />
                  <Select
                    label="Account Type"
                    placeholder="Account Type"
                    options={[
                      {
                        label: "Cash",
                        value: "Cash",
                      },
                      { label: "Mobile Banking", value: "Mobile Banking" },
                      {
                        label: "Current Account",
                        value: "Current Account",
                      },
                      { label: "Savings Account", value: "Savings Account" },
                      { label: "Loan Account", value: "Loan Account" },
                    ]}
                    value={bankaAccountType}
                    onChange={(e) => setBankaAccountType(e.target.value)}
                  />
                  <Textinput
                    label="Opening Balance"
                    placeholder="Enter Opening Balance"
                    type="text"
                    value={openingBalance}
                    onChange={(e) => setOpeningBalance(e.target.value)}
                  />
                  {!isMobileBanking && (
                    <>
                      <Textinput
                        label="Bank Short Name "
                        placeholder="Enter Bank Short Name"
                        type="text"
                        value={shortName}
                        onChange={(e) => setShortName(e.target.value)}
                        // required
                      />
                      <Textinput
                        label="Bank Branch"
                        placeholder="Enter Bank Branch"
                        type="text"
                        value={bankBranch}
                        onChange={(e) => setBankBranch(e.target.value)}
                        //required
                      />
                      <Textinput
                        label="Bank Address"
                        placeholder="Enter Bank Address"
                        type="text"
                        value={bankAddress}
                        onChange={(e) => setBankAddress(e.target.value)}
                        // required
                      />
                      <Textinput
                        label="Routing No"
                        placeholder="Enter Routing No"
                        type="text"
                        value={routingNo}
                        onChange={(e) => setRoutingNo(e.target.value)}
                        // required
                      />
                    </>
                  )}
                </div>
                <div className="">
                  <Textinput
                    label="Account Holder"
                    placeholder="Enter Account Holder"
                    type="text"
                    value={accountHolder}
                    onChange={(e) => setAccountHolder(e.target.value)}
                    required
                  />
                  <Textinput
                    label="Account/Mobile No"
                    placeholder="Enter Account No"
                    type="text"
                    value={accountNo}
                    onChange={(e) => setAccountNo(e.target.value)}
                    required
                  />

                  <Textinput
                    label="Contact No"
                    placeholder="Enter Contact No"
                    type="text"
                    value={contactNo}
                    onChange={(e) => setContactNo(e.target.value)}
                    required
                  />
                  <Textarea
                    label="Note"
                    placeholder="Note Details here"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </div>
              </div>
              {success ? (
                <Alert label={success} className="alert-success my-2" />
              ) : null}
              {error ? (
                <Alert label={error} className="alert-danger my-2" />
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
      </div>
      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="bank_list_summary_report"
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
          <ExportCSV data={banklists} />

          <div className="overflow-x-auto">
            <DataTable
              tableKey="bank-list-index-v2"
              // Must use the name solarzied
              theme={darkMode ? "solarized" : "default"}
              title="Manage Bank List"
              columns={columns}
              // These two lines for fixed header and scroll size

              fixedHeader
              fixedHeaderScrollHeight="min(800px, 60vh)"
              data={data}
              // custom styles, imported above
              customStyles={customStyles}
              onSync={syncBankListsTable}
              syncing={tableSyncing}
              syncDisabled={getLoading || tableSyncing}
              syncLabel="Sync bank list"
              pagination
              paginationServer
              paginationTotalRows={totalRows}
              paginationRowsPerPageOptions={[25, 50, 75, 100]}
              paginationDefaultPage={currentPage}
              paginationPerPage={perPage}
              onChangePage={(page) => fetchBankListsWithCurrentFilters(page, perPage)}
              onChangeRowsPerPage={(newPerPage, page) => fetchBankListsWithCurrentFilters(page, newPerPage)}
            />
          </div>
        </Card>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="bank_list_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
};
export default BankListIndex;
