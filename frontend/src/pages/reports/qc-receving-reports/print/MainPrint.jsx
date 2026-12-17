import React, { useRef, useState, useEffect } from "react";
import { useReactToPrint } from "react-to-print";
import Receipt from "./Print.jsx";
import {
  PrinterIcon,
  EllipsisVerticalIcon,
  CheckIcon,
  ChevronLeftIcon,
  TagIcon,
} from "@heroicons/react/24/solid/index.js";
import BarcodeStickerModal from "@/components/printing/BarcodeStickerModal";

const REPORT_MODES = ["procurement", "qc_receiving"];

export default function MainPrint({
  data,
  selectedSector,
  poweredBy,
  landscape,
  setLandscape,
  printLevel,
  visibleColumns,
  onToggleColumn,
}) {
  // Report mode is detected two ways so a stale/mismatched `poweredBy`
  // string can never silently blank the whole preview+print output:
  // 1) poweredBy is one of the known report keys, OR
  // 2) selectedSector carries a `columns` array — only report-style
  //    callers (procurement reports, etc.) ever set that.
  const isReportMode =
    REPORT_MODES.includes(poweredBy) || Array.isArray(selectedSector?.columns);

  // TEMP DIAGNOSTIC — remove once the blank-preview issue is confirmed fixed.
  console.log("[MainPrint diag]", {
    poweredBy,
    isReportMode,
    dataLength: Array.isArray(data) ? data.length : "not an array",
    selectedSectorColumns: selectedSector?.columns,
  });

  const componentRef = useRef();
  const scrollRef = useRef(null);

  const [currentPage, setCurrentPage] = useState(1);
  const totalPages = isReportMode ? 1 : data?.length || 0;

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [menuView, setMenuView] = useState("main"); // "main" | "columns"
  const dropdownRef = useRef(null);
  const [stickerModalOpen, setStickerModalOpen] = useState(false);

  const printFn = useReactToPrint({
    contentRef: componentRef,
    documentTitle: isReportMode
      ? `${selectedSector?.title || "Report"}-${selectedSector?.date || ""}`
      : `Receipt-${data?.mainDelivery?.id}`,
  });

  // Handle scroll page detection (delivery challan/invoice pagination only)
  useEffect(() => {
    if (isReportMode) return;

    const handleScroll = () => {
      if (!scrollRef.current) return;

      const container = scrollRef.current;
      const pages = container.querySelectorAll(".preview-page");

      let page = 1;
      for (let i = 0; i < pages.length; i++) {
        const rect = pages[i].getBoundingClientRect();
        const containerRect = container.getBoundingClientRect();

        if (rect.top <= containerRect.top + 10) {
          page = i + 1;
        }
      }

      setCurrentPage(page <= totalPages ? page : totalPages);
    };

    const el = scrollRef.current;
    el?.addEventListener("scroll", handleScroll);

    return () => el?.removeEventListener("scroll", handleScroll);
  }, [totalPages, isReportMode]);

  // Close dropdown on outside click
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

  // Filter main and sub deliveries (delivery challan/invoice mode only)
  const getFilteredData = (item, badgeType) => {
    if (!item) return null;

    const main =
      item?.mainDelivery ||
      (item?.deliveries || []).find((d) => d?.role === "main");
    const subs =
      item?.subDeliveries ||
      (item?.deliveries || []).filter((d) => d?.role === "sub");

    if (badgeType === "main") {
      return { ...item, mainDelivery: main, subDeliveries: [] };
    } else if (badgeType === "sub") {
      return { ...item, mainDelivery: null, subDeliveries: subs };
    }

    return item;
  };

  const reportColumns = selectedSector?.columns || [];

  return (
    <>
      {/* PrintPreview content */}
      <div className="h-[calc(100vh-100px)] bg-gray-500">
        <div className="z-30 sticky top-0 bg-gray-600 px-10 py-2">
          <div className="flex items-center justify-between gap-4">
            <div className="text-white">
              {isReportMode ? "Preview" : `Page ${currentPage} of ${totalPages}`}
            </div>
            <div className="relative flex items-center gap-4" ref={dropdownRef}>
              {isReportMode && selectedSector?.barcodeValue && (
                <TagIcon
                  onClick={() => setStickerModalOpen(true)}
                  className="h-6 w-6 cursor-pointer text-white"
                  title="Print barcode stickers"
                />
              )}
              <PrinterIcon
                onClick={printFn}
                className="h-6 w-6 cursor-pointer text-white"
              />
              <EllipsisVerticalIcon
                onClick={() => setDropdownOpen((prev) => !prev)}
                className="h-6 w-6 cursor-pointer text-white"
              />

              {dropdownOpen && (
                <div className="absolute right-0 top-8 z-[100] w-48 rounded-md bg-white shadow-lg max-h-80 overflow-y-auto">
                  {menuView === "main" ? (
                    <ul className="py-1 text-sm text-gray-700">
                      <li
                        className="flex cursor-pointer items-center justify-between px-4 py-2 hover:bg-gray-100"
                        onClick={() => setLandscape(false)}
                      >
                        Portrait
                        {!landscape && <CheckIcon className="h-4 w-4 text-green-500" />}
                      </li>
                      <li
                        className="flex cursor-pointer items-center justify-between px-4 py-2 hover:bg-gray-100"
                        onClick={() => setLandscape(true)}
                      >
                        Landscape
                        {landscape && <CheckIcon className="h-4 w-4 text-green-500" />}
                      </li>
                      {isReportMode && reportColumns.length > 0 && (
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
                        className="flex cursor-pointer items-center gap-1 px-4 py-2 text-xs font-semibold text-gray-400 hover:bg-gray-100"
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
                            {col}
                            {isVisible && <CheckIcon className="h-4 w-4 text-green-500" />}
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

        <div ref={scrollRef} className="h-[calc(100vh-160px)] overflow-y-auto">
          {/* Report preview (procurement reports etc.) - single continuous document */}
          {isReportMode && (
            <div className="preview-page">
              <Receipt
                data={data}
                selectedSector={selectedSector}
                poweredBy={poweredBy}
                visibleColumns={visibleColumns}
              />
            </div>
          )}

          {/* challan and invoice preview */}
          {!isReportMode &&
            (poweredBy === "ইনভয়েস" || poweredBy === "চালান") &&
            data?.length > 0 &&
            data?.map((item, index) => {
              const main =
                item?.mainDelivery ||
                (item?.deliveries || []).find((d) => d?.role === "main");
              const subs =
                item?.subDeliveries ||
                (item?.deliveries || []).filter((d) => d?.role === "sub");

              if (!main && (!subs || !subs.length)) return null;

              return (
                <div key={index} className="space-y-10">
                  {main?.receiverType === "main" && (
                    <div className="preview-page"></div>
                  )}

                  {Array.isArray(subs) &&
                    subs.map((sub, subIndex) => (
                      <div key={`sub-${subIndex}`} className="preview-page"></div>
                    ))}
                </div>
              );
            })}
        </div>
      </div>

      {/* Print content (hidden) */}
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
                .receipt-page:last-child { page-break-after: auto; }
              }
              @page { size: A4 ${landscape ? "landscape" : "portrait"}; margin: 2mm; }
            `}
          </style>

          <div className="receipt-container">
            {isReportMode && (
              <div className="receipt-page">
                <Receipt
                  data={data}
                  selectedSector={selectedSector}
                  poweredBy={poweredBy}
                  visibleColumns={visibleColumns}
                />
              </div>
            )}

            {!isReportMode &&
              (poweredBy === "ইনভয়েস" || poweredBy === "চালান") &&
              data?.map((item, index) => {
                const main =
                  item?.mainDelivery ||
                  (item?.deliveries || []).find((d) => d?.role === "main");
                const subs =
                  item?.subDeliveries ||
                  (item?.deliveries || []).filter((d) => d?.role === "sub");

                return (
                  <React.Fragment key={index}>
                    {main?.receiverType === "main" && (
                      <div className="receipt-page">
                        <Receipt
                          data={getFilteredData(item, "main")}
                          selectedSector={selectedSector}
                          poweredBy={poweredBy}
                          badge="মেইন"
                        />
                      </div>
                    )}

                    {Array.isArray(subs) &&
                      subs.map((sub, subIndex) => (
                        <div key={`sub-print-${subIndex}`} className="receipt-page"></div>
                      ))}
                  </React.Fragment>
                );
              })}

            {printLevel && <div className="receipt-page"></div>}
          </div>
        </div>
      </div>

      {/* Barcode sticker sheet — only relevant for report mode, where a
          barcodeValue is generated per search/filter run */}
      {isReportMode && (
        <BarcodeStickerModal
          open={stickerModalOpen}
          onClose={() => setStickerModalOpen(false)}
          barcodeValue={selectedSector?.barcodeValue}
          barcodeLabel={selectedSector?.title}
          title={selectedSector?.title}
        />
      )}
    </>
  );
}