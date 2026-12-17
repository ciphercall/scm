import React, { useRef, useState, useEffect } from "react";
import { useReactToPrint } from "react-to-print";
import {
  PrinterIcon,
  EllipsisVerticalIcon,
  CheckIcon,
} from "@heroicons/react/24/solid";

import QcParaPrintTable from "./QcParaPrintTable.jsx";

export default function QcParaPrint({ data, landscape, setLandscape }) {
  const componentRef = useRef();
  const scrollRef = useRef(null);

  const [currentPage, setCurrentPage] = useState(1);
  const totalPages = data?.length || 0;

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);

  const printFn = useReactToPrint({
    contentRef: componentRef,
    documentTitle: `Tax-Report`,
  });

  // Page detection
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

  // Close dropdown
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);

    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <>
      {/* PRINT PREVIEW */}
      <div className="h-[calc(100vh-100px)] bg-gray-500">

        {/* HEADER */}
        <div className="z-5 sticky top-0 bg-gray-600 px-10 py-2">
          <div className="flex items-center justify-between gap-4">

            <div className="text-white">
              Data {currentPage} of {totalPages}
            </div>

            <div className="relative flex items-center gap-4" ref={dropdownRef}>

              <PrinterIcon
                onClick={printFn}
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
                      onClick={() => setLandscape(false)}
                    >
                      Portrait
                      {!landscape && (
                        <CheckIcon className="h-4 w-4 text-green-500" />
                      )}
                    </li>

                    <li
                      className="flex cursor-pointer items-center justify-between px-4 py-2 hover:bg-gray-100"
                      onClick={() => setLandscape(true)}
                    >
                      Landscape
                      {landscape && (
                        <CheckIcon className="h-4 w-4 text-green-500" />
                      )}
                    </li>

                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* PREVIEW BODY */}
        <div
          ref={scrollRef}
          className="h-[calc(100vh-160px)] space-y-10 overflow-y-auto p-4"
        >
          <TaxPrintTable data={data} />
        </div>
      </div>

      {/* HIDDEN PRINT AREA */}
      <div style={{ display: "none" }}>
        <div ref={componentRef}>
          <style>
            {`
            @media print {

              body * { visibility: hidden; }

              .receipt-container * { visibility: visible; }

              .receipt-page {
                page-break-after: always;
                page-break-inside: avoid;
                width: 100%;
                height: 100vh;
                display: flex;
                flex-direction: column;
              }

              .receipt-page:last-child {
                page-break-after: auto;
              }

            }

            @page {
              size: A4 ${landscape ? "landscape" : "portrait"};
              margin: 2mm;
            }
          `}
          </style>

          <div className="receipt-container">
            <QcParaPrintTable data={data} />
          </div>

        </div>
      </div>
    </>
  );
}