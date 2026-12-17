import React from "react";

const columns = ["SL", "Entry Info", "Origin", "Inventory Metrics", "Financials", "Disposition"];

export default function QuarantinePrintTable({ data }) {
  const totals = data?.reduce((acc, curr) => {
    acc.qty += Number(curr.totalQty || 0);
    acc.val += Number(curr.totalValue || 0);
    return acc;
  }, { qty: 0, val: 0 });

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
          {data?.map((item, i) => (
            <tr key={item.id || i}>
              <td className="border border-gray-300 px-2 py-1 text-xs text-center">{i + 1}</td>
              <td className="border border-gray-300 px-2 py-1 text-xs">
                <p className="font-bold text-amber-700">{item.code}</p>
                <p className="text-[10px] text-gray-500">Date: {item.entryDate}</p>
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs">
                <p className="font-medium text-slate-700">{item.sectorName}</p>
                <p className="text-[10px] text-gray-400 uppercase">Src: {item.source?.replace(/_/g, " ")}</p>
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs">
                <p><span className="text-gray-500">Items:</span> {item.totalItems}</p>
                <p><span className="text-gray-500">Qty:</span> {item.totalQty}</p>
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs font-bold text-right">
                ৳{Number(item.totalValue || 0).toLocaleString()}
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs uppercase">
                <p className="font-bold text-amber-600">{item.status?.replace(/_/g, " ")}</p>
                <p className="text-[9px] text-gray-400 italic">{item.disposition || "Decision Pending"}</p>
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot className="bg-amber-50 font-bold">
          <tr>
            <td colSpan={3} className="border border-gray-300 px-2 py-2 text-right text-xs">Consolidated Totals</td>
            <td className="border border-gray-300 px-2 py-2 text-xs">{totals.qty} Items</td>
            <td className="border border-gray-300 px-2 py-2 text-right text-sm text-amber-800">
              ৳{totals.val.toLocaleString()}
            </td>
            <td className="border border-gray-300"></td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}