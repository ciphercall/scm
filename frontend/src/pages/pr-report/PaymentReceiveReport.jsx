import React, { useEffect, useMemo, useState } from "react";
import Card from "@/components/ui/Card";
import Button from "@/components/ui/Button";
import Select from "@/components/ui/Select";
import Flatpickr from "react-flatpickr";
import ReactSelect from "react-select";
import Loading from "@/components/Loading";
import { useSelector, useDispatch } from "react-redux";
import { handleSidebarCollapsed } from "@/store/layout";
import dayjs from "dayjs";
import PaymentReceiveReportService from "@/services/PaymentReceiveReportService";
import CompanyService from "@/services/CompanyService";
import DealerService from "@/services/DealerService";
import BankListService from "@/services/BankListService";
import PaymentTypeService from "@/services/PaymentTypeService";
import { FiRotateCw } from "react-icons/fi";
import Renderer from "@/components/ui/authorization/Renderer";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";
import { showInfoToast } from "@/utils/sweetAlertToast";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";

const PaymentReceiveReport = () => {
  const DEFAULT_PER_PAGE = 25;
  const user = useSelector((state) => state.auth.user);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canPrint = authorizationService.canRender([permissions.prReport.print], user?.permissions || []);
  const printView = useDocumentPrintView("payment_receive_report_summary_report", { canPrint });
  const [prinfos, setPaymentReceiveInfos] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [dealers, setDealers] = useState([]);
  const [banks, setBanks] = useState([]);
  const [paymentfors, setPaymentFors] = useState([]);

  const [filterCompany, setFilterCompany] = useState(null);
  const [filterRecType, setFilterRecType] = useState("");
  const [filterDealer, setFilterDealer] = useState(null);
  const [filterPaymentFor, setFilterPaymentFor] = useState(null);
  const [filterBank, setFilterBank] = useState(null);
  const [filterStatus, setFilterStatus] = useState("");
  const [start, setStart] = useState(null);
  const [end, setEnd] = useState(dayjs());
  const [getLoading, setGetLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState(DEFAULT_PER_PAGE);
  const [totalRows, setTotalRows] = useState(0);
  const [lastPage, setLastPage] = useState(1);

  const dispatch = useDispatch();
  const { darkMode } = useSelector((state) => state.layout);

  useEffect(() => {
    getSupplements();
    dispatch(handleSidebarCollapsed(true));
    return () => dispatch(handleSidebarCollapsed(false));
  }, []);

  const getSupplements = async () => {
    try {
      const comData = await new CompanyService().getAll();
      const dealData = await new DealerService().getDealList();
      const bankData = await new BankListService().getBankList();
      const payData = await new PaymentTypeService().getAll();

      setCompanies(comData.map((c) => ({ label: c.nameEn, value: c.id })));
      setDealers(
        dealData.map((d) => ({
          label: `${d.tradeName} (${d.dealerCode})`,
          value: d.id,
        })),
      );
      setBanks(bankData.map((b) => ({ label: b.bankName, value: b.id })));
      setPaymentFors(payData.map((p) => ({ label: p.name, value: p.id })));
    } catch (err) {
      console.log(err);
    }
  };

  const getAll = async ({ nextPage = 1, nextPerPage = perPage } = {}) => {
    setGetLoading(true);
    try {
      const startFormatted = start ? dayjs(start).format("YYYY-MM-DD") : "";
      const endFormatted = end ? dayjs(end).format("YYYY-MM-DD") : "";

      const res = await new PaymentReceiveReportService().getReport({
        companyId: filterCompany?.value,
        recType: filterRecType,
        chartOfHeadId: filterDealer?.value,
        paymentFor: filterPaymentFor?.value,
        paymentType: filterBank?.value,
        status: filterStatus,
        startDate: startFormatted,
        endDate: endFormatted,
        page: nextPage,
        limit: nextPerPage,
      });

      setPaymentReceiveInfos(res.data || []);
      setCurrentPage(res.meta?.currentPage || nextPage);
      setPerPage(res.meta?.perPage || nextPerPage);
      setTotalRows(resolveServerPaginationTotal({ meta: res.meta, summary: res.summary, items: res.items ?? res.data ?? [] }));
      setLastPage(res.meta?.lastPage || 1);
    } catch (err) {
      console.error("API fetch failed:", err);
    } finally {
      setGetLoading(false);
    }
  };

  const handleResetFilters = () => {
    setFilterCompany(null);
    setFilterRecType("");
    setFilterDealer(null);
    setFilterPaymentFor(null);
    setFilterBank(null);
    setFilterStatus("");
    setStart(null);
    setEnd(dayjs());
    setPaymentReceiveInfos([]);
    setHasSearched(false);
    setCurrentPage(1);
    setPerPage(DEFAULT_PER_PAGE);
    setTotalRows(0);
    setLastPage(1);
  };

  const handlePageChange = (nextPage) => {
    if (!hasSearched || getLoading) {
      return;
    }

    getAll({ nextPage, nextPerPage: perPage });
  };

  return (
    <div className="p-4">
      <h4 className="mb-4 text-lg font-bold">Search Payment Receive Report</h4>

      <div className="my-4 grid grid-cols-1 gap-2 rounded-xl border-[1px] border-primary-500 p-4 shadow-neutral-400 md:grid-cols-4">
        <div className="z-30">
          <label className="form-label">Company</label>
          <ReactSelect
            className="react-select"
            classNamePrefix="select"
            options={companies}
            value={filterCompany}
            onChange={setFilterCompany}
            isClearable
          />
        </div>
        <Select
          label="RecType"
          value={filterRecType}
          onChange={(e) => setFilterRecType(e.target.value)}
          options={[
            { label: "Dealer", value: 1 },
            { label: "Employee", value: 2 },
            { label: "VendorFrom", value: 3 },
          ]}
          isClearable={true}
        />
        <div className="z-10">
          <label className="form-label">Dealer</label>
          <ReactSelect
            className="react-select"
            classNamePrefix="select"
            options={dealers}
            value={filterDealer}
            onChange={setFilterDealer}
            isClearable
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
            isClearable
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
            isClearable
          />
        </div>
        <Select
          label="Status"
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          options={[
            { label: "Pending", value: 0 },
            { label: "Approved", value: 1 },
            { label: "Rejected", value: 2 },
          ]}
          isClearable={true}
        />
        <div>
          <label className="form-label">Start date</label>
          <Flatpickr
            value={start}
            className="form-control py-2"
            onChange={(date) => setStart(date[0])}
            options={{ dateFormat: "d/m/Y" }}
          />
        </div>
        <div>
          <label className="form-label">End date</label>
          <Flatpickr
            value={end}
            className="form-control py-2"
            onChange={(date) => setEnd(date[0])}
            options={{ dateFormat: "d/m/Y" }}
          />
        </div>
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
              const isAnyFilterSelected =
                filterDealer?.value ||
                filterRecType !== "" ||
                filterCompany?.value ||
                filterPaymentFor?.value ||
                filterBank?.value ||
                filterStatus !== "" ||
                start;

              if (!isAnyFilterSelected) {
                void showInfoToast(
                  "Please select at least one filter before searching.",
                );
                return;
              }

              setHasSearched(true);
              getAll({ nextPage: 1, nextPerPage: perPage });
            }}
          >
            Search
          </Button>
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
        <Renderer permissions={[permissions.prReport.print]}>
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
      </div>

      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="payment_receive_report_summary_report"
          rows={prinfos}
          printRecord={printView.generatedPrintRecord}
          loading={printView.printLoading}
          fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
          onGenerateBarcode={() =>
            printView.generateSummaryBarcode(prinfos, {
              orientation: printView.printOrientation,
            })
          }
        />
      ) : (
        <>
          {getLoading && <Loading />}

          {hasSearched && (
            <div className="mt-6 overflow-x-auto">
          <table className="w-full border text-sm">
            <thead>
              <tr>
                <th className="border p-2">#</th>
                <th className="border p-2">Voucher No</th>
                <th className="border p-2">Company</th>
                <th className="border p-2">Payment For</th>
                <th className="border p-2">Chart Head Name</th>
                <th className="border p-2">Rec Date</th>
                <th className="border p-2">Bank</th>
                <th className="border p-2">Amount</th>
                <th className="border p-2">Transaction</th>
                <th className="border p-2">Check Info</th>
                <th className="border p-2">Note</th>
              </tr>
            </thead>
            <tbody>
              {prinfos.length === 0 ? (
                <tr>
                  <td colSpan="11" className="p-4 text-center">
                    No data found
                  </td>
                </tr>
              ) : (
                prinfos.map((item, index) => (
                  <tr key={item.id} className="text-center">
                    <td className="border p-2">
                      {(currentPage - 1) * perPage + index + 1}
                    </td>
                    <td className="border p-2">{printView.renderIdentifierButton({ ...item, code: item.voucherNo })}</td>
                    <td className="border p-2">{item.companyname}</td>
                    <td className="border p-2">{item.paymentforname}</td>
                    <td className="border p-2">{item.chartofheadname}</td>
                    <td className="border p-2">
                      {dayjs(item.recDate).format("DD/MM/YYYY")}
                    </td>
                    <td className="border p-2">{item.bankname}</td>
                    <td className="border p-2">{item.amount}</td>
                    <td className="border p-2">
                      <div>
                        <strong>TRX ID:</strong> {item.trxId || "-"}
                      </div>
                      <div>
                        <strong>Ref:</strong> {item.ref || "-"}
                      </div>
                    </td>
                    <td className="border p-2">
                      <div>
                        <strong>Ch No:</strong> {item.checkNo || "-"}
                      </div>
                      <div>
                        <strong>Ch D:</strong> {item.checkDate || "-"}
                      </div>
                    </td>
                    <td className="border p-2">{item.note}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
              {totalRows > 0 && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                  <span>
                    Showing {prinfos.length} of {totalRows} rows
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      text="Previous"
                      className="btn-sm bg-slate-200 text-slate-900"
                      disabled={getLoading || currentPage <= 1}
                      onClick={() => handlePageChange(currentPage - 1)}
                    />
                    <span>
                      Page {currentPage} of {lastPage}
                    </span>
                    <Button
                      text="Next"
                      className="btn-sm bg-slate-200 text-slate-900"
                      disabled={getLoading || currentPage >= lastPage}
                      onClick={() => handlePageChange(currentPage + 1)}
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="payment_receive_report_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
};

export default PaymentReceiveReport;
