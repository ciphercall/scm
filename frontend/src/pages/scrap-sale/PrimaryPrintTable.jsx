import React from "react";

const columns = ["SL", "Sale Info", "Buyer Details", "Financials", "Payment", "Status"];

export default function ScrapSalePrintTable({ data }) {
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
                <p className="font-bold text-amber-700">{item.saleNo}</p>
                <p className="text-[9px] text-gray-400">{item.saleDate}</p>
              </td>
              <td className="px-3 py-2 border-r border-gray-200">
                <p className="font-medium text-gray-900">{item.buyer?.name || item.buyerName}</p>
                <p className="text-[9px] text-gray-500">Items: {item.totalItems}</p>
              </td>
              <td className="px-3 py-2 border-r border-gray-200 font-bold text-gray-900">
                {currencyFmt(item.totalValue)}
              </td>
              <td className="px-3 py-2 border-r border-gray-200 uppercase font-semibold">
                <span className={item.paymentStatus === 'paid' ? 'text-green-600' : 'text-amber-600'}>
                  {item.paymentStatus}
                </span>
              </td>
              <td className="px-3 py-2 text-[9px] font-bold uppercase text-gray-500">
                {item.status}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}