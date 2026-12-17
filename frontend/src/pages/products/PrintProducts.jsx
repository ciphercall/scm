import { useState, useEffect } from "react";
import Card from "@/components/ui/Card";
import Th from "@/components/ui/print-table/Th";
import Td from "@/components/ui/print-table/Td";

// Services
import { Link, useSearchParams } from "react-router-dom";
import Button from "@/components/ui/Button";
import LetterHead from "@/components/encaps/print/LetterHead";
import ProductService from "@/services/ProductService";
import PrintFooter from "@/components/printing/PrintFooter.jsx";

const columns = [
  "ID",
  "Company",
  "P Type",
  "P ID & ShortName",
  "P Name",
  // "Image",
  "Old P Id",
  "Asset Type",
  "Brand",
  "Base Price",
  "MinStock",
  "Measurement",

  "All Category",
  // "SN",
  // "Qr code",
  "SN & Qr",
  "Batch No",
  // "P Form",
  "Warranty",
  "Is SaleAble",
  "Description",
  "Status",
];

const PrintProducts = ({  poweredBy = "Supply Chain",
}) => {
  // products list
  const [products, setProducts] = useState([]);

  // This gets the params from URL
  const [searchParams] = useSearchParams();

  async function getAll(sp = null) {
    try {
      // Declare variables like this
      let filterProductId,
        filterProductName,
        filterCategory,
        filterSubCategory,
        filterChildCategory,
        filterStatus;
      // if sp exists then take the values conditionally
      if (sp) {
        filterProductId = sp.get("filterProductId");
        filterProductName = sp.get("filterProductName");
        filterCategory = sp.get("filterCategory");
        filterSubCategory = sp.get("filterSubCategory");
        filterChildCategory = sp.get("filterChildCategory");
        filterStatus = sp.get("filterStatus");
      }
      const result = await new ProductService().getAll(
      filterProductId,
      filterProductName,
      filterCategory,
      filterSubCategory,
      filterChildCategory,
      filterStatus
    );
       setProducts(result.data || []); 
    } catch (err) {
      console.log(err);
      setProducts([]);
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
    // Call with params from URL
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
        <Link to="/products-index">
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
          {Array.isArray(products) && products.map((pro, i) => (
              <tr key={i}>
              <Td>{pro.id}</Td>
              <Td>{pro.company?.nameEn }</Td>
              <Td>{pro.productType}</Td>
              <Td>
                {" "}
                <strong>PID:</strong>
                {pro.productId || "N/A"} <br /> <strong>SName:</strong>{" "}
                {pro?.shortName || "N/A"}
              </Td>
              <Td>{pro.productName}</Td>

              {/* <Td>
                <img src={pro.image} />
              </Td> */}
              <Td>{pro.oldProductId}</Td>
              <Td>{pro.assetType}</Td>
              <Td>{pro.brand?.name || pro.brandName || "-"}</Td>
              <Td>{pro.basePrice}</Td>
              <Td>{pro.minStock}</Td>
              <Td>
                {" "}
                <strong>U:</strong>
                {pro.unit?.name || "-"} <br /> <strong>S:</strong>{" "}
                {pro?.sizeOrWeight || "-"}
              </Td>

              <Td>
                {" "}
                <strong>C:</strong>
                {pro.category?.name || "-"} <br /> <strong>Sub:</strong>{" "}
                {pro.subCategory?.subCategoryName || "-"}
                <br /> <strong>Child:</strong>{" "}
                {pro.childCategory?.childCategoryName || "-"}
              </Td>
              {/* <Td>{pro?.sn ? "Yes" : "No" || "-"}</Td>
              <Td>{pro?.qrCode ? "Yes" : "No" || "-"}</Td> */}
              <Td>
                {" "}
                <strong>S:</strong>
                {pro?.sn ? "Yes" : "No" || "-"} <br /> <strong>Q:</strong>{" "}
                {pro?.qrCode ? "Yes" : "No" || "-"}
              </Td>
              <Td>{pro.batchNo}</Td>
              {/* <Td>{pro.productForm}</Td> */}
              <Td>{pro.warranty}</Td>
              <Td>{pro?.isSaleAble ? "Yes" : "No" || "-"}</Td>

              <Td>{pro.description}</Td>
              <Td>{pro.status}</Td>
            </tr>
          ))}
        
        </tbody>
      </table>

      <PrintFooter
            className="grid-cols-4"
            title={["Prepared By", "Approved By", "Delivered By", "Received By"]}
          />
          <div className="mt-8 flex items-center justify-between border-t border-gray-200 pt-2 text-[10px] text-gray-600">
            <p>Generated on: {generateDate}</p>
            <p>Powered by {poweredBy}</p>
          </div>
    </div>
  );
};

export default PrintProducts;
