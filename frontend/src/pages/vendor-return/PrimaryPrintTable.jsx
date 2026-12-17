import React from "react";

const columns = ["SL", "RTV Details", "Vendor & Sector", "Reason", "Value", "Status"];

export default function VendorReturnPrintTable({ data }) {
  const currencyFmt = (v) => `৳${Number(v || 0).toLocaleString("en-BD")}`;

  return (
    <div className="overflow-x-auto rounded-lg border border-gray-300">
      <table className="min-w-full divide-y divide-gray-300 text-[11px]">
        <thead className="bg-gray-50 font-bold uppercase text-gray-600">
          <tr>
            {columns.map((col, i) => (
              <th key={i} className="px-3 py-2 text-left border-r border-gray-300 last:border-0">
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="bg-white divide-y divide-gray-200">
          {data?.map((item, i) => (
            <tr key={item.id || i}>
              <td className="px-3 py-2 text-center border-r border-gray-200">{i + 1}</td>
              <td className="px-3 py-2 border-r border-gray-200">
                <p className="font-bold text-rose-700">{item.code}</p>
                <p className="text-[9px] text-gray-400">{item.returnDate}</p>
              </td>
              <td className="px-3 py-2 border-r border-gray-200">
                <p className="font-medium text-gray-900">{item.vendorName}</p>
                <p className="text-[9px] text-gray-500">{item.sectorName}</p>
              </td>
              <td className="px-3 py-2 border-r border-gray-200 capitalize">
                {item.returnReason?.replace(/_/g, " ")}
              </td>
              <td className="px-3 py-2 border-r border-gray-200 font-bold">
                <p>{currencyFmt(item.totalValue)}</p>
                <p className="text-[9px] text-gray-400 font-normal">Qty: {item.totalQty}</p>
              </td>
              <td className="px-3 py-2">
                <span className={`inline-block rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                  item.status === 'closed' || item.status === 'credit_received' 
                  ? 'bg-green-100 text-green-700' 
                  : 'bg-rose-100 text-rose-700'
                }`}>
                  {item.status?.replace(/_/g, ' ')}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}