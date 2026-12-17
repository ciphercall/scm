import React from "react";

const columns = ["SL", "Quotation Info", "Vendor Details", "Reference", "Financials", "Status"];

export default function QuotationPrintTable({ data }) {
  const totalValue = data?.reduce((sum, q) => sum + Number(q.totalAmount || 0), 0);

  return (
    <div className="overflow-x-auto rounded-lg shadow-sm">
      <table className="min-w-full divide-y divide-gray-300 border border-gray-300">
        <thead className="bg-gray-100">
          <tr>
            {columns.map((col, i) => (
              <th key={i} className="border border-gray-300 px-2 py-1 text-left text-xs font-medium uppercase text-gray-600">
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="bg-white">
          {data?.map((q, i) => (
            <tr key={q.id || i}>
              <td className="border border-gray-300 px-2 py-1 text-xs text-center">{i + 1}</td>
              <td className="border border-gray-300 px-2 py-1 text-xs">
                <p className="font-bold text-blue-600">{q.code}</p>
                <p className="text-gray-500">Date: {q.date}</p>
                <p className="text-[10px] text-red-500 font-medium">Valid: {q.validUntil}</p>
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs font-medium">
                {q.vendorName}
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs">
                <p className="text-gray-500 uppercase text-[9px]">Linked RFQ:</p>
                <p className="font-semibold">{q.rfqRef || "Direct Quote"}</p>
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs text-right">
                <p className="font-bold">৳{Number(q.totalAmount || 0).toLocaleString()}</p>
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs uppercase font-semibold">
                {q.status}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot className="bg-gray-50 font-bold">
          <tr>
            <td colSpan={4} className="border border-gray-300 px-2 py-2 text-right text-xs uppercase text-gray-500">Total Group Value</td>
            <td className="border border-gray-300 px-2 py-2 text-right text-sm text-blue-700">৳{totalValue.toLocaleString()}</td>
            <td className="border border-gray-300"></td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}