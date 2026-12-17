import React, { useRef } from "react";
import { useReactToPrint } from "react-to-print";
import { PrinterIcon } from "@heroicons/react/24/solid";
import clsx from "clsx";
import PrintFooter from "@/components/printing/PrintFooter.jsx";

export default function InventoryViewPrints({ data, poweredBy = "Supply Chain" }) {
  const componentRef = useRef();

  const printFn = useReactToPrint({
    contentRef: componentRef,
    documentTitle: `Inventory-Ref-${data?.id || "Details"}`,
  });

  return (
    <>
      {/* Print Button */}
      <div className="mb-4 flex justify-end p-6">
        <PrinterIcon
          onClick={printFn}
          className="h-7 w-7 cursor-pointer text-blue-600 hover:text-green-600"
        />
      </div>

      {/* Hidden Print Content */}
      <div className="hidden print:block">
        <div ref={componentRef} className="p-4">
          <style>{`
            @page { size: A4 portrait; margin: 10mm; }
            @media print {
              table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
              th, td { border: 1px solid #ccc; padding: 8px; font-size: 12px; }
              th { background: #f2f2f2; text-align: left; }
            }
          `}</style>

          {/* Letterhead */}
          <div className="mb-4 w-full text-center border-b-2 border-black pb-2">
            <h2 className="text-xl font-bold uppercase tracking-wide">
              Supply Chain
            </h2>
            <p className="text-xs">
              <span className="font-semibold">OFFICE:</span> 3 Shahid Tajuddin Ahmed Sharani, Maghbazar, Dhaka-1217.
            </p>
            <p className="text-xs">
              <span className="font-semibold">Phone:</span> 01705-478819 | <span className="font-semibold">IP:</span> 09611-525236
            </p>
          </div>

          <div className="space-y-6 bg-white text-sm text-gray-800">
            {/* Report Title */}
            <div className="text-center">
              <h1 className="text-lg font-bold uppercase underline">Inventory Transaction Report</h1>
            </div>

            {/* Core Inventory Information */}
            <Section title="Product Identification">
              <div className="grid grid-cols-2 gap-y-3 gap-x-4">
                <Info label="Product Name" value={data?.product?.nameEn || data?.product?.name} />
                <Info label="Product ID" value={data?.productId} />
                <Info label="Unit / Category" value={data?.unit?.nameEn || data?.unit?.name} />
                <Info label="Company" value={data?.company?.nameEn || data?.company?.name} />
              </div>
            </Section>

            {/* Transaction Details */}
            <Section title="Stock & Transaction Details">
              <div className="grid grid-cols-3 gap-4">
                <Info 
                   label="Quantity" 
                   value={`${Number(data?.quantity || 0).toLocaleString()} Units`} 
                   className="font-bold text-blue-800"
                />
                <Info label="Transaction Date" value={data?.date} />
                <Info label="Sales Endpoint" value={data?.salesEndpoint?.name || data?.sales_endpoint_id || "N/A"} />
              </div>
            </Section>

            {/* Status & Approvals */}
            <Section title="Validation & Status">
              <div className="grid grid-cols-2 gap-4">
                <Info label="Current Status" value={data?.status || "Active"} className="capitalize font-bold" />
                <Info label="Approval Status" value={data?.approvedBy ? "Approved" : "Pending"} className="capitalize italic" />
              </div>
            </Section>

            {/* Audit Info */}
            <div className="mt-10 flex justify-between border-t pt-4 text-[10px] text-gray-500 italic">
              <div>
                <p>Created By: {data?.createdBy?.name || data?.crBy || "N/A"}</p>
                <p>Approved By: {data?.approvedBy?.name || "Pending"}</p>
                <p>Print Date: {new Date().toLocaleString()}</p>
              </div>
              <div className="text-right">
                <p>Transaction ID: INV-{data?.id}</p>
                <p>Powered by {poweredBy}</p>
              </div>
            </div>

            {/* Signature Section */}
            <div className="mt-12">
              <PrintFooter
                className="grid-cols-3"
                title={[
                  "Store Officer",
                  "Inventory Manager",
                  "Accounts Department",
                ]}
              />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

/* Updated Helpers */
function Info({ label, value, className }) {
  return (
    <div className="border-b border-gray-100 pb-1">
      <p className="text-[10px] uppercase text-gray-500 font-semibold">{label}</p>
      <p className={clsx("text-sm text-gray-900", className)}>{value || "N/A"}</p>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div className="space-y-3 border border-gray-200 p-3 rounded-md">
      <h3 className="text-xs font-bold uppercase bg-gray-50 -mt-6 ml-2 px-2 w-fit text-gray-600 border border-gray-200">
        {title}
      </h3>
      {children}
    </div>
  );
}