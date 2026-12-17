import React from "react";

const columns = ["SL", "Claim Info", "Product/Vendor", "Issue Details", "Value", "Status"];

export default function WarrantyClaimPrintTable({ data }) {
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
                <p className="font-bold text-amber-700">{item.code}</p>
                <p className="text-[9px] text-gray-400">{item.claimDate}</p>
              </td>
              <td className="px-3 py-2 border-r border-gray-200">
                <p className="font-medium text-gray-900">{item.productName}</p>
                <p className="text-[9px] text-gray-500">{item.vendorName}</p>
              </td>
              <td className="px-3 py-2 border-r border-gray-200">
                <p className="line-clamp-1">{item.issueTitle}</p>
                <p className="text-[9px] text-gray-400 italic">Occurred: {item.issueOccurredDate}</p>
              </td>
              <td className="px-3 py-2 border-r border-gray-200 font-bold text-gray-900">
                {currencyFmt(item.claimAmount)}
              </td>
              <td className="px-3 py-2">
                <span className={`inline-block rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                  item.status === 'completed' 
                  ? 'bg-green-100 text-green-700' 
                  : item.status === 'rejected' 
                  ? 'bg-red-100 text-red-700' 
                  : 'bg-blue-100 text-blue-700'
                }`}>
                  {item.status?.replace('_', ' ')}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}