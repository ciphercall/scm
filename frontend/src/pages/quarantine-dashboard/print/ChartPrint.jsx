import { useRef, useState, useEffect } from "react";
import { useReactToPrint } from "react-to-print";
import { PrinterIcon } from "@heroicons/react/24/solid";
import { EllipsisVerticalIcon, CheckIcon } from "@heroicons/react/20/solid";
import HeaderCom from "@/components/printing/HeaderCom.jsx";

export default function ChartPrint({
  poweredBy = "Supply Chain",
  children,
  documentTitle,
  orientation = "landscape",
  setOrientation,
}) {
  const componentRef = useRef();
  const dropdownRef = useRef();

  // const [orientation, setOrientation] = useState("landscape");
  const [open, setOpen] = useState(false);

  const printFn = useReactToPrint({
    contentRef: componentRef,
    documentTitle: documentTitle,
    onBeforePrint: async () => {
      return new Promise((resolve) => {
        setTimeout(resolve, 400); // allow chart resize
      });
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
      <div className="relative z-10 mb-4 flex justify-end gap-4 md:px-6 print:hidden">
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

      <div className="relative">
        <div className="rounded-md border border-gray-200 bg-white shadow-md md:m-6">
          {children}
        </div>

        {/* 🔥 IMPORTANT FIX — DO NOT USE display:none */}
        <div className="absolute -top-36 left-0 -z-50 hidden h-[500px] md:block">
          <div ref={componentRef} className="p-4 text-sm text-white">
            <style>{`
                @page { 
                  size: A4 ${orientation}; 
                  margin: 4mm; 
                }
            
                @media print {
                  body { -webkit-print-color-adjust: exact; }
            
                  .chart-box {
                    width: 100% !important;
                    height: 420px !important;
                  }
            
                  canvas {
                    width: 100% !important;
                    height: 400px !important;
                  }
            
                  /* Force black text in print */
                  h4, h1, h2, h3, h5, h6, p, th, td, span, div {
                    color: #000 !important;
                  }
            
                  /* Tables */
                  table { width: 100%; border-collapse: collapse; }
                  th, td { border: 1px solid #000; padding: 4px; }
                  th { background: #eee; font-weight: bold; }
            
                  /* Grid layouts */
                  .print-grid-2 {
                    display: grid;
                    grid-template-columns: 1fr 1fr;
                    gap: 20px;
                  }
            
                  /* Footer */
                  .powered-by { 
                    text-align: right; 
                    font-size: 10px; 
                    margin-top: 10px;
                  }
                }
            `}</style>

            <HeaderCom />
            {children}
            <p className="powered-by hidden print:block">
              Powered by {poweredBy}
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
