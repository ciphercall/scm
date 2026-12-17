import React, { useRef, useState, useEffect } from "react";
import { useReactToPrint } from "react-to-print";
import {
  PrinterIcon,
  EllipsisVerticalIcon,
  CheckIcon,
} from "@heroicons/react/24/solid";

import TaxPrintTable from "./TaxPrintTable.jsx";
import HeaderCom from "@/components/printing/HeaderCom.jsx";
import PrintFooter from "@/components/printing/PrintFooter.jsx";

export default function TaxPrint({
  data,
  poweredBy = "Supply Chain",
  documentTitle = "Tax Rules List",
}) {
  const componentRef = useRef();
  const scrollRef = useRef(null);
  const [currentPage, setCurrentPage] = useState(1);
  const totalPages = data?.length || 0;
  const [landscape, setLandscape] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);
const generateDate = new Date().toLocaleString("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});
  // This function handles the printing trigger
  const handlePrint = useReactToPrint({
    contentRef: componentRef,
    documentTitle: documentTitle,
  });

  // Page detection logic
  useEffect(() => {
    const handleScroll = () => {
      if (!scrollRef.current) return;
      const container = scrollRef.current;
      const pages = container.querySelectorAll(".preview-page");
      let page = 1;

      pages.forEach((p, i) => {
        const rect = p.getBoundingClientRect();
        const containerRect = container.getBoundingClientRect();
        if (rect.top <= containerRect.top + 10) {
          page = i + 1;
        }
      });
      setCurrentPage(page <= totalPages ? page : totalPages);
    };

    scrollRef.current?.addEventListener("scroll", handleScroll);
    return () => scrollRef.current?.removeEventListener("scroll", handleScroll);
  }, [totalPages]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const getPageMargins = () => {
    return `
      @page {
        size: A4 ${landscape ? "landscape" : "portrait"};
        margin: 10mm;
      }
      @media print {
        body { -webkit-print-color-adjust: exact; }
        .receipt-container { 
          width: 100%; 
        }
      }
    `;
  };

  return (
    <>
      {/* PRINT PREVIEW UI */}
      <div className="h-[calc(100vh-100px)] bg-gray-500">
        <div className="z-5 sticky top-0 bg-gray-600 px-10 py-2">
          <div className="flex items-center justify-between gap-4">
            <div className="text-white">
              Data {currentPage} of {totalPages}
            </div>

            <div className="relative flex items-center gap-4" ref={dropdownRef}>
              <PrinterIcon
                onClick={handlePrint}
                className="h-6 w-6 cursor-pointer text-white"
              />

              <EllipsisVerticalIcon
                onClick={() => setDropdownOpen((prev) => !prev)}
                className="h-6 w-6 cursor-pointer text-white"
              />

              {dropdownOpen && (
                <div className="absolute right-0 top-8 z-50 w-32 rounded-md bg-white shadow-lg">
                  <ul className="py-1 text-sm text-gray-700">
                    <li
                      className="flex cursor-pointer items-center justify-between px-4 py-2 hover:bg-gray-100"
                      onClick={() => { setLandscape(false); setDropdownOpen(false); }}
                    >
                      Portrait
                      {!landscape && <CheckIcon className="h-4 w-4 text-green-500" />}
                    </li>

                    <li
                      className="flex cursor-pointer items-center justify-between px-4 py-2 hover:bg-gray-100"
                      onClick={() => { setLandscape(true); setDropdownOpen(false); }}
                    >
                      Landscape
                      {landscape && <CheckIcon className="h-4 w-4 text-green-500" />}
                    </li>
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* PREVIEW SCROLL AREA */}
        <div
          ref={scrollRef}
          className="h-[calc(100vh-160px)] space-y-10 overflow-y-auto p-4"
        >
          <div className={`bg-white p-6 shadow mx-auto transition-all ${landscape ? "max-w-4xl" : "max-w-2xl"}`}>
            <HeaderCom />
            <h2 className="mb-4 text-center text-lg font-bold">{documentTitle}</h2>
            <TaxPrintTable data={data} />
            <PrintFooter
              className="grid-cols-4"
              title={["Prepared By", "Approved By", "Delivered By", "Received By"]}
            />
            <div className="mt-4 flex items-center justify-between border-t pt-2 text-[10px] text-gray-500">
              {/* Left Side: Generation Date */}
              <p>Generated on: {generateDate}</p>

              {/* Right Side: Powered By */}
              <p>Powered by {poweredBy}</p>
            </div>
          </div>
        </div>
      </div>

      {/* HIDDEN ACTUAL PRINT CONTENT */}
      <div style={{ display: "none" }}>
        <div ref={componentRef} className="receipt-container">
          <style>{getPageMargins()}</style>
          <HeaderCom />
          <h2 className="mb-4 text-center text-lg font-bold">{documentTitle}</h2>
          <TaxPrintTable data={data} />
          <PrintFooter
            className="grid-cols-4"
            title={["Prepared By", "Approved By", "Delivered By", "Received By"]}
          />
          <p className="mt-4 text-right text-xs text-gray-500">Powered by {poweredBy}</p>
        </div>
      </div>
    </>
  );
}