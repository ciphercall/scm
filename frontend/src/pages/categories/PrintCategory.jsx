import { useState, useEffect } from "react";
import Card from "@/components/ui/Card";
import Th from "@/components/ui/print-table/Th";
import Td from "@/components/ui/print-table/Td";

// Services
import { Link, useSearchParams } from "react-router-dom";
import Button from "@/components/ui/Button";
import LetterHead from "@/components/encaps/print/LetterHead";
import CategoryService from "@/services/CategoryService";
import PrintFooter from "@/components/printing/PrintFooter.jsx";

const columns = [
  "ID",
  "Category Name",
  "Prefix",
  "Company",
  "Note",
  "Created By",
  "Approved By",
  "Status",
];

const PrintCategory = ({ poweredBy = "Supply Chain" }) => {
  // categories list
  const [categories, setCategories] = useState([]);

  // This gets the params from URL
  const [searchParams] = useSearchParams();

  async function getAll(sp = null) {
    try {
      let name, companyId;
      
      if (sp) {
        name = sp.get("name");
        companyId = sp.get("companyId");
      }

      // Using CategoryService instead of ProductService
      const result = await new CategoryService().getAll(name, companyId);
      
      // Ensure we handle both direct array or wrapped data
      setCategories(Array.isArray(result) ? result : result.data || []);
    } catch (err) {
      console.log(err);
      setCategories([]);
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

  // Runs once, to get data
  useEffect(() => {
    getAll(searchParams);
  }, [searchParams]);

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
        <Link to="/categories">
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
          {Array.isArray(categories) &&
            categories.map((cat, i) => (
              <tr key={i}>
                <Td>{cat.id}</Td>
                <Td className="font-bold">{cat.name}</Td>
                <Td>{cat.cPrefix || "N/A"}</Td>
                <Td>{cat.company?.nameEn || "N/A"}</Td>
                <Td className="text-xs">{cat.note || "-"}</Td>
                <Td>{cat.crBy || "-"}</Td>
                <Td>{cat.appBy || "-"}</Td>
                <Td>
                    <span className="capitalize">{cat.status}</span>
                </Td>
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

export default PrintCategory;