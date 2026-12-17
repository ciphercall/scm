import React, { useRef } from "react";
import { useReactToPrint } from "react-to-print";
import { PrinterIcon } from "@heroicons/react/24/solid";
import clsx from "clsx";
import PrintFooter from "@/components/printing/PrintFooter.jsx";

export default function QcParaViewPrints({ data, poweredBy = "Supply chain management" }) {
  const componentRef = useRef();

  const printFn = useReactToPrint({
    contentRef: componentRef,
    documentTitle: `Vendor-${data?.vendorCode || "Details"}`,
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
              <h1 className="text-lg font-bold uppercase underline">Vendor Profile Report</h1>
            </div>

            {/* Basic Information */}
            <Section title="Basic Identification">
              <div className="grid grid-cols-3 gap-y-3 gap-x-4">
                <Info label="Vendor Code" value={data?.vendorCode} />
                <Info label="Legal Name" value={data?.legalName} />
                <Info label="Display Name" value={data?.displayName} />
                <Info label="Category" value={data?.category} className="capitalize" />
                <Info label="Vendor Type" value={data?.type} className="capitalize" />
                <Info label="Status" value={data?.status} className="capitalize font-bold" />
                <Info label="Company" value={data?.company?.name} />
              </div>
            </Section>

            {/* Contact Information */}
            <Section title="Contact Information">
              <div className="grid grid-cols-2 gap-4">
                <Info label="Phone Number" value={data?.contact?.phone || data?.phone} />
                <Info label="Email Address" value={data?.contact?.email || data?.email} />
              </div>
            </Section>

            {/* Compliance & Legal */}
            <Section title="Compliance & Tax Details">
              <div className="grid grid-cols-2 gap-4">
                <Info label="TIN No" value={data?.compliance?.tin || data?.tin_no} />
                <Info label="BIN No" value={data?.compliance?.bin || data?.bin_no} />
                <Info label="VAT No" value={data?.compliance?.vat || data?.vat_no} />
                <Info label="Trade License" value={data?.compliance?.tradeLicense || data?.trade_license_no} />
              </div>
            </Section>

            {/* Commercial Terms */}
            <Section title="Commercial & Risk Terms">
              <div className="grid grid-cols-3 gap-4">
                <Info label="Credit Limit" value={`${data?.credit_limit || 0} ${data?.default_currency || 'BDT'}`} />
                <Info label="Payment Terms" value={`${data?.payment_term_days || 0} Days`} />
                <Info label="Risk Level" value={data?.risk_level} className="capitalize" />
                <Info label="Approval Status" value={data?.approval_status} className="capitalize font-bold text-blue-700" />
              </div>
            </Section>

            {/* Bank Details (If available in your JSON) */}
            {data?.bankDetails && (
              <Section title="Bank Account Information">
                 <div className="grid grid-cols-2 gap-4">
                  <Info label="Bank Name" value={data.bankDetails.bankName} />
                  <Info label="Account No" value={data.bankDetails.accountNo} />
                  <Info label="Branch" value={data.bankDetails.branch} />
                  <Info label="Routing No" value={data.bankDetails.routingNo} />
                </div>
              </Section>
            )}

            {/* Audit Info */}
            <div className="mt-10 flex justify-between border-t pt-4 text-[10px] text-gray-500 italic">
              <div>
                <p>Created By: {data?.audit?.createdBy || data?.crBy || "N/A"}</p>
                <p>Print Date: {new Date().toLocaleString()}</p>
              </div>
              <div className="text-right">
                <p>System ID: {data?.id}</p>
                <p>Powered by {poweredBy}</p>
              </div>
            </div>

            {/* Signature Section */}
            <div className="mt-12">
              <PrintFooter
                className="grid-cols-3"
                title={[
                  "Prepared By",
                  "Verified By",
                  "Management Approval",
                ]}
              />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

/* Updated Helpers for Vendor Context */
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