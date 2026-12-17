import { useState, useEffect } from "react";
import Th from "@/components/ui/print-table/Th";
import Td from "@/components/ui/print-table/Td";
import { Link } from "react-router-dom";
import Button from "@/components/ui/Button";
import LetterHead from "@/components/encaps/print/LetterHead";
import PaymentTypeService from "@/services/PaymentTypeService";
import PrintFooter from "@/components/printing/PrintFooter.jsx";

const columns = [
  "ID",
  "Payment Name",
  "Note",
];

const PrintPaymentType = ({ poweredBy = "Supply Chain" }) => {
  const [ptypes, setPtypes] = useState([]);

  async function getAll() {
    try {
      const result = await new PaymentTypeService().getAll();
      // Handle array or wrapped data
      setPtypes(Array.isArray(result) ? result : result.data || []);
    } catch (err) {
      console.log(err);
      setPtypes([]);
    }
  }

    const generateDate = new Date().toLocaleString("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

  function handlePrint() {
    window.print();
  }

  useEffect(() => {
    getAll();
  }, []);

  return (
    <div>
      <LetterHead />

      <div className="flex gap-4 print:hidden">
        <Button
          onClick={handlePrint}
          text={"print"}
          icon={"heroicons:printer"}
          className="btn-sm bg-success-600"
          textColor="text-black"
        />
        <Link to="/p-types">
          <Button
            text={"Go Back"}
            icon={"heroicons:arrow-left"}
            className="btn-sm bg-primary-600"
            textColor="text-black"
          />
        </Link>
      </div>

      <table className="mt-4 min-w-full table-fixed border-collapse border border-slate-600 dark:border-slate-700">
        <thead>
          <tr>
            {columns.map((column, i) => (
              <Th key={i}>{column}</Th>
            ))}
          </tr>
        </thead>
        <tbody className="bg-white">
          {Array.isArray(ptypes) && ptypes.map((pt, i) => (
            <tr key={i}>
              <Td>{pt.id}</Td>
              <Td className="font-bold">{pt.name}</Td>
              <Td>{pt.note || "-"}</Td>
            </tr>
          ))}
        </tbody>
      </table>

      <PrintFooter
        className="grid-cols-4"
        title={["Prepared By", "Checked By", "Verified By", "Approved By"]}
      />
      <div className="mt-8 flex items-center justify-between border-t border-gray-200 pt-2 text-[10px] text-gray-600">
        <p>Generated on: {generateDate}</p>
        <p>Powered by {poweredBy}</p>
      </div>
    </div>
  );
};

export default PrintPaymentType;