import { useState, useEffect } from "react";
import Card from "@/components/ui/Card";
import Th from "@/components/ui/print-table/Th";
import Td from "@/components/ui/print-table/Td";
// Services

import { Link, useSearchParams } from "react-router-dom";
import Button from "@/components/ui/Button";
import LetterHead from "@/components/encaps/print/LetterHead";
import BankTransferInfoService from "./../../services/BankTransferInfoService";

const columns = [
  "ID",
  "BTR ID",
  "Transfer Date",
  // 'Company',
  // 'Sector',
  // 'Head',
  "Bank from",
  "Bank To",
  "Transfer Type",
  "Transfer Purpose",
  "Transfer Mode",
  "Transaction ID",
  "Check No",
  "Check Date",
  "Amount",
  // 'Particular',
  "Note",
  "Status",
];

const PrintBankTransfer = () => {
  // bank transfer list
  const [banktransfers, setBankTransfers] = useState([]);

  // This gets the params from URL
  const [searchParams] = useSearchParams();

  async function getAll(sp = null) {
    try {
      // Declare variables like this
      let filterBtInfoId, filterTransferMode, filterStatus, start, end;
      // if sp exists then take the values conditionally
      if (sp) {
        filterBtInfoId = sp.get("filterBtInfoId");
        filterTransferMode = sp.get("filterTransferMode");
        filterStatus = sp.get("filterStatus");
        start = sp.get("start");
        end = sp.get("end");
      }
      const data = await new BankTransferInfoService().getAll(
        filterBtInfoId,
        filterTransferMode,
        filterStatus,
        start,
        end,
        1,
        1000,
      );
      setBankTransfers(data);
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
        <Link to="/bt-infos">
          <Button
            text={"Go Back"}
            icon={"heroicons:arrow-left"}
            className="btn-sm bg-primary-600"
            textColor="text-black"
          />
        </Link>
      </div>
      <h2 className="mb-2 text-center text-xl font-bold">Bank Transfer</h2>

      <table className="mt-4 min-w-full table-fixed border-collapse border border-slate-600 dark:border-slate-700">
        <thead>
          <tr>
            {columns.map((column, i) => (
              <Th key={i}>{column}</Th>
            ))}
          </tr>
        </thead>
        <tbody className="bg-white">
          {banktransfers.map((bti, i) => (
            <tr key={i}>
              <Td>{bti.id}</Td>
              <Td>{bti.btrId}</Td>
              <Td>{bti.transactionDate}</Td>
              {/* <Td>{bti.company?.nameEn}</Td>
              <Td>{bti.sector?.name}</Td>
              <Td>{bti.accountLedgerName?.name}</Td> */}
              <Td>{bti.bankFrom?.bankName}</Td>
              <Td>{bti.bankTo?.bankName}</Td>
              <Td>{bti.transferType}</Td>
              <Td>{bti.trPurpose}</Td>
              <Td>{bti.modeOfTransfer}</Td>
              <Td>{bti.transactionId || "N/A"}</Td>
              <Td>{bti.chequeNo || "N/A"}</Td>
              <Td>{bti.chequeDate || "N/A"}</Td>
              <Td>{bti.amount}</Td>
              {/* <Td>{bti.particular}</Td> */}
              <Td>{bti.note}</Td>
              <Td>{bti.status}</Td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default PrintBankTransfer;
