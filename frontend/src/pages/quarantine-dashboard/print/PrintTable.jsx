import React from "react";
import { useState, useRef, useEffect } from "react";
import { useReactToPrint } from "react-to-print";
import {
  PrinterIcon,
  EllipsisVerticalIcon,
  CheckIcon,
} from "@heroicons/react/24/solid";
import HeaderCom from "@/components/printing/HeaderCom.jsx";
// import DetailsPrintTable from "@/pages/maintenance/DetailsPrintTable.jsx";
// import TripExpensesPrintTable from "@/pages/suspense-expense-settlement/TripExpensesPrintTable.jsx";
import PrintFooter from "@/components/printing/PrintFooter.jsx";
import PrintBarChart from "@/pages/reports/print/PrintBarChart.jsx";
// import IncomeGrossTotal from "@/pages/income/GrandTotal.jsx";
// import MaintenanceGrossTotal from "@/pages/maintenance/GrandTotal.jsx";
// import KmplGrandTotal from "@/pages/tKMPL/KmplGrandTotal.jsx";
// import FuelGrandTotal from "@/pages/tFuel/FuelGrandTotal.jsx";

export default function PrintTable({
  data = [],
  poweredBy = "Supply Chain",
  columns = [],
  customTable,
  documentTitle,
  footer,
  total,
}) {
  const [landscape, setLandscape] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [columnDropdown, setColumnDropdown] = useState(false);
  const [chartDropdown, setChartDropdown] = useState(false);
  const [selectedColumns, setSelectedColumns] = useState(
    columns.filter((col) => col.default).map((col) => col.key),
  );

  const componentRef = useRef();
  const dropdownRef = useRef();
  const columnDropdownRef = useRef();

  const printFn = useReactToPrint({
    contentRef: componentRef,
    documentTitle: documentTitle,
  });

  useEffect(() => {
    setLandscape(selectedColumns.length >= 8);
  }, [selectedColumns]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target) &&
        columnDropdownRef.current &&
        !columnDropdownRef.current.contains(event.target)
      ) {
        setDropdownOpen(false);
        setColumnDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const toggleColumn = (key) => {
    setSelectedColumns((prev) =>
      prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key],
    );
  };

  // ✅ Helper to safely get nested keys like 'trip.tripTitle'
  const getNestedValue = (obj, key) => {
    if (key === "details" && Array.isArray(obj.details)) {
      return (
        <div className="text-left">
          {obj.details.map((d, i) => (
            <div key={i}>
              {d.fuel_type} - {d.standard_kmpl}
            </div>
          ))}
        </div>
      );
    }

    if (key === "trip_expenses" && Array.isArray(obj.trip_expenses)) {
      return obj.trip_expenses
        .map((d) => `${d.voucher_number} - ${d.date}`)
        .join(",");
    }

    if (key === "record_date" && obj.record_date) {
      return obj.record_date.split("T")[0]; // Extract date part only
    }

    // details printed separately
    // if (customTable === "maintenance" && key === "details") return "";

    // Default behavior for nested keys
    return key.split(".").reduce((acc, k) => (acc ? acc[k] : ""), obj) || "";
  };

  // Total show
  const renderTotal = () => {
    switch (total) {
      // case "income":
      //   return <IncomeGrossTotal data={data} />;
      //
      // case "maintenance":
      //   return <MaintenanceGrossTotal data={data} />;
      //
      // // case "expense":
      // //   return <ExpenseGrossTotal data={data} />;
      //
      // case "kmpl":
      //   return <KmplGrandTotal data={data} />;
      //
      // case "fuel":
      //   return <FuelGrandTotal data={data} />;

      default:
        return null;
    }
  };

  return (
    <div className="p-6">
      {/* Header */}
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-bold text-gray-700">Preview</h2>
        <div className="relative flex items-center gap-4">
          <PrinterIcon
            onClick={printFn}
            className="h-6 w-6 cursor-pointer text-blue-600 hover:text-green-600"
          />
          <div ref={dropdownRef} className="relative">
            <EllipsisVerticalIcon
              onClick={() => setDropdownOpen((prev) => !prev)}
              className="h-6 w-6 cursor-pointer text-gray-400 hover:text-green-600"
            />
            {dropdownOpen && (
              <div className="absolute right-0 top-8 z-50 w-44 rounded-md bg-white shadow-md">
                <ul className="py-1 text-sm text-gray-700">
                  <li
                    className="flex cursor-pointer items-center justify-between px-4 py-2 hover:bg-gray-100"
                    onClick={() => {
                      setLandscape(false);
                      setDropdownOpen(false);
                    }}
                  >
                    Portrait{" "}
                    {!landscape && (
                      <CheckIcon className="h-4 w-4 text-green-500" />
                    )}
                  </li>
                  <li
                    className="flex cursor-pointer items-center justify-between px-4 py-2 hover:bg-gray-100"
                    onClick={() => {
                      setLandscape(true);
                      setDropdownOpen(false);
                    }}
                  >
                    Landscape{" "}
                    {landscape && (
                      <CheckIcon className="h-4 w-4 text-green-500" />
                    )}
                  </li>
                  <li
                    className="flex cursor-pointer items-center justify-between px-4 py-2 hover:bg-gray-100"
                    onClick={() => {
                      setColumnDropdown((prev) => !prev);
                      setDropdownOpen(false);
                    }}
                  >
                    Columns
                  </li>
                  {/*<li*/}
                  {/*  className="flex cursor-pointer items-center justify-between px-4 py-2 hover:bg-gray-100"*/}
                  {/*  onClick={() => {*/}
                  {/*    setChartDropdown(true);*/}
                  {/*    setDropdownOpen(false);*/}
                  {/*  }}*/}
                  {/*>*/}
                  {/*  Chart{" "}*/}
                  {/*  {chartDropdown && (*/}
                  {/*    <CheckIcon className="h-4 w-4 text-green-500" />*/}
                  {/*  )}*/}
                  {/*</li>*/}
                </ul>
              </div>
            )}
          </div>
          {columnDropdown && (
            <div
              ref={columnDropdownRef}
              className="absolute right-0 top-20 z-50 w-48 rounded-md bg-white shadow-md"
            >
              <ul className="py-1 text-sm text-gray-700">
                {columns.map((col) => (
                  <li
                    key={col.key}
                    className="flex cursor-pointer items-center justify-between px-4 py-2 hover:bg-gray-100"
                    onClick={() => toggleColumn(col.key)}
                  >
                    {col.label}
                    {selectedColumns.includes(col.key) && (
                      <CheckIcon className="h-4 w-4 text-green-500" />
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Table Preview */}
      <div className="overflow-x-auto rounded-md border border-gray-300 bg-white p-6 px-4 py-2 shadow-sm print:hidden">
        <HeaderCom />

        <table className="min-w-full border-collapse border border-gray-400 text-sm text-gray-700">
          <thead className="bg-gray-100 text-left text-xs uppercase">
            <tr>
              {columns
                .filter((col) => selectedColumns.includes(col.key))
                .map((col) => (
                  <th key={col.key} className="px-4 py-2">
                    {col.label}
                  </th>
                ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-400">
            {data.length > 0 ? (
              data.map((item, index) => (
                <React.Fragment key={index}>
                  <tr className="border-t hover:bg-gray-50">
                    {columns
                      .filter((col) => selectedColumns.includes(col.key))
                      .map((col) => (
                        <td
                          key={col.key}
                          className="border-r border-gray-400 px-4 py-2 last:border-r-0"
                        >
                          {getNestedValue(item, col.key)}
                        </td>
                      ))}
                  </tr>

                  {/* DETAILS SECTION FOR MAINTENANCE */}
                  {customTable === "maintenance" &&
                    selectedColumns.includes("details") &&
                    item.details?.length > 0 && (
                      <DetailsPrintTable
                        item={item}
                        selectedColumns={selectedColumns}
                      />
                    )}

                  {/* Trip Exp show */}
                  {selectedColumns.includes("trip_expenses") &&
                    item.trip_expenses?.length > 0 && (
                      <TripExpensesPrintTable
                        item={item}
                        selectedColumns={selectedColumns}
                      />
                    )}
                </React.Fragment>
              ))
            ) : (
              <tr>
                <td
                  colSpan={selectedColumns.length}
                  className="px-4 py-4 text-center text-gray-500"
                >
                  No data found
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Print Section */}
      <div className="print-section" ref={componentRef}>
        <style>
          {`
            @page {
              size: A4 ${landscape ? "landscape" : "portrait"};
              margin: 6mm 6mm;
            }
            @media print {
              .print-section { display: block; }
              table { width: 100%; border-collapse: collapse; }
              th, td { border: 1px solid #ccc; padding: 2px; font-size: 12px; }
              th { background: #f2f2f2; }
            }
            @media screen {
              .print-section { display: none; }
            }
          `}
        </style>
        <div className="receipt-container">
          <HeaderCom />
          <h2 className="mb-2 text-center text-lg font-bold">
            {documentTitle}
          </h2>
          <table className="min-w-full border-collapse border border-gray-300 text-sm text-gray-700">
            <thead>
              <tr>
                {columns
                  .filter(
                    (col) => selectedColumns.includes(col.key),
                    // && !["details", "trip_expenses"].includes(col.key),
                  )
                  .map((col) => (
                    <th
                      key={col.key}
                      className="border px-4 py-2 text-left font-semibold"
                    >
                      {col.label}
                    </th>
                  ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-300">
              {data.map((item, index) => (
                <React.Fragment key={index}>
                  <tr>
                    {columns
                      .filter(
                        (col) => selectedColumns.includes(col.key),
                        // && !["details", "trip_expenses"].includes(col.key),
                      )
                      .map((col) => (
                        <td
                          key={col.key}
                          className="border-r border-gray-300 px-4 py-2 last:border-r-0"
                        >
                          {getNestedValue(item, col.key)}
                        </td>
                      ))}
                  </tr>

                  {/* DETAILS SECTION FOR MAINTENANCE */}
                  {customTable === "maintenance" &&
                    selectedColumns.includes("details") &&
                    item.details?.length > 0 && (
                      <DetailsPrintTable
                        item={item}
                        selectedColumns={selectedColumns}
                      />
                    )}

                  {/* Trip Exp show */}
                  {selectedColumns.includes("trip_expenses") &&
                    item.trip_expenses?.length > 0 && (
                      <TripExpensesPrintTable
                        item={item}
                        selectedColumns={selectedColumns}
                      />
                    )}
                </React.Fragment>
              ))}
            </tbody>
          </table>

          {/* Total */}
          {renderTotal()}

          {/* Chart Print */}
          {/*<PrintBarChart />*/}

          {/* Footer */}
          {footer && (
            <PrintFooter
              className="grid-cols-4"
              title={[
                "Prepared By",
                "Approved By",
                "Delivered By",
                "Received By",
              ]}
            />
          )}

          <p className="mt-4 text-right text-xs text-gray-500">
            Powered by {poweredBy}
          </p>
        </div>
      </div>
    </div>
  );
}
