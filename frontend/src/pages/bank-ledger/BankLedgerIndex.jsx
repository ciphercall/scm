import React, { useEffect, useMemo, useState } from 'react';
import ReactSelect from 'react-select';
import Flatpickr from 'react-flatpickr';
import dayjs from 'dayjs';
import { toast } from 'react-toastify';
import { useDispatch, useSelector } from 'react-redux';
import { handleSidebarCollapsed } from '@/store/layout';
import Button from '@/components/ui/Button';
import AccountLedgerNameService from '@/services/AccountLedgerNameService';
import BankLedgerService from '@/services/BankLedgerService';
import CompanyService from '@/services/CompanyService';
import AuthorizationService from '@/services/AuthorizationService';
import DocumentPdfViewerPanel from '@/components/printing/DocumentPdfViewerPanel';
import PrintOrientationToggle from '@/components/printing/PrintOrientationToggle';
import DocumentSinglePreviewModal from '@/components/printing/DocumentSinglePreviewModal';
import useDocumentPrintView from '@/hooks/useDocumentPrintView';
import { resolveServerPaginationTotal } from '@/utils/scmPagination';

const BankLedgerIndex = () => {
  const user = useSelector((state) => state.auth.user);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canPrint = authorizationService.canRender(['bankLedger.print'], user?.permissions || []);
  const printView = useDocumentPrintView('bank_ledger_summary_report', { canPrint });
  const [ledgerData, setLedgerData] = useState({
    previousBalance: 0,
    pageOpeningBalance: 0,
    reportData: [],
  });
  const [heads, setHeads] = useState([]);
  const [head, setHead] = useState(null);
  const [fromDate, setStart] = useState(null);
  const [toDate, setEnd] = useState(dayjs());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [company, setCompany] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState(100);
  const [totalRows, setTotalRows] = useState(0);

  const dispatch = useDispatch();

  const ledgerRows = useMemo(() => {
    let runningBalance = Number(ledgerData.pageOpeningBalance ?? ledgerData.previousBalance ?? 0);

    return (ledgerData.reportData || []).map((item) => {
      const debit = Number(item.debit || 0);
      const credit = Number(item.credit || 0);
      runningBalance += debit - credit;

      return {
        ...item,
        debit,
        credit,
        balance: runningBalance,
        code: item.voucherNo || item.bankcode,
      };
    });
  }, [ledgerData.previousBalance, ledgerData.reportData]);

  async function getSupplements() {
    const results = await Promise.allSettled([
      new AccountLedgerNameService().getSelector({ partyType: 'B' }),
      new CompanyService().getSelector(),
    ]);

    const [headRes, comRes] = results;

    if (headRes.status === "fulfilled") {
      setHeads(
        (headRes.value || []).map((ahd) => ({
          label: ahd?.name,
          value: ahd?.id,
        }))
      );
    } else {
      toast.error('Failed to load ChartOfHeads!');
    }

    if (comRes.status === "fulfilled") {
      setCompanies(comRes.value?.map((com) => ({
        label: com.nameEn,
        value: com.id,
      })) || []);
    }
  }

  async function getData(
    selectedHeadId,
    companyId,
    selectedFromDate,
    selectedToDate,
    page = 1,
    limit = perPage
  ) {
    setLoading(true);
    setError(null);
    try {
      const payload = {
        chartOfHeadId: selectedHeadId || null,
        companyId: companyId || null,
        fromDate: selectedFromDate
          ? dayjs(selectedFromDate).format('YYYY-MM-DD')
          : '',
        toDate: dayjs(selectedToDate).format('YYYY-MM-DD'),
        page,
        limit,
      };
      const data = await new BankLedgerService().bankLedgerReport(payload);
      setLedgerData(data);
      setCurrentPage(data.meta?.currentPage || page);
      setPerPage(data.meta?.perPage || limit);
      setTotalRows(resolveServerPaginationTotal({ meta: data.meta, summary: data.summary, items: data.reportData ?? data.items ?? [] }));
    } catch (err) {
      setError('Failed to load ledger data. Please try again.');
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    getSupplements();
    dispatch(handleSidebarCollapsed(true));
    return () => dispatch(handleSidebarCollapsed(false));
  }, [dispatch]);

  const totalPages = Math.max(1, Math.ceil(totalRows / Math.max(1, perPage)));

  const loadCurrentFilters = (page = currentPage, limit = perPage) => getData(
    head?.value,
    company?.value,
    fromDate,
    toDate,
    page,
    limit,
  );

  return (
    <div>
      <h4>Bank Ledger</h4>
      <div className='grid grid-cols-1 md:grid-cols-4 gap-2 rounded-xl p-4 shadow-neutral-400 my-4 border-[1px] border-primary-500'>
        <div>
          <label>Select Chart Of Head</label>
          <ReactSelect
            className='react-select '
            classNamePrefix='select'
            value={head}
            options={heads}
            onChange={setHead}
          />
        </div>
        <div>
          <label>Select Company</label>
          <ReactSelect
            className='react-select '
            classNamePrefix='select'
            value={company}
            options={companies}
            onChange={setCompany}
            isClearable
          />
        </div>
        <div>
          <label>From Date</label>
          <Flatpickr
            value={fromDate}
            className='form-control py-2'
            onChange={(date) => setStart(date)}
          />
        </div>
        <div>
          <label>To Date</label>
          <Flatpickr
            value={toDate}
            className='form-control py-2'
            onChange={(date) => setEnd(date)}
          />
        </div>
        <div className='flex items-end'>
          <Button
            className='btn btn-primary btn-sm'
            isLoading={loading}
            onClick={() =>
              loadCurrentFilters(1, perPage)
            }
          >
            Load Data
          </Button>
        </div>
      </div>
      {/*  */}
      <div className='flex justify-end my-2 gap-2 items-center'>
        {printView.showPrintView ? (
          <PrintOrientationToggle
            value={printView.printOrientation}
            onChange={printView.setPrintOrientation}
            className=""
          />
        ) : null}
        {canPrint && (
          <Button
            text={printView.showPrintView ? 'Back to Table' : 'Print Bank Ledger'}
            icon={printView.showPrintView ? 'heroicons:table-cells' : 'heroicons:printer'}
            className='bg-success-500 btn-sm'
            textColor='text-black'
            onClick={printView.toggleSummaryView}
          />
        )}
      </div>

      {/*  */}
      {error && <p className='text-red-500'>{error}</p>}
      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType='bank_ledger_summary_report'
          rows={ledgerRows}
          printRecord={printView.generatedPrintRecord}
          loading={printView.printLoading}
          fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
          onGenerateBarcode={() =>
            printView.generateSummaryBarcode(ledgerRows, {
              orientation: printView.printOrientation,
            })
          }
        />
      ) : (
        <>
      <h6>Previous Balance: {ledgerData.previousBalance}</h6>
      <br />
      <div>
        {ledgerRows.length > 0 ? (
          <table className='table-auto w-full border-collapse border border-gray-300'>
            <thead>
              <tr className=''>
                <th className='border border-gray-300 p-2'>SN</th>
                <th className='border border-gray-300 p-2'>Bank Code</th>
                <th className='border border-gray-300 p-2'>Bank</th>
                <th className='border border-gray-300 p-2'>Company</th>
                <th className='border border-gray-300 p-2'>Voucher No</th>
                <th className='border border-gray-300 p-2'>Voucher Type</th>
                <th className='border border-gray-300 p-2'>Voucher Date</th>
                <th className='border border-gray-300 p-2'>Debit</th>
                <th className='border border-gray-300 p-2'>Credit</th>
                <th className='border border-gray-300 p-2'>Balance</th>
                <th className='border border-gray-300 p-2'>Note</th>
                {/* <th className='border border-gray-300 p-2'>Status</th> */}
              </tr>
            </thead>
            <tbody>
              {(() => {
                let runningBalance = Number(ledgerData.pageOpeningBalance ?? ledgerData.previousBalance);
                let totalDebit = 0;
                let totalCredit = 0;

                const isDarkMode =
                  document.documentElement.classList.contains('dark');

                const rows = [];

                // Add BF row at the top
                rows.push(
                  <tr
                    key='bf-initial'
                    className={`font-bold text-black${
                      isDarkMode
                        ? 'bg-gray-700 text-black'
                        : 'bg-blue-100 text-black'
                    }`}
                  >
                    <td
                      className='border border-gray-300 p-2 text-center'
                      colSpan='7'
                    >
                      BF
                    </td>
                    <td className='border border-gray-300 p-2 text-center'>
                      0
                    </td>
                    <td className='border border-gray-300 p-2 text-center'>
                      0
                    </td>
                    <td className='border border-gray-300 p-2 text-center text-blue-600'>
                      {runningBalance.toLocaleString()}
                    </td>
                    <td colSpan='2' className='border border-gray-300 p-2'></td>
                  </tr>
                );

                // Process each transaction row
                ledgerRows.forEach((item, index) => {
                  const debit = Number(item.debit) || 0;
                  const credit = Number(item.credit) || 0;

                  // Update running balance
                  runningBalance += debit - credit;

                  // Accumulate totals
                  totalDebit += debit;
                  totalCredit += credit;

                  rows.push(
                    <tr key={item.id}>
                      <td className='border border-gray-300 p-2 text-center'>
                        {index + 1}
                      </td>
                      <td className='border border-gray-300 p-2 text-center'>
                        {item.bankcode}
                      </td>
                      <td className='border border-gray-300 p-2 text-center'>
                        {item.bankname}
                      </td>
                      <td className='border border-gray-300 p-2 text-center'>
                        {item.companyname}
                      </td>

                      <td className='border border-gray-300 p-2 text-center text-blue-600'>
                        {printView.renderIdentifierButton({ ...item, code: item.voucherNo || item.bankcode })}
                      </td>
                      <td className='border border-gray-300 p-2 text-center'>
                        {item.voucherType}
                      </td>
                      <td className='border border-gray-300 p-2 text-center'>
                        {item.voucherDate}
                      </td>
                      <td className='border border-gray-300 p-2 text-center'>
                        {debit}
                      </td>
                      <td className='border border-gray-300 p-2 text-center'>
                        {credit}
                      </td>
                      <td className='border border-gray-300 p-2 text-center text-blue-600'>
                        {runningBalance.toLocaleString()}
                      </td>
                      <td className='border border-gray-300 p-2 text-center'>
                        {item.note}
                      </td>
                      {/* <td className="border border-gray-300 p-2">{item.status}</td> */}
                    </tr>
                  );
                });

                // Add Total row at the bottom
                rows.push(
                  <tr
                    key='total'
                    className={`font-bold text-black${
                      isDarkMode ? 'bg-gray-800 text-gray-300' : 'bg-gray-200'
                    }`}
                  >
                    <td
                      colSpan='7'
                      className='border border-gray-300 p-2 text-right'
                    >
                      Total
                    </td>
                    <td className='border border-gray-300 p-2 text-center'>
                      {totalDebit}
                    </td>
                    <td className='border border-gray-300 p-2 text-center'>
                      {totalCredit}
                    </td>
                    <td className='border border-gray-300 p-2 text-center'>
                      {runningBalance}
                    </td>
                    <td colSpan='2' className='border border-gray-300 p-2'></td>
                  </tr>
                );

                return rows;
              })()}
            </tbody>
          </table>
        ) : (
          <p>No data available.</p>
        )}
      </div>
      <div className='mt-3 flex flex-wrap items-center justify-end gap-2'>
        <span className='text-sm text-slate-500'>
          Page {currentPage} of {totalPages} ({totalRows} rows)
        </span>
        <select
          className='form-control w-auto py-1'
          value={perPage}
          onChange={(event) => loadCurrentFilters(1, Number(event.target.value))}
          disabled={loading}
        >
          {[100, 250, 500, 1000].map((size) => (
            <option key={size} value={size}>{size}</option>
          ))}
        </select>
        <Button
          className='btn btn-outline-primary btn-sm'
          disabled={loading || currentPage <= 1}
          onClick={() => loadCurrentFilters(currentPage - 1, perPage)}
        >
          Previous
        </Button>
        <Button
          className='btn btn-outline-primary btn-sm'
          disabled={loading || currentPage >= totalPages}
          onClick={() => loadCurrentFilters(currentPage + 1, perPage)}
        >
          Next
        </Button>
      </div>
        </>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType='bank_ledger_summary_report'
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
};

export default BankLedgerIndex;
