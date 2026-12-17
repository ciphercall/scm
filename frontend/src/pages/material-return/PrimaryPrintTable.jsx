import React from "react";

const columns = ["SL", "Return Info", "Linkage", "Source & Sector", "Items", "Status"];

export default function MaterialReturnPrintTable({ data }) {
  const summary = data?.reduce((acc, curr) => {
    acc.items += Number(curr.totalItems || curr.items?.length || 0);
    return acc;
  }, { items: 0 });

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
                <p className="font-bold text-violet-700">{item.code}</p>
                <p className="text-[10px] text-gray-500">{item.returnDate}</p>
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs">
                <p className="text-gray-500">Orig. Issue:</p>
                <p className="font-medium">{item.original_issue?.issueNo || item.issueReference || "N/A"}</p>
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs">
                <p className="font-medium">{item.returner?.name || item.returnedByName}</p>
                <p className="text-[10px] text-gray-400">{item.sectorName}</p>
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs">
                <p className="font-bold">{item.totalItems || item.items?.length || 0} Items</p>
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs font-bold uppercase">
                <span className={item.status === 'rejected' ? 'text-red-600' : 'text-violet-600'}>
                  {item.status?.replace(/_/g, " ")}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}