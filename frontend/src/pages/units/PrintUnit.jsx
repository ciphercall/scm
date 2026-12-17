import { useState, useEffect } from "react";
import Th from "@/components/ui/print-table/Th";
import Td from "@/components/ui/print-table/Td";
import { Link, useSearchParams } from "react-router-dom";
import Button from "@/components/ui/Button";
import LetterHead from "@/components/encaps/print/LetterHead";
import UnitService from "@/services/UnitService";
import PrintFooter from "@/components/printing/PrintFooter.jsx";

const columns = [
  "ID",
  "Unit Name",
  "Quantity",
  "Note",
  "Status",
];

const PrintUnit = ({ poweredBy = "Supply Chain" }) => {
  const [units, setUnits] = useState([]);
  const [searchParams] = useSearchParams();

  async function getAll() {
    try {
      // Assuming UnitService has a similar getAll structure
      const result = await new UnitService().getAll();
      setUnits(Array.isArray(result) ? result : result.data || []);
    } catch (err) {
      console.log(err);
      setUnits([]);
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

  function print() {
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
          onClick={() => print()}
          text={"print"}
          icon={"heroicons:printer"}
          className="btn-sm bg-success-600"
          textColor="text-black"
        />
        <Link to="/units">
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
          {Array.isArray(units) && units.map((item, i) => (
            <tr key={i}>
              <Td>{item.id}</Td>
              <Td className="font-bold">{item.name}</Td>
              <Td>{item.qty || "0"}</Td>
              <Td>{item.note || "-"}</Td>
              <Td className="capitalize">{item.status}</Td>
            </tr>
          ))}
        </tbody>
      </table>

      <PrintFooter
        className="grid-cols-4"
        title={["Prepared By", "Approved By", "Verified By", "Received By"]}
      />
      <div className="mt-8 flex items-center justify-between border-t border-gray-200 pt-2 text-[10px] text-gray-600">
        <p>Generated on: {generateDate}</p>
        <p>Powered by {poweredBy}</p>
      </div>
    </div>
  );
};

export default PrintUnit;