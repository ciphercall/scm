import { useState, useEffect } from "react";
import Card from "@/components/ui/Card";
import Th from "@/components/ui/print-table/Th";
import Td from "@/components/ui/print-table/Td";

// Services
import { Link, useSearchParams } from "react-router-dom";
import Button from "@/components/ui/Button";
import LetterHead from "@/components/encaps/print/LetterHead";
import AccountLedgerNameService from "@/services/AccountLedgerNameService";

const columns = [
  "ID",
  "Code",
  "Company",
  "AccLedgerName",
  "Class",
  "Group",
  "SubGroup",
  "Nature",
  "Opening Balance",
  "Current Balance",
  "C Current Balance",
  "O Current Balance",
  "Is Active",
  "Is Posting Allowed",
  "Description",
];

const PrintAccountLedgerName = () => {
  // account ledger name list
  const [aledgernames, setAccountLedgerNames] = useState([]);

  // This gets the params from URL
  const [searchParams] = useSearchParams();

  async function getAll(sp = null) {
    try {
      // Declare variables like this
      let filterCode, filterSubGroupId, filterLedgerName;
      // if sp exists then take the values conditionally
      if (sp) {
        filterCode = sp.get("filterCode");
        filterSubGroupId = sp.get("filterSubGroupId");
        filterLedgerName = sp.get("filterLedgerName");
      }
      const data = await new AccountLedgerNameService().getAll(
        filterCode,
        filterSubGroupId,
        filterLedgerName,
      );
      setAccountLedgerNames(data);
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
        <Link to="/acc-ledger-names">
          <Button
            text={"Go Back"}
            icon={"heroicons:arrow-left"}
            className="btn-sm bg-primary-600"
            textColor="text-black"
          />
        </Link>
      </div>
      <h5 className="print-black text-center">ChartOfHead Ledger</h5>
      <table className="mt-4 min-w-full table-fixed border-collapse border border-slate-600 dark:border-slate-700">
        <thead>
          <tr>
            {columns.map((column, i) => (
              <Th key={i}>{column}</Th>
            ))}
          </tr>
        </thead>
        <tbody className="bg-white">
          {aledgernames.map((aln, i) => (
            <tr key={i}>
              <Td>{aln.id}</Td>
              <Td>{aln.code}</Td>
              <Td>{aln.company?.nameEn}</Td>
              <Td>{aln.name}</Td>
              <Td>{aln.accountClass?.name}</Td>
              <Td>{aln.accountGroup?.name}</Td>
              <Td>{aln.accountSubGroup?.name}</Td>
              <Td>{aln.nature}</Td>
              <Td>{aln.opening_balance}</Td>
              <Td>{aln.current_balance}</Td>
              <Td>{aln.chicksCurrentBalance}</Td>
              <Td>{aln.othersPCurrentBalance}</Td>
              <Td>{aln?.is_active ? "Active" : "Not Active"}</Td>
              <Td>{aln?.is_posting_allowed ? "Allowed" : "Not Allowed"}</Td>
              <Td>{aln.description}</Td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default PrintAccountLedgerName;
