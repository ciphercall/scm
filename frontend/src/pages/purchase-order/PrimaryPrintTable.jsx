import React from "react";

const columns = [
  "SL",
  "PO Details",
  "Vendor Information",
  "Timeline",
  "Financials",
  "Status",
];

export default function PoPrintTable({ data }) {
  // Calculate the grand total of all filtered POs
  const grandTotal = data?.reduce((sum, po) => sum + Number(po.totalAmount || 0), 0);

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
          {data?.map((po, i) => (
            <tr key={po.id || i}>
              <td className="border border-gray-300 px-2 py-1 text-xs text-center">{i + 1}</td>
              
              <td className="border border-gray-300 px-2 py-1 text-xs">
                <p className="font-bold text-green-600">{po.code}</p>
                <p className="font-medium text-gray-700">{po.title || "Purchase Order"}</p>
                <p className="text-[10px] text-gray-500">Ref: {po.quotationRef || "N/A"}</p>
              </td>

              <td className="border border-gray-300 px-2 py-1 text-xs">
                <p className="font-bold text-gray-800">{po.vendorName}</p>
                <p className="text-gray-500 text-[10px]">{po.vendorContact || "No contact listed"}</p>
              </td>

              <td className="border border-gray-300 px-2 py-1 text-xs">
                <p><span className="text-gray-500">PO Date:</span> {po.date}</p>
                <p className="text-blue-600 font-medium">
                  <span className="text-gray-500">Delivery:</span> {po.expectedDelivery}
                </p>
              </td>

              <td className="border border-gray-300 px-2 py-1 text-xs text-right">
                <p className="font-bold text-gray-800">
                  ৳{Number(po.totalAmount || 0).toLocaleString()}
                </p>
              </td>

              <td className="border border-gray-300 px-2 py-1 text-xs text-center">
                <span className="uppercase font-semibold px-2 py-0.5 rounded bg-gray-100 text-gray-700">
                  {po.status?.replace(/_/g, " ")}
                </span>
              </td>
            </tr>
          ))}
        </tbody>

        {/* --- GRAND TOTAL FOOTER --- */}
        <tfoot className="bg-gray-50 font-bold">
          <tr>
            <td colSpan={4} className="border border-gray-300 px-4 py-2 text-right text-xs uppercase text-gray-600">
              Grand Total (All Records)
            </td>
            <td className="border border-gray-300 px-2 py-2 text-right text-sm text-green-700">
              ৳{grandTotal?.toLocaleString()}
            </td>
            <td className="border border-gray-300 bg-gray-100"></td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}