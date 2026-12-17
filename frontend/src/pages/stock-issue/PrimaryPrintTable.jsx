import React from "react";

const columns = ["SL", "Issue Details", "Destination", "Requester", "Items", "Status"];

export default function StockIssuePrintTable({ data }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-gray-300 shadow-sm">
      <table className="min-w-full divide-y divide-gray-300">
        <thead className="bg-gray-50 text-[10px] font-bold uppercase text-gray-600">
          <tr>
            {columns.map((col, i) => (
              <th key={i} className="px-3 py-2 text-left border-r border-gray-300 last:border-0">
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="bg-white divide-y divide-gray-200 text-[11px]">
          {data?.map((item, i) => (
            <tr key={item.id || i}>
              <td className="px-3 py-2 text-center border-r border-gray-200">{i + 1}</td>
              <td className="px-3 py-2 border-r border-gray-200">
                <p className="font-bold text-blue-700">{item.code}</p>
                <p className="text-gray-400 text-[9px]">{item.issueDate}</p>
              </td>
              <td className="px-3 py-2 border-r border-gray-200">
                <p className="font-medium text-gray-900">{item.sectorName}</p>
                <p className="text-[9px] text-gray-500">{item.departmentName}</p>
              </td>
              <td className="px-3 py-2 border-r border-gray-200">
                {item.requestedByName}
              </td>
              <td className="px-3 py-2 text-center border-r border-gray-200">
                <span className="text-lg font-semibold">{item.totalItems || item.items?.length || 0}</span>
              </td>
              <td className="px-3 py-2 border-r border-gray-200">
                 <span className={`inline-block rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                   item.status === 'issued' || item.status === 'completed' 
                   ? 'bg-green-100 text-green-700' 
                   : 'bg-amber-100 text-amber-700'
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