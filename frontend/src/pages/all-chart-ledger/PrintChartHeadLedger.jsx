import { useState, useEffect } from "react";
import Card from "@/components/ui/Card";
import Th from "@/components/ui/print-table/Th";
import Td from "@/components/ui/print-table/Td";
// Services
import CompanyLedgerService from "@/services/CompanyLedgerService";

import { Link, useSearchParams } from "react-router-dom";
import Button from "@/components/ui/Button";
import LetterHead from "@/components/encaps/print/LetterHead";
import Signature from "@/components/ui/Signature";
import dayjs from "dayjs";
import DealerLedgerService from "@/services/DealerLedgerService";

const PrintChartHeadLedger = () => {
  // Company ledger list
  const [searchParams] = useSearchParams();
  const [trackList, setTrackList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [ledgerData, setLedgerData] = useState({
    previousBalance: 0,
    pageOpeningBalance: 0,
    reportData: [],
  });

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        const chartOfHeadId = searchParams.get("selectedHeadId");
        const fromDate = searchParams.get("fromDate");
        const toDate = searchParams.get("toDate");

        const payload = {
          chartOfHeadId: chartOfHeadId || null,
          fromDate: fromDate,
          toDate: toDate,
          page: 1,
          limit: 1000,
          forPrint: true,
        };

        const data = await new DealerLedgerService().chartOfHeadLedgerReport(
          payload,
        );

        setLedgerData({
          previousBalance: data?.previousBalance || 0,
          pageOpeningBalance: data?.pageOpeningBalance || data?.previousBalance || 0,
          reportData: data?.reportData || [],
        });
      } catch (err) {
        console.log("Error fetching data:", err);
      }
      setLoading(false);
    };

    fetchData();
  }, [searchParams]);

  return (
    // <div>
    <div className="print-black">
      {/* Inline CSS for print-Specific Styles */}
      <style>
        {`
        /* Print-specific styles */
        @media print {
          body {
            color: black !important;
            background: white !important;
          }
          .print-black {
            color: black !important;
          }
          table, th, td {
            color: black !important;
            border-color: black !important;
          }
        }
      `}
      </style>

      <LetterHead />

      <div className="flex gap-4 print:hidden">
        <Button
          onClick={() => print()}
          text={"print"}
          icon={"heroicons:printer"}
          className="btn-sm bg-success-600"
          textColor="text-black"
        />
        <Link to="/all-chart-ledgers">
          <Button
            text={"Go Back"}
            icon={"heroicons:arrow-left"}
            className="btn-sm bg-primary-600"
            textColor="text-black"
          />
        </Link>
      </div>
      <br />
      <h5 className="print-black text-center"> ChartOfHead Ledger</h5>
      <br />
      <div>
        {ledgerData?.reportData?.length > 0 ? (
          <table className="w-full table-auto border-collapse border border-gray-300">
            <thead>
              <tr className="">
                <th className="border border-gray-300 p-2">SN</th>
                <th className="border border-gray-300 p-2">ID</th>
                <th className="border border-gray-300 p-2">Company</th>
                <th className="border border-gray-300 p-2">D/B Name</th>
                <th className="border border-gray-300 p-2">Voucher No</th>
                <th className="border border-gray-300 p-2">Voucher Type</th>
                <th className="border border-gray-300 p-2">Voucher Date</th>
                <th className="border border-gray-300 p-2">Debit</th>
                <th className="border border-gray-300 p-2">Credit</th>
                <th className="border border-gray-300 p-2">Balance</th>
                <th className="border border-gray-300 p-2">Note</th>
                {/* <th className='border border-gray-300 p-2'>Status</th> */}
              </tr>
            </thead>
            <tbody>
              {(() => {
                let runningBalance = Number(ledgerData.pageOpeningBalance ?? ledgerData.previousBalance);
                let totalDebit = 0;
                let totalCredit = 0;

                const isDarkMode =
                  document.documentElement.classList.contains("dark");

                const rows = [];

                // Add BF row at the top
                rows.push(
                  <tr
                    key="bf-initial"
                    className={`font-bold text-black${
                      isDarkMode
                        ? "text-black bg-gray-700"
                        : "text-black bg-blue-100"
                    }`}
                  >
                    <td
                      className="border border-gray-300 p-2 text-center"
                      colSpan="7"
                    >
                      BF
                    </td>
                    <td className="border border-gray-300 p-2 text-center">
                      0
                    </td>
                    <td className="border border-gray-300 p-2 text-center">
                      0
                    </td>
                    <td className="border border-gray-300 p-2 text-center text-blue-600">
                      {runningBalance.toLocaleString()}
                    </td>
                    <td colSpan="2" className="border border-gray-300 p-2"></td>
                  </tr>,
                );

                // Process each transaction row
                ledgerData.reportData.forEach((item, index) => {
                  const debit = Number(item.debit) || 0;
                  const credit = Number(item.credit) || 0;

                  // Update running balance
                  runningBalance += debit - credit;

                  // Accumulate totals
                  totalDebit += debit;
                  totalCredit += credit;

                  rows.push(
                    <tr key={item.id}>
                      <td className="border border-gray-300 p-2 text-center">
                        {index + 1}
                      </td>
                      <td className="border border-gray-300 p-2 text-center">
                        {item.chartOfHeadId}
                      </td>
                      <td className="border border-gray-300 p-2 text-center">
                        {item.companyname}
                      </td>
                      {/* <td className='border border-gray-300 p-2'>
                        {item.name}
                      </td> */}
                      <td className="border border-gray-300 p-2 text-center">
                        <span className="text-md text-center font-bold">{item.name}</span>
                      </td>
                      <td className="border border-gray-300 p-2 text-center text-blue-600">
                        {item.voucherNo}
                      </td>
                      <td className="border border-gray-300 p-2 text-center">
                        {item.voucherType}
                      </td>
                      <td className="border border-gray-300 p-2 text-center">
                        {item.voucherDate}
                      </td>
                      <td className="border border-gray-300 p-2 text-center">
                        {debit}
                      </td>
                      <td className="border border-gray-300 p-2 text-center">
                        {credit}
                      </td>
                      <td className="border border-gray-300 p-2 text-center text-blue-600">
                        {runningBalance.toLocaleString()}
                      </td>
                      <td className="border border-gray-300 p-2 text-center">
                        {item.note}
                      </td>
                      {/* <td className="border border-gray-300 p-2">{item.status}</td> */}
                    </tr>,
                  );
                });

                // Add Total row at the bottom
                rows.push(
                  <tr
                    key="total"
                    className={`font-bold text-black${
                      isDarkMode ? "bg-gray-800 text-gray-300" : "bg-gray-200"
                    }`}
                  >
                    <td
                      colSpan="7"
                      className="border border-gray-300 p-2 text-right"
                    >
                      Total
                    </td>
                    <td className="border border-gray-300 p-2 text-center">
                      {totalDebit}
                    </td>
                    <td className="border border-gray-300 p-2 text-center">
                      {totalCredit}
                    </td>
                    <td className="border border-gray-300 p-2 text-center">
                      {runningBalance}
                    </td>
                    <td colSpan="2" className="border border-gray-300 p-2"></td>
                  </tr>,
                );

                return rows;
              })()}
            </tbody>
          </table>
        ) : (
          <p>No data available.</p>
        )}
      </div>

      {/* Signature Section */}
      <div className="print-black mt-6 grid grid-cols-3 gap-6">
        <div>
          <Signature name="Prepared By" />
        </div>
        <div>
          <Signature name="Authorized By" />
        </div>
        <div>
          <Signature name="Approved By" />
        </div>
      </div>
    </div>
  );
};

export default PrintChartHeadLedger;
