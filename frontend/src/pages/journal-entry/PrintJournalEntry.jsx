import { useState, useEffect } from "react";
import Card from "@/components/ui/Card";
import Th from "@/components/ui/print-table/Th";
import Td from "@/components/ui/print-table/Td";
// Services

import { Link, useSearchParams } from "react-router-dom";
import Button from "@/components/ui/Button";
import LetterHead from "@/components/encaps/print/LetterHead";
import JournalEntryService from "@/services/JournalEntryService";
import JournalEntryDetails from "./JournalEntryDetails";
import Signature from "@/components/ui/Signature";

const columns = [
  "ID",
  "Voucher No",
  "Company",
  "Debit SubGroup",
  "Debit Ledger",
  "Credit SubGroup",
  "Credit Ledger",
  "Amount",
  "Voucher Date",
  // 'Approved Date',
  "Transaction Id",
  "Ref",
  "Check No",
  "Check Date",
  "Note",
  "Status",
];

const PrintJournalEntry = () => {
  // Journal entry list
  const [jentries, setJournalEntries] = useState([]);

  // This gets the params from URL
  const [searchParams] = useSearchParams();

  async function getAll(sp = null) {
    try {
      // Declare variables like this
      let filterJrEntryId,
        filterCompany,
        filterDebitHead,
        filterCreditHead,
        filterStatus,
        start,
        end;
      // if sp exists then take the values conditionally
      if (sp) {
        filterJrEntryId = sp.get("filterJrEntryId");
        filterCompany = sp.get("filterCompany");
        filterDebitHead = sp.get("filterDebitHead");
        filterCreditHead = sp.get("filterCreditHead");
        filterStatus = sp.get("filterStatus");
        start = sp.get("start");
        end = sp.get("end");
      }
      const data = await new JournalEntryService().getAll(
        filterJrEntryId,
        filterCompany,
        filterDebitHead,
        filterCreditHead,
        filterStatus,
        start,
        end,
        1,
        1000,
      );
      setJournalEntries(data);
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
        <Link to="/j-entries">
          <Button
            text={"Go Back"}
            icon={"heroicons:arrow-left"}
            className="btn-sm bg-primary-600"
            textColor="text-black"
          />
        </Link>
      </div>
      <h2 className="mb-2 text-center text-xl font-bold">Journal Entry</h2>
      <table className="mt-4 min-w-full table-fixed border-collapse border border-slate-600 dark:border-slate-700">
        <thead>
          <tr>
            {columns.map((column, i) => (
              <Th key={i}>{column}</Th>
            ))}
          </tr>
        </thead>
        <tbody className="bg-white">
          {jentries.map((jen, i) => (
            <tr key={i}>
              <Td>{jen.id}</Td>
              <Td>{jen.voucherNo}</Td>
              <Td>{jen.company?.nameEn}</Td>
              <Td>{jen.debitSubGroup?.name}</Td>
              <Td>{jen.debitHead?.name}</Td>
              <Td>{jen.creditSubGroup?.name}</Td>
              <Td>{jen.creditHead?.name}</Td>
              <Td>{jen.debit}</Td>
              <Td>{jen.voucherDate}</Td>
              {/* <Td>{jen.approvedDate}</Td> */}
              <Td>{jen.trxId}</Td>
              <Td>{jen.ref}</Td>
              <Td>{jen.checkNo}</Td>
              <Td>{jen.checkDate}</Td>
              <Td>{jen.note}</Td>
              <Td>
                {jen?.status === 0
                  ? "Pending"
                  : jen?.status === 1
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

export default PrintJournalEntry;
