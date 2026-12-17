import React, { useRef, useState, useEffect } from "react";
import { useReactToPrint } from "react-to-print";
import Receipt from "./ProductionPrint.jsx";
import {
  PrinterIcon,
  EllipsisVerticalIcon,
  CheckIcon,
  ChevronLeftIcon,
  TagIcon,
} from "@heroicons/react/24/solid/index.js";
import BarcodeStickerModal from "@/components/printing/BarcodeStickerModal";

/**
 * Preview + print wrapper, same behaviour as the procurement MainPrint
 * (printer icon, portrait / landscape, per-column toggle, barcode stickers),
 * but columns are objects { key, label, type } coming from the API.
 */
export default function ProductionMainPrint({
  data,
  selectedSector,
  landscape,
  setLandscape,
  visibleColumns,
  onToggleColumn,
}) {
  const componentRef = useRef();

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [menuView, setMenuView] = useState("main"); // "main" | "columns"
  const dropdownRef = useRef(null);
  const [stickerModalOpen, setStickerModalOpen] = useState(false);

  const printFn = useReactToPrint({
    contentRef: componentRef,
    documentTitle: `${selectedSector?.title || "Production Report"}-${selectedSector?.date || ""}`,
  });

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

  const reportColumns = selectedSector?.columns || [];

  return (
    <>
      {/* Preview */}
      <div className="h-[calc(100vh-100px)] bg-gray-500">
        <div className="z-30 sticky top-0 bg-gray-600 px-10 py-2">
          <div className="flex items-center justify-between gap-4">
            <div className="text-white">Preview</div>
            <div className="relative flex items-center gap-4" ref={dropdownRef}>
              {selectedSector?.barcodeValue && (
                <TagIcon
                  onClick={() => setStickerModalOpen(true)}
                  className="h-6 w-6 cursor-pointer text-white"
                  title="Print barcode stickers"
                />
              )}
              <PrinterIcon onClick={printFn} className="h-6 w-6 cursor-pointer text-white" title="Print / Save as PDF" />
              <EllipsisVerticalIcon
                onClick={() => setDropdownOpen((prev) => !prev)}
                className="h-6 w-6 cursor-pointer text-white"
              />

              {dropdownOpen && (
                <div className="absolute right-0 top-8 z-[100] w-56 rounded-md bg-white shadow-lg max-h-80 overflow-y-auto">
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
                        className="flex cursor-pointer items-center gap-1 px-4 py-2 text-xs font-semibold text-gray-400 hover:bg-gray-100"
                        onClick={() => setMenuView("main")}
                      >
                        <ChevronLeftIcon className="h-3 w-3" />
                        Back
                      </li>
                      {reportColumns.map((col) => {
                        const isVisible = visibleColumns?.[col.key] !== false;
                        return (
                          <li
                            key={col.key}
                            className="flex cursor-pointer items-center justify-between px-4 py-2 hover:bg-gray-100"
                            onClick={() => onToggleColumn?.(col.key)}
                          >
                            {col.label}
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

        <div className="h-[calc(100vh-160px)] overflow-auto">
          <div className="preview-page">
            <Receipt data={data} selectedSector={selectedSector} visibleColumns={visibleColumns} />
          </div>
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
                .receipt-page { width: 100%; }
              }
              @page { size: A4 ${landscape ? "landscape" : "portrait"}; margin: 6mm; }
            `}
          </style>

          <div className="receipt-container">
            <div className="receipt-page">
              <Receipt data={data} selectedSector={selectedSector} visibleColumns={visibleColumns} />
            </div>
          </div>
        </div>
      </div>

      {/* Barcode sticker sheet: one barcode per report run */}
      <BarcodeStickerModal
        open={stickerModalOpen}
        onClose={() => setStickerModalOpen(false)}
        barcodeValue={selectedSector?.barcodeValue}
        barcodeLabel={selectedSector?.title}
        title={selectedSector?.title}
      />
    </>
  );
}
