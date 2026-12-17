import React, { useState, useEffect } from "react";
import { DataTable } from "primereact/datatable";
import { Column } from "primereact/column";
import { RandomProductService } from "./randomDataService";
import "primereact/resources/themes/lara-light-indigo/theme.css";
import CategoryService from "@/services/CategoryService";
// Uncomment below if you need these styles
// import 'primeflex/primeflex.css';
// import 'primereact/resources/primereact.css';
// import 'primeicons/primeicons.css';
// import './index.css';
// import './flags.css';

const DealerSalesContent = () => {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);

  useEffect(() => {
    RandomProductService.getProductsMini().then((data) => setProducts(data));
  }, []);

  useEffect(() => {
    const fetchCategories = async () => {
      const cateData = await new CategoryService().getCateList();
      setCategories(cateData);
    };
    fetchCategories();
  }, []);

  const handleSelectCategory = (category) => {
    console.log("selected category", category);
  };

  return (
    <div>
      <div className="shadow mt-4 dark:border border-gray-400 rounded-t-lg">
        <div className="text-white flex justify-center bg-gradient-to-r from-cyan-500 dark:from-black-500 to-blue-500 dark:to-black-500 py-4 rounded-t-lg h-12 w-full">
          Select Category
        </div>
        <div className="p-4 w-full flex justify-center gap-4">
          {categories.map((category) => (
            <button
              onClick={() => handleSelectCategory(category)}
              className="border border-gray-300 rounded px-4 py-1 hover:text-white hover:bg-gradient-to-r from-cyan-500 dark:from-black-500 to-blue-500 dark:to-black-600"
              key={category.id}
            >
              {category.name}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-4">
        <DataTable
          value={products}
          showGridlines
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

export default DealerSalesContent;
