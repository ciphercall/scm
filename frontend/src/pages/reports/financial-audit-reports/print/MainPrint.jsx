import React, { useRef, useState, useEffect } from "react";
import { useReactToPrint } from "react-to-print";
import Receipt from "./Print.jsx";
import {
  PrinterIcon,
  EllipsisVerticalIcon,
  CheckIcon,
} from "@heroicons/react/24/solid/index.js";

export default function MainPrint({
  data,
  selectedSector,
  poweredBy,
  landscape,
  setLandscape,
  printLevel,
}) {
  console.log("data", data);
  const componentRef = useRef();
  const scrollRef = useRef(null);

  const [currentPage, setCurrentPage] = useState(1);
  const totalPages = data?.length || 0;

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);

  // React to print
  const printFn = useReactToPrint({
    contentRef: componentRef,
    documentTitle: `Receipt-${data?.mainDelivery?.id}`,
  });

  // Handle scroll page detection
  useEffect(() => {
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

  // Filter main and sub deliveries
  const getFilteredData = (item, badgeType) => {
    if (!item) return null;

    const main =
      item?.mainDelivery ||
      (item?.deliveries || []).find((d) => d?.role === "main");
    const subs =
      item?.subDeliveries ||
      (item?.deliveries || []).filter((d) => d?.role === "sub");

    if (badgeType === "main") {
      return {
        ...item,
        mainDelivery: main,
        subDeliveries: [], // Clear sub deliveries for main preview
      };
    } else if (badgeType === "sub") {
      return {
        ...item,
        mainDelivery: null, // Clear main delivery for sub preview
        subDeliveries: subs,
      };
    }

    return item;
  };

  return (
    <>
      {/* PrintPreview content */}
      <div className="h-[calc(100vh-100px)] bg-gray-500">
        <div className="z-5 sticky top-0 bg-gray-600 px-10 py-2">
          <div className="flex items-center justify-between gap-4">
            <div className="text-white">
              Page {currentPage} of {totalPages}
            </div>
            <div className="relative flex items-center gap-4" ref={dropdownRef}>
              <PrinterIcon
                onClick={printFn}
                className="h-6 w-6 cursor-pointer text-white"
              />
              {/* Dropdown toggle */}
              <EllipsisVerticalIcon
                onClick={() => setDropdownOpen((prev) => !prev)}
                className="h-6 w-6 cursor-pointer text-white"
              />

              {/* Dropdown menu */}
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

        {/* Attach scrollRef here */}
        <div ref={scrollRef} className="h-[calc(100vh-160px)] overflow-y-auto">
          {/* challan and invoice preview */}
          {(poweredBy === "ইনভয়েস" || poweredBy === "চালান") &&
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
                  {/* Main Delivery Preview */}
                  {main?.receiverType === "main" && (
                    <div className="preview-page"></div>
                  )}

                  {/* Sub Deliveries Preview - Each on own page */}
                  {Array.isArray(subs) &&
                    subs.map((sub, subIndex) => (
                      <div
                        key={`sub-${subIndex}`}
                        className="preview-page"
                      ></div>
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
            {/* challan and invoice print */}
            {(poweredBy === "ইনভয়েস" || poweredBy === "চালান") &&
              data?.map((item, index) => {
                const main =
                  item?.mainDelivery ||
                  (item?.deliveries || []).find((d) => d?.role === "main");
                const subs =
                  item?.subDeliveries ||
                  (item?.deliveries || []).filter((d) => d?.role === "sub");

                return (
                  <React.Fragment key={index}>
                    {/* Main Delivery Print - Only show if receiverType is 'main' */}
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

                    {/* Sub Deliveries Print */}
                    {Array.isArray(subs) &&
                      subs.map((sub, subIndex) => (
                        <div
                          key={`sub-print-${subIndex}`}
                          className="receipt-page"
                        ></div>
                      ))}
                  </React.Fragment>
                );
              })}

            {/* delivery print */}
            {printLevel && <div className="receipt-page"></div>}
          </div>
        </div>
      </div>
    </>
  );
}
