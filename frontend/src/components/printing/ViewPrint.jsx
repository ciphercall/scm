import { useRef } from "react";
import { useReactToPrint } from "react-to-print";
import { PrinterIcon } from "@heroicons/react/24/solid";
import HeaderCom from "@/components/printing/HeaderCom.jsx";

export default function ViewPrint({
  poweredBy = "SCM",
  children,
  documentTitle,
  view,
}) {
  const componentRef = useRef();

  const printFn = useReactToPrint({
    contentRef: componentRef,
    documentTitle: documentTitle,
  });

  return (
    <>
      {/* Print Button */}
      <div className="mb-4 flex justify-end print:hidden">
        <PrinterIcon
          onClick={printFn}
          className="h-7 w-7 cursor-pointer text-blue-600 hover:text-green-600"
        />
      </div>

      {/* Screen MaintenanceView */}
      {view}

      {/* ------------------------------------- */}
      {/* 2️⃣ PRINT UI ONLY                       */}
      {/* ------------------------------------- */}
      <div className="hidden print:block">
        <div ref={componentRef} className="p-4 text-sm">
          <style>{`
            @page { size: A4 portrait; margin: 6mm; }
            @media print {
              table { width: 100%; border-collapse: collapse; }
              th, td { border: 1px solid #000; padding: 6px; }
              th { background: #eee; font-weight: bold; }
              h2, h3 { margin-top: 10px; margin-bottom: 5px; }
            }
          `}</style>

          <HeaderCom />

          {children}

          <p className="mt-6 text-right text-xs">Powered by {poweredBy}</p>
        </div>
      </div>
    </>
  );
}
