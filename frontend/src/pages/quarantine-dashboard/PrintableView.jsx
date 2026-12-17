import React, { useRef, useState } from "react";
import { useReactToPrint } from "react-to-print";
import { PrinterIcon } from "@heroicons/react/24/solid";
import { CheckIcon, EllipsisVerticalIcon } from "@heroicons/react/20/solid";
import HeaderCom from "./print/HeaderCom.jsx";

const PrintableView = ({
  children,
  selectOption,
  setSelectOption,
  orientation = "portrait",
  setOrientation,
}) => {
  const componentRef = useRef(null);
  const [open, setOpen] = useState(false);

  const chartOptions = ["all", "bar", "pie", "line"];
  const orientationOptions = ["portrait", "landscape"];

  const handlePrint = useReactToPrint({
    contentRef: componentRef,
    documentTitle: "Chart Report",
    pageStyle: `
      @page {
        size: A4 ${orientation};
        margin: 15mm;
      }
      @media print {
        body {
          -webkit-print-color-adjust: exact;
        }
      }
    `,
    onBeforePrint: async () => {
      await new Promise((resolve) => setTimeout(resolve, 400));
    },
  });

  return (
    <div>
      {/* Actions */}
      <div className="relative z-10 mb-4 flex justify-end gap-4 md:px-6 print:hidden">
        <PrinterIcon
          onClick={handlePrint}
          className="hidden h-6 w-6 cursor-pointer text-blue-600 hover:text-green-600 md:block"
        />

        <div className="relative">
          <EllipsisVerticalIcon
            onClick={() => setOpen((prev) => !prev)}
            className="h-6 w-6 cursor-pointer text-gray-600 hover:text-green-600"
          />

          {open && (
            <div className="absolute right-0 mt-2 w-48 rounded-md border bg-white shadow-lg dark:bg-gray-800">
              {/* Chart Type */}
              <div className="border-b px-3 py-2 text-xs font-semibold text-gray-500 dark:text-gray-400">
                Chart Type
              </div>
              {chartOptions.map((option) => (
                <div
                  key={option}
                  onClick={() => {
                    setSelectOption(option);
                    setOpen(false);
                  }}
                  className="flex cursor-pointer items-center justify-between px-4 py-2 text-sm capitalize hover:bg-gray-100 dark:hover:bg-gray-700"
                >
                  {option}
                  {selectOption === option && (
                    <CheckIcon className="h-4 w-4 text-green-600" />
                  )}
                </div>
              ))}

              {/* Orientation */}
              <div className="mt-2 hidden border-t px-3 py-2 text-xs font-semibold text-gray-500 dark:text-gray-400 md:block">
                Orientation
              </div>
              {orientationOptions.map((option) => (
                <div
                  key={option}
                  onClick={() => {
                    setOrientation(option);
                    setOpen(false);
                  }}
                  className="hidden cursor-pointer items-center justify-between px-4 py-2 text-sm capitalize hover:bg-gray-100 dark:hover:bg-gray-700 md:flex"
                >
                  {option}
                  {orientation === option && (
                    <CheckIcon className="h-4 w-4 text-green-600" />
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div
        className={`block rounded-xl bg-white py-4 md:hidden md:p-6 md:py-6 print:p-6 ${
          orientation === "landscape" ? "mx-auto w-full" : "mx-auto w-full"
        }`}
      >
        <div className="hidden print:block">
          <HeaderCom />
        </div>
        {/* Remove fixed height ❌ */}
        <div>{children}</div>
      </div>

      {/* Printable Area */}
      <div className="hidden md:block">
        <div
          ref={componentRef}
          className={`rounded-xl bg-white py-4 md:p-6 md:py-6 print:p-6 ${
            orientation === "landscape"
              ? "mx-auto w-[1120px] print:w-[1120px]"
              : "mx-auto w-[1120px]"
          }`}
        >
          <div className="hidden print:block">
            <HeaderCom />
          </div>
          {/* Remove fixed height ❌ */}
          <div>{children}</div>
        </div>
      </div>
    </div>
  );
};

export default PrintableView;
