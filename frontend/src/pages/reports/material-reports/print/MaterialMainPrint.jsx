import React, { useRef, useState, useEffect } from "react";
import { useReactToPrint } from "react-to-print";
import MaterialReceipt from "./MaterialReceiptPrint.jsx";
import {
  PrinterIcon,
  EllipsisVerticalIcon,
  CheckIcon,
  ChevronLeftIcon,
} from "@heroicons/react/24/solid/index.js";

const REPORT_MODES = ["material-report"];

export default function MaterialMainPrint({
  data,
  selectedSector,
  poweredBy,
  landscape,
  setLandscape,
  visibleColumns,
  onToggleColumn,
}) {
  const isReportMode =
    REPORT_MODES.includes(poweredBy) ||
    Array.isArray(selectedSector?.columns);

  const componentRef = useRef(null);
  const dropdownRef = useRef(null);

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [menuView, setMenuView] = useState("main");

  const printFn = useReactToPrint({
    contentRef: componentRef,
    documentTitle: `${selectedSector?.title || "Report"}-${
      selectedSector?.date || ""
    }`,
  });

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target)
      ) {
        setDropdownOpen(false);
        setMenuView("main");
      }
    };

    document.addEventListener("mousedown", handleClickOutside);

    return () =>
      document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const reportColumns = selectedSector?.columns || [];

  return (
    <>
      <style>{`
            @page { size: A4 ${landscape ? "landscape" : "portrait"}; margin: 8mm; }
            .material-report-document {
              box-sizing: border-box; width: 100%; padding: 14px 16px;
              font-family: Arial, sans-serif; font-size: 11px; color: #111827;
              background: #fff;
            }
            .material-report-heading { border-bottom: 2px double #9ca3af; margin-bottom: 12px; padding-bottom: 10px; }
            .material-heading-center { text-align: center; }
            .material-company-name { font-size: 19px; line-height: 1.3; }
            .material-heading-meta { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; margin-top: 12px; }
            .material-generated-date { font-size: 10px; }
            .material-heading-barcode { width: 240px; max-width: 40%; text-align: right; overflow: hidden; }
            .material-heading-barcode svg { display: block; margin-left: auto; max-width: 100%; }
            .material-report-table {
              width: 100%;
              table-layout: fixed;
              border-collapse: collapse;
              font-size: 11px;
            }

            
            .material-grand-total { display: table-footer-group; background: #e5e7eb; font-weight: 700; }
            .material-report-table thead { display: table-header-group; }
            .material-report-table tr { break-inside: avoid; page-break-inside: avoid; }
            @media print {
              html, body { margin: 0 !important; padding: 0 !important; }
              .receipt-container, .receipt-page { width: 100% !important; position: static !important; }
              .receipt-page { break-after: auto; }
              .material-report-document { padding: 0 !important; font-size: 10px !important; }
              .material-company-name { font-size: 18px !important; }
              .material-report-table th,
              .material-report-table td {
                font-size: 12px;
                padding: 6px 4px;
                line-height: 1.45;
                white-space: normal;
                overflow-wrap: anywhere;
                word-break: break-word;
              }
              .material-grand-total { display: table-footer-group !important; }
              .material-report-table .material-grand-total td {
                font-size: ${landscape ? "13" : "11"}px !important;
                padding: 8px 4px !important;
              }
              .material-report-table thead { display: table-header-group !important; }
              .material-report-table tr { break-inside: avoid; page-break-inside: avoid; }
            }
      `}</style>
      {/* ================= PREVIEW ================= */}
      <div className="relative h-[calc(100vh-100px)] overflow-hidden bg-slate-500">
        {/* Toolbar */}
        <div className="sticky top-0 z-[9999] bg-slate-700 px-6 py-2 shadow-md">
          <div className="flex items-center justify-between gap-4">
            <div className="text-sm font-medium text-white">
              Preview
            </div>

            <div
              ref={dropdownRef}
              className="relative z-[10000] flex items-center gap-4"
            >
              <PrinterIcon
                onClick={printFn}
                className="h-6 w-6 cursor-pointer text-white hover:text-orange-400"
                title="Print report"
              />

              <EllipsisVerticalIcon
                onClick={() =>
                  setDropdownOpen((prev) => !prev)
                }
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
                        Landscape

                        {landscape && (
                          <CheckIcon className="h-4 w-4 text-green-500" />
                        )}
                      </li>

                      {reportColumns.length > 0 && (
                        <li
                          className="flex cursor-pointer items-center justify-between px-4 py-2 hover:bg-gray-100"
                          onClick={() =>
                            setMenuView("columns")
                          }
                        >
                          Columns

                          <span className="text-gray-400">
                            ›
                          </span>
                        </li>
                      )}
                    </ul>
                  ) : (
                    <ul className="py-1 text-sm text-gray-700">
                      <li
                        className="sticky top-0 flex cursor-pointer items-center gap-1 border-b bg-white px-4 py-2 text-xs font-semibold text-gray-500 hover:bg-gray-100"
                        onClick={() =>
                          setMenuView("main")
                        }
                      >
                        <ChevronLeftIcon className="h-3 w-3" />
                        Back
                      </li>

                      {reportColumns.map((col) => {
                        const isVisible =
                          visibleColumns?.[col] !== false;

                        return (
                          <li
                            key={col}
                            className="flex cursor-pointer items-center justify-between px-4 py-2 hover:bg-gray-100"
                            onClick={() =>
                              onToggleColumn?.(col)
                            }
                          >
                            <span className="pr-3">
                              {col}
                            </span>

                            {isVisible && (
                              <CheckIcon className="h-4 w-4 shrink-0 text-green-500" />
                            )}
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
          <div className="preview-page mx-auto w-full min-w-0 bg-white shadow-lg">
            <MaterialReceipt
              data={data}
              selectedSector={selectedSector}
              poweredBy={poweredBy}
              visibleColumns={visibleColumns}
              landscape={landscape}
            />
          </div>
        </div>
      </div>

      {/* ================= PRINT ================= */}
      <div style={{ display: "none" }}>
        <div ref={componentRef}>
          <style>{`
            @page { size: A4 ${landscape ? "landscape" : "portrait"}; margin: 8mm; }
            .material-report-document {
              box-sizing: border-box; width: 100%; padding: 14px 16px;
              font-family: Arial, sans-serif; font-size: 11px; color: #111827;
              background: #fff;
            }
            .material-report-heading { border-bottom: 2px double #9ca3af; margin-bottom: 12px; padding-bottom: 10px; }
            .material-heading-center { text-align: center; }
            .material-company-name { font-size: 19px; line-height: 1.3; }
            .material-heading-meta { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; margin-top: 12px; }
            .material-generated-date { font-size: 10px; }
            .material-heading-barcode { width: 240px; max-width: 40%; text-align: right; overflow: hidden; }
            .material-heading-barcode svg { display: block; margin-left: auto; max-width: 100%; }
            .material-report-table { width: 100%; table-layout: fixed; border-collapse: collapse; font-size: 12px; }
            .material-report-table th, .material-report-table td {
              font-size: 12px; padding: 5px 4px; white-space: normal;
              overflow-wrap: anywhere; word-break: break-word;
            }
            .material-grand-total { display: table-row-group; background: #e5e7eb; font-weight: 700; }
            .material-report-table thead { display: table-header-group; }
            .material-report-table tr { break-inside: avoid; page-break-inside: avoid; }
            @media print {
              html, body { margin: 0 !important; padding: 0 !important; }
              .receipt-container, .receipt-page { width: 100% !important; position: static !important; }
              .receipt-page { break-after: auto; }
              .material-report-document { padding: 0 !important; font-size: 10px !important; }
              .material-company-name { font-size: 18px !important; }
              .material-report-table th,
              .material-report-table td {
                font-size: ${landscape ? "12" : "11"}px !important;
                padding: 5px 3px !important;
                line-height: 1.4 !important;
              }
              .material-report-table thead { display: table-header-group !important; }
              .material-grand-total { display: table-row-group !important; }
              .material-report-table tr { break-inside: avoid; page-break-inside: avoid; }
            }
          `}</style>

          <div className="receipt-container">
            <div className="receipt-page">
              <MaterialReceipt
                data={data}
                selectedSector={selectedSector}
                poweredBy={poweredBy}
                visibleColumns={visibleColumns}
                landscape={landscape}
              />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}