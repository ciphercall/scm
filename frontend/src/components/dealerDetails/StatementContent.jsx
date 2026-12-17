import { InputText } from "primereact/inputtext";
import { useEffect, useState } from "react";
import Button from "../ui/Button";
import logo from "@/assets/images/auth/LogoW.png";
import darkLogo from "@/assets/images/auth/LogoB.png";
import { DataTable } from "primereact/datatable";
import { RandomProductService } from "./randomDataService";
import { Column } from "primereact/column";

const StatementContent = () => {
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
          className="border border-gray-400 px-2 py-1 bg-transparent"
          onChange={(e) => setOpeningDate(e.target.value)}
        />
        <InputText
          type="date"
          value={closingDate}
          className="border border-gray-400 px-2 py-1 bg-transparent"
          onChange={(e) => setClosingDate(e.target.value)}
        />
        <button className="border dark:border-gray-600 border-gray-300 rounded px-6 py-[7px] text-white bg-gradient-to-r from-cyan-500 dark:from-black-500 to-blue-500 dark:to-black-500">
          Submit
        </button>
      </div>
      <div className="flex flex-col md:flex-row items-start justify-between mt-6 text-sm">
        <img src={logo} alt="logo" className="w-32 h-auto dark:hidden" />
        <img src={darkLogo} alt="logo" className="w-32 h-auto hidden dark:block" />
        <div className="flex flex-col gap-2">
          <div className="flex flex-col gap-1 items-start">
            <p>Ms Laboratories</p>
            <p>Head Office: Dhaka, Bangladesh</p>
            <p>Factory: Dhaka, Bangladesh</p>
            <p>Phone: 01330303030</p>
            <p>Mobile: 01330303030</p>
            <p>Email: info@demo.local</p>
            <p>Web: www.demo.local</p>
          </div>
          <div>
            <h4 className="text-lg border-b border-gray-600 mb-2">
              Statement of Accounts
            </h4>
            <p>23 sep 2024 to 25 oct 2024</p>
          </div>
        </div>
      </div>
      <div className="flex flex-col md:flex-row items-start justify-between mt-6 text-sm">
        <div>
          <p>To,</p>
          <p>Abdul Momen LTD.</p>
          <p>Contact: 0130303030</p>
          <p>Client ID: AC/GTREW-TRE</p>
        </div>
        <div className="flex flex-col gap-2">
          <p className="bg-gray-300 dark:bg-gray-500 py-1 pl-2 font-medium">Account Summary</p>
          <div className="flex items-center gap-14 justify-between">
            <p>Opening Balance</p>
            <p>144674444</p>
          </div>
          <div className="flex items-center gap-14 justify-between">
            <p>Debit Amount</p>
            <p>147644</p>
          </div>
          <div className="flex items-center gap-14 justify-between">
            <p>Client Amount</p>
            <p>17444</p>
          </div>
          <div className="flex items-center gap-14 justify-between">
            <p>Outstanding Balance</p>
            <p>1494</p>
          </div>
        </div>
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

export default StatementContent;
