import { useRef, useState, useEffect } from "react";
import { useReactToPrint } from "react-to-print";
import { PrinterIcon } from "@heroicons/react/24/solid";
import { EllipsisVerticalIcon, CheckIcon } from "@heroicons/react/20/solid";
import HeaderCom from "@/components/printing/HeaderCom.jsx";

export default function ChartPrint({
  poweredBy = "Supply Chain",
  children,
  documentTitle,
  view,
}) {
  const componentRef = useRef();
  const dropdownRef = useRef();
  const [isPrinting, setIsPrinting] = useState(false);

  const [orientation, setOrientation] = useState("landscape");
  const [open, setOpen] = useState(false);

  const printFn = useReactToPrint({
    contentRef: componentRef,
    documentTitle: documentTitle,
    onBeforePrint: async () => {
      return new Promise((resolve) => {
        setIsPrinting(true); // 🔥 trigger re-render for print
        setTimeout(resolve, 500);
      });
    },
    onAfterPrint: () => {
      setIsPrinting(false); // 🔥 reset after print
    },
  });

  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <>
      {/* Buttons */}
      <div className="relative mb-4 flex justify-end gap-4 print:hidden">
        <PrinterIcon
          onClick={printFn}
          className="h-6 w-6 cursor-pointer text-blue-600 hover:text-green-600"
        />

        <div ref={dropdownRef} className="relative">
          <EllipsisVerticalIcon
            onClick={() => setOpen((prev) => !prev)}
            className="h-6 w-6 cursor-pointer text-gray-600 hover:text-green-600 dark:text-gray-400"
          />

          {open && (
            <div className="absolute right-0 mt-2 w-40 rounded-md border bg-white shadow-lg dark:bg-gray-800">
              <button
                onClick={() => {
                  setOrientation("portrait");
                  setOpen(false);
                }}
                className="flex w-full items-center justify-between px-4 py-2 text-sm hover:bg-gray-100 dark:hover:bg-gray-700"
              >
                Portrait
                {orientation === "portrait" && (
                  <CheckIcon className="h-4 w-4 text-green-600" />
                )}
              </button>

              <button
                onClick={() => {
                  setOrientation("landscape");
                  setOpen(false);
                }}
                className="flex w-full items-center justify-between px-4 py-2 text-sm hover:bg-gray-100 dark:hover:bg-gray-700"
              >
                Landscape
                {orientation === "landscape" && (
                  <CheckIcon className="h-4 w-4 text-green-600" />
                )}
              </button>
            </div>
          )}
        </div>
      </div>

      {view}

      {/* Print Area */}
      <div className="hidden print:block">
        <div ref={componentRef} className="p-4 text-sm">
          <style>{`
            @page { 
              size: A4 ${orientation}; 
              margin: 6mm; 
            }
            @media print {
              table { width: 100%; border-collapse: collapse; }
              th, td { border: 1px solid #000; padding: 2px; }
              th { background: #eee; font-weight: bold; }
            }
          `}</style>

          <HeaderCom />
          {typeof children === "function" ? children(isPrinting) : children}

          <p className="mt-6 text-right text-xs">Powered by {poweredBy}</p>
        </div>
      </div>
    </>
  );
}
