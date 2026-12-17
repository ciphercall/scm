import React, { useRef, useState, useEffect } from "react";
import { useReactToPrint } from "react-to-print";
import { PrinterIcon, EllipsisVerticalIcon, CheckIcon } from "@heroicons/react/24/solid";
import CreditNotesPrintTable from "./CreditNotesPrintTable.jsx"; // We will create this next

export default function CreditNotesPrint({ data, landscape, setLandscape }) {
  const componentRef = useRef();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);

  const printFn = useReactToPrint({
    contentRef: componentRef,
    documentTitle: `Credit-Notes-Report-${new Date().getTime()}`,
  });

  return (
    <>
      {/* Print Preview Header UI */}
      <div className="h-[calc(100vh-100px)] bg-gray-500">
        <div className="sticky top-0 z-50 bg-gray-600 px-10 py-2">
          <div className="flex items-center justify-between text-white">
            <span>Credit Notes Report</span>
            <div className="relative flex items-center gap-4" ref={dropdownRef}>
              <PrinterIcon onClick={printFn} className="h-6 w-6 cursor-pointer hover:text-blue-300" />
              <EllipsisVerticalIcon onClick={() => setDropdownOpen(!dropdownOpen)} className="h-6 w-6 cursor-pointer" />
              {dropdownOpen && (
                <div className="absolute right-0 top-8 z-50 w-32 rounded-md bg-white text-gray-700 shadow-lg">
                  <li className="flex cursor-pointer items-center justify-between px-4 py-2 hover:bg-gray-100" onClick={() => setLandscape(false)}>
                    Portrait {!landscape && <CheckIcon className="h-4 w-4 text-green-500" />}
                  </li>
                  <li className="flex cursor-pointer items-center justify-between px-4 py-2 hover:bg-gray-100" onClick={() => setLandscape(true)}>
                    Landscape {landscape && <CheckIcon className="h-4 w-4 text-green-500" />}
                  </li>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Viewport */}
        <div className="h-[calc(100vh-160px)] overflow-y-auto p-4">
          <CreditNotesPrintTable data={data} />
        </div>
      </div>

      {/* Hidden Print Area */}
      <div style={{ display: "none" }}>
        <div ref={componentRef} className="p-8">
          <style>{`
            @media print {
              @page { size: A4 ${landscape ? "landscape" : "portrait"}; margin: 10mm; }
              .print-only { display: block; }
            }
          `}</style>
          <h2 className="mb-4 text-xl font-bold">Credit Notes Report</h2>
          <CreditNotesPrintTable data={data} />
        </div>
      </div>
    </>
  );
}