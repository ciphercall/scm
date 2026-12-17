import { useState, useEffect } from "react";
import Card from "@/components/ui/Card";
import Th from "@/components/ui/print-table/Th";
import Td from "@/components/ui/print-table/Td";
// Services

import { Link, useSearchParams } from "react-router-dom";
import Button from "@/components/ui/Button";
import LetterHead from "@/components/encaps/print/LetterHead";
import PaymentPayableInfoService from "@/services/PaymentPayableInfoService";
import { paymentModeMapping } from "@/util/data";
import Signature from "@/components/ui/Signature";

const columns = [
  "ID",
  "Voucher No",
  "Company",
  "Dealer",
  "Amount",
  "Paid Type",
  "Paid Date",
  "Payment Type",
  "Payment Mode",
  "Payment For",
  "invoiceType",
  "Transaction No",
  "Ref",
  "Check No",
  "Check Date",
  "Note",
  "Status",
];

const PrintPayablePayment = () => {
  // payment payable info list
  const [ppinfos, setPaymentPayableInfos] = useState([]);

  // This gets the params from URL
  const [searchParams] = useSearchParams();

  async function getAll(sp = null) {
    try {
      // Declare variables like this
      let filterPpInfoId, filterDealer, filterBank, filterStatus, start, end;
      // if sp exists then take the values conditionally
      if (sp) {
        filterPpInfoId = sp.get("filterPpInfoId");
        filterDealer = sp.get("filterDealer");
        filterBank = sp.get("filterBank");
        filterStatus = sp.get("filterStatus");
        start = sp.get("start");
        end = sp.get("end");
      }
      const data = await new PaymentPayableInfoService().getAll(
        filterPpInfoId,
        filterDealer,
        filterBank,
        filterStatus,
        start,
        end,
        1,
        1000,
      );

      const transformedData = data.map((pri) => ({
        ...pri,
        paymentMode: paymentModeMapping[pri.paymentMode] || "Unknown",
      }));

      setPaymentPayableInfos(transformedData);
    } catch (err) {
      console.log(err);
    }
  }

  function print() {
    window.print();
  }

  // Runs once, to get data
  useEffect(() => {
    // Call with params from URL
    getAll(searchParams);
  }, []);

  return (
    <div>
      <LetterHead />

      <div className="flex gap-4 print:hidden">
        <Button
          onClick={() => print()}
          text={"print"}
          icon={"heroicons:printer"}
          className="btn-sm bg-success-600"
          textColor="text-black"
        />
        <Link to="/pp-infos">
          <Button
            text={"Go Back"}
            icon={"heroicons:arrow-left"}
            className="btn-sm bg-primary-600"
            textColor="text-black"
          />
        </Link>
      </div>
      <h2 className="mb-2 text-center text-xl font-bold">Payment Payable</h2>
      <table className="mt-4 min-w-full table-fixed border-collapse border border-slate-600 dark:border-slate-700">
        <thead>
          <tr>
            {columns.map((column, i) => (
              <Th key={i}>{column}</Th>
            ))}
          </tr>
        </thead>
        <tbody className="bg-white">
          {ppinfos.map((ppi, i) => (
            <tr key={i}>
              <Td>{ppi.id}</Td>
              <Td>{ppi.voucherNo}</Td>
              <Td>{ppi.company?.nameEn}</Td>
              <Td>{ppi.dealer?.tradeName || "N/A"}</Td>
              <Td>{ppi.amount}</Td>
              <Td>{ppi.paidDate}</Td>
              <Td>{ppi.paidType}</Td>
              <Td>{ppi.bank?.bankName}</Td>
              <Td>{ppi.paymentMode}</Td>
              <Td>{ppi.pFor?.name}</Td>
              <Td>{ppi.invoiceType}</Td>
              <Td>{ppi.trxId || "N/A"}</Td>
              <Td>{ppi.ref || "N/A"}</Td>
              <Td>{ppi.checkNo || "N/A"}</Td>
              <Td>{ppi.checkDate || "N/A"}</Td>
              <Td>{ppi.note}</Td>
              <Td>
                {ppi?.status === 0
                  ? "Pending"
                  : ppi?.status === 1
                    ? "Approved"
                    : "Rejected"}
              </Td>
            </tr>
          ))}
        </tbody>
      </table>
      {/* Signature Section */}
      <div className="mt-6 hidden w-full justify-between text-sm print:flex">
        <div className="text-center">
          <Signature name="Prepared By" />
        </div>
        <div className="text-center">
          <Signature name="Approved By" />
        </div>
      </div>
    </div>
  );
};

export default PrintPayablePayment;
