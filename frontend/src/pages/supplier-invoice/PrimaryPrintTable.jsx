import React from "react";

// Columns tailored for Supplier Invoices (Accounting/Verification)
const columns = [
  "SL",
  "Invoice Details",
  "Vendor & Contact",
  "Reference (3-Way Match)",
  "Payment Timeline",
  "Financials",
];

export default function SupplierInvoicePrintTable({ data }) {
  // Compute grand totals for the invoice list
  const grandTotals = data?.reduce(
    (acc, inv) => {
      acc.totalAmount += Number(inv.totalAmount || 0);
      acc.totalBalance += Number(inv.balanceAmount || 0);
      return acc;
    },
    { totalAmount: 0, totalBalance: 0 }
  );

  return (
    <div className="overflow-x-auto rounded-lg shadow-sm">
      <table className="min-w-full divide-y divide-gray-300 border border-gray-300">
        <thead className="bg-gray-100">
          <tr>
            {columns.map((column, i) => (
              <th
                key={i}
                className="border border-gray-300 px-2 py-1 text-left text-xs font-medium uppercase tracking-wider text-gray-600"
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>

        <tbody className="bg-white">
          {data?.map((inv, i) => {
            return (
              <tr key={inv.id || i}>
                {/* SL */}
                <td className="border border-gray-300 px-2 py-1 text-xs text-gray-800 text-center">
                  {i + 1}
                </td>

                {/* Invoice Details */}
                <td className="border border-gray-300 px-2 py-1 text-xs text-gray-800">
                  <p className="font-bold text-emerald-600">{inv.code}</p>
                  <p className="font-medium uppercase text-[10px]">
                    <span className="text-gray-500 font-normal italic">Vendor Inv:</span> {inv.vendorInvoiceNo || "N/A"}
                  </p>
                  <p className="text-[10px] text-gray-500 italic">Created: {inv.date}</p>
                </td>

                {/* Vendor & Contact */}
                <td className="border border-gray-300 px-2 py-1 text-xs text-gray-800">
                  <p className="font-bold">{inv.vendorName}</p>
                  <p className="text-gray-500 text-[10px]">{inv.vendorEmail || "No Email"}</p>
                </td>

                {/* Reference (3-Way Match Linkage) */}
                <td className="border border-gray-300 px-2 py-1 text-xs text-gray-800">
                  <p><span className="text-gray-500">GRN:</span> {inv.grnRef || "N/A"}</p>
                  <p><span className="text-gray-500">PO:</span> {inv.poCode || "N/A"}</p>
                </td>

                {/* Payment Timeline */}
                <td className="border border-gray-300 px-2 py-1 text-xs text-gray-800">
                  <p className="font-medium text-red-600">
                    <span className="text-gray-500 font-normal">Due:</span> {inv.dueDate}
                  </p>
                  <p className="mt-1 text-[9px] font-bold uppercase px-1 inline-block rounded bg-slate-100 border border-slate-200">
                    {inv.status?.replace(/_/g, " ")}
                  </p>
                </td>

                {/* Financials */}
                <td className="border border-gray-300 px-2 py-1 text-xs text-gray-800 text-right">
                  <p className="text-gray-400 text-[10px]">Total: ৳{Number(inv.totalAmount || 0).toLocaleString()}</p>
                  <p className="font-bold text-lg text-emerald-700">
                    ৳{Number(inv.balanceAmount || 0).toLocaleString()}
                  </p>
                  <p className="text-[9px] text-gray-500 uppercase">Balance Due</p>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* Grand Totals Section */}
      <div className="mt-4 overflow-x-auto rounded-lg border border-gray-300 bg-gray-50">
        <table className="min-w-full">
          <tbody>
            <tr className="bg-gray-100 font-bold">
              <td
                colSpan={4}
                className="border border-gray-300 px-4 py-2 text-right text-gray-700 uppercase text-xs"
              >
                Accounts Payable Summary
              </td>
              <td className="border border-gray-300 px-4 py-2 text-right text-sm">
                <div className="flex flex-col">
                  <span className="text-[10px] text-gray-400 font-normal">Accumulated Total: ৳{grandTotals.totalAmount.toLocaleString()}</span>
                  <span className="text-red-700">Total Outstanding: ৳{grandTotals.totalBalance.toLocaleString()}</span>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="mt-2 text-[10px] text-gray-400 italic text-right">
        Invoice Statement Generated on: {new Date().toLocaleString()}
      </div>
    </div>
  );
}