import React from "react";

const columns = ["SL", "Wastage Info", "Sector & Type", "Quantity", "Loss Value", "Status"];

export default function WastagePrintTable({ data }) {
  const totals = data?.reduce((acc, curr) => {
    acc.qty += Number(curr.totalQty || 0);
    acc.val += Number(curr.totalValue || 0);
    return acc;
  }, { qty: 0, val: 0 });

  return (
    <div className="overflow-x-auto rounded-lg shadow-sm">
      <table className="min-w-full divide-y divide-gray-300 border border-gray-300">
        <thead className="bg-gray-50">
          <tr>
            {columns.map((col, i) => (
              <th key={i} className="border border-gray-300 px-2 py-1 text-left text-xs font-medium uppercase text-gray-600">
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="bg-white">
          {data?.map((record, i) => (
            <tr key={record.id || i}>
              <td className="border border-gray-300 px-2 py-1 text-xs text-center">{i + 1}</td>
              <td className="border border-gray-300 px-2 py-1 text-xs">
                <p className="font-bold text-rose-700">{record.code}</p>
                <p className="text-[10px] text-gray-500">{record.wastageDate}</p>
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs">
                <p className="font-medium">{record.sectorName}</p>
                <p className="text-[10px] text-gray-400 uppercase">{record.wastageType?.replace(/_/g, " ")}</p>
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs">
                {record.totalQty}
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs font-bold text-rose-600">
                ৳{Number(record.totalValue || 0).toLocaleString()}
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs font-bold uppercase">
                {record.status?.replace(/_/g, " ")}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot className="bg-rose-50 font-bold">
          <tr>
            <td colSpan={3} className="border border-gray-300 px-2 py-2 text-right text-xs">Total Inventory Loss</td>
            <td className="border border-gray-300 px-2 py-2 text-xs">{totals.qty}</td>
            <td className="border border-gray-300 px-2 py-2 text-sm text-rose-700">
              ৳{totals.val.toLocaleString()}
            </td>
            <td className="border border-gray-300"></td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}