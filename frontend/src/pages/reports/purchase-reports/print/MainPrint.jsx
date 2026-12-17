import React, { useRef, useState, useEffect } from "react";
import { useReactToPrint } from "react-to-print";
import TransferReceiveReceipt from "./TransferReceiveReportPrint.jsx";
import {
  PrinterIcon,
  EllipsisVerticalIcon,
  CheckIcon,
  ChevronLeftIcon,
} from "@heroicons/react/24/solid/index.js";

function PrintStyles({ landscape }) {
  return (
    <style>{`
      @page { size: A4 ${landscape ? "landscape" : "portrait"}; margin: 8mm; }
      .transfer-report-document {
        box-sizing: border-box; width: 100%; padding: 14px 16px;
        font-family: Arial, sans-serif; font-size: 11px; color: #111827;
        background: #fff;
      }
      .transfer-report-heading { border-bottom: 2px double #9ca3af; margin-bottom: 12px; padding-bottom: 10px; }
      .transfer-heading-center { text-align: center; }
      .transfer-company-name { font-size: 19px; line-height: 1.3; }
      .transfer-heading-meta { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; margin-top: 12px; }
      .transfer-generated-date { font-size: 10px; }
      .transfer-heading-barcode { width: 240px; max-width: 40%; text-align: right; overflow: hidden; }
      .transfer-heading-barcode svg { display: block; margin-left: auto; max-width: 100%; }
      .transfer-report-table { width: 100%; table-layout: fixed; border-collapse: collapse; font-size: 11px; }
      .transfer-report-table th, .transfer-report-table td {
        white-space: normal; overflow-wrap: anywhere; word-break: break-word;
      }
      .transfer-grand-total { display: table-footer-group; background: #e5e7eb; font-weight: 700; }
      .transfer-report-table thead { display: table-header-group; }
      .transfer-report-table tr { break-inside: avoid; page-break-inside: avoid; }
      @media print {
        html, body { margin: 0 !important; padding: 0 !important; }
        .receipt-container, .receipt-page { width: 100% !important; position: static !important; }
        .receipt-page { break-after: auto; }
        .transfer-report-document { padding: 0 !important; font-size: 10px !important; }
        .transfer-company-name { font-size: 18px !important; }
        .transfer-grand-total { display: table-footer-group !important; }
        .transfer-report-table .transfer-grand-total td {
          font-size: ${landscape ? "13" : "11"}px !important;
          padding: 8px 4px !important;
        }
        .transfer-report-table thead { display: table-header-group !important; }
        .transfer-report-table tr { break-inside: avoid; page-break-inside: avoid; }
      }
    `}</style>
  );
}

export default function TransferReceiveMainPrint({
  data,
  selectedSector,
  poweredBy,
  landscape,
  setLandscape,
  visibleColumns,
  onToggleColumn,
}) {
  const componentRef = useRef(null);
  const dropdownRef = useRef(null);

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [menuView, setMenuView] = useState("main");

  const printFn = useReactToPrint({
    contentRef: componentRef,
    documentTitle: `${selectedSector?.title || "Report"}-${selectedSector?.date || ""}`,
  });

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
        setMenuView("main");
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const reportColumns = selectedSector?.columns || [];

  return (
    <>
      <PrintStyles landscape={landscape} />

      {/* ================= PREVIEW ================= */}
      <div className="relative h-[calc(100vh-100px)] overflow-hidden bg-slate-500">
        {/* Toolbar */}
        <div className="sticky top-0 z-[9999] bg-slate-700 px-6 py-2 shadow-md">
          <div className="flex items-center justify-between gap-4">
            <div className="text-sm font-medium text-white">Preview</div>

            <div ref={dropdownRef} className="relative z-[10000] flex items-center gap-4">
              <PrinterIcon
                onClick={printFn}
                className="h-6 w-6 cursor-pointer text-white hover:text-orange-400"
                title="Print report"
              />

              <EllipsisVerticalIcon
                onClick={() => setDropdownOpen((prev) => !prev)}
                className="h-6 w-6 cursor-pointer text-white hover:text-orange-400"
              />

              {dropdownOpen && (
                <div className="absolute right-0 top-8 z-[10001] max-h-[420px] w-56 overflow-y-auto rounded-md border border-gray-200 bg-white shadow-2xl">
                  {menuView === "main" ? (
                    <ul className="py-1 text-sm text-gray-700">
                      <li
                        className="flex cursor-pointer items-center justify-between px-4 py-2 hover:bg-gray-100"
                        onClick={() => {
                          setLandscape(false);
                          setDropdownOpen(false);
                        }}
                      >
                        Portrait
                        {!landscape && <CheckIcon className="h-4 w-4 text-green-500" />}
                      </li>

                      <li
                        className="flex cursor-pointer items-center justify-between px-4 py-2 hover:bg-gray-100"
                        onClick={() => {
                          setLandscape(true);
                          setDropdownOpen(false);
                        }}
                      >
                        Landscape
                        {landscape && <CheckIcon className="h-4 w-4 text-green-500" />}
                      </li>

                      {reportColumns.length > 0 && (
                        <li
                          className="flex cursor-pointer items-center justify-between px-4 py-2 hover:bg-gray-100"
                          onClick={() => setMenuView("columns")}
                        >
                          Columns
                          <span className="text-gray-400">›</span>
                        </li>
                      )}
                    </ul>
                  ) : (
                    <ul className="py-1 text-sm text-gray-700">
                      <li
                        className="sticky top-0 flex cursor-pointer items-center gap-1 border-b bg-white px-4 py-2 text-xs font-semibold text-gray-500 hover:bg-gray-100"
                        onClick={() => setMenuView("main")}
                      >
                        <ChevronLeftIcon className="h-3 w-3" />
                        Back
                      </li>

                      {reportColumns.map((col) => {
                        const isVisible = visibleColumns?.[col] !== false;
                        return (
                          <li
                            key={col}
                            className="flex cursor-pointer items-center justify-between px-4 py-2 hover:bg-gray-100"
                            onClick={() => onToggleColumn?.(col)}
                          >
                            <span className="pr-3">{col}</span>
                            {isVisible && <CheckIcon className="h-4 w-4 shrink-0 text-green-500" />}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Scrollable report */}
        <div className="h-[calc(100vh-145px)] overflow-auto p-3">
          <div
            className="preview-page mx-auto bg-white shadow-lg"
            style={{ width: "100%", minWidth: landscape ? 1000 : 0 }}
          >
            <TransferReceiveReceipt
              data={data}
              selectedSector={selectedSector}
              poweredBy={poweredBy}
              visibleColumns={visibleColumns}
            />
          </div>
        </div>
      </div>

      {/* ================= PRINT ================= */}
      <div style={{ display: "none" }}>
        <div ref={componentRef}>
          <PrintStyles landscape={landscape} />
          <div className="receipt-container">
            <div className="receipt-page">
              <TransferReceiveReceipt
                data={data}
                selectedSector={selectedSector}
                poweredBy={poweredBy}
                visibleColumns={visibleColumns}
              />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}