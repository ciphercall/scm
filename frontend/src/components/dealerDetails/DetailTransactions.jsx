import { InputText } from "primereact/inputtext";
import { useEffect, useState } from "react";
import { DataTable } from "primereact/datatable";
import { RandomProductService } from "./randomDataService";
import { Column } from "primereact/column";

const DetailTransactions = () => {
  const [openingDate, setOpeningDate] = useState("");
  const [closingDate, setClosingDate] = useState("");
  const [products, setProducts] = useState([]);

  useEffect(() => {
    RandomProductService.getProductsMini().then((data) => setProducts(data));
  }, []);

  return (
    <div className="mt-4">
      <div className="flex items-center justify-center gap-4">
        <InputText
          type="date"
          value={openingDate}
          className="border border-gray-400 px-2 py-1 dark:bg-transparent"
          onChange={(e) => setOpeningDate(e.target.value)}
        />
        <InputText
          type="date"
          value={closingDate}
          className="border border-gray-400 px-2 py-1 dark:bg-transparent"
          onChange={(e) => setClosingDate(e.target.value)}
        />
       <button className="border dark:border-gray-600 border-gray-300 rounded px-6 py-[7px] text-white bg-gradient-to-r from-cyan-500 dark:from-black-500 to-blue-500 dark:to-black-500">
          Submit
        </button>
      </div>
      <div className="mt-6">
        <DataTable
          value={products}
          showGridlines
          size="small"
          tableStyle={{ minWidth: "50rem" }}
          className="border"
        >
          <Column field="code" header="Code" headerClassName="dark:bg-transparent dark:text-white" className="border dark:border-gray-500 dark:text-white dark:bg-secondary-800"></Column>
          <Column field="name" header="Name" headerClassName="dark:bg-transparent dark:text-white" className="border dark:border-gray-500 dark:text-white dark:bg-secondary-800"></Column>
          <Column
            field="category"
            header="Category"
            headerClassName="dark:bg-transparent dark:text-white" className="border dark:border-gray-500 dark:text-white dark:bg-secondary-800"
          ></Column>
          <Column
            field="quantity"
            header="Quantity"
            headerClassName="dark:bg-transparent dark:text-white" className="border dark:border-gray-500 dark:text-white dark:bg-secondary-800"
          ></Column>
        </DataTable>
      </div>
    </div>
  );
};

export default DetailTransactions;
