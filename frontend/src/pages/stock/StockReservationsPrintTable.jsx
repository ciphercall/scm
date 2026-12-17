import React from "react";

const columns = ["SL", "Reference", "Product Details", "Quantities", "Timeline", "Status"];

export default function StockReservationPrintTable({ data }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-gray-300">
      <table className="min-w-full divide-y divide-gray-300 text-[11px]">
        <thead className="bg-gray-50">
          <tr>
            {columns.map((col, i) => (
              <th key={i} className="px-3 py-2 text-left font-bold uppercase text-gray-600 border-r border-gray-300 last:border-0">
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
                <p className="font-bold text-blue-700">{item.documentNo}</p>
                <p className="text-[9px] text-gray-400">{item.documentType}</p>
              </td>
              <td className="px-3 py-2 border-r border-gray-200">
                <p className="font-medium">{item.productName}</p>
                <p className="text-[9px] text-gray-500">Sector: {item.sectorName}</p>
              </td>
              <td className="px-3 py-2 border-r border-gray-200">
                <div className="flex justify-between"><span>Res:</span> <b>{item.reservedQty}</b></div>
                <div className="flex justify-between"><span>Rem:</span> <b className="text-amber-600">{item.remainingQty}</b></div>
              </td>
              <td className="px-3 py-2 border-r border-gray-200">
                <p><span className="text-gray-400 text-[9px]">Required:</span> {item.requiredDate}</p>
                {item.expiryDate && <p><span className="text-red-400 text-[9px]">Expires:</span> {item.expiryDate}</p>}
              </td>
              <td className={`px-3 py-2 font-bold uppercase ${item.isFulfilled ? 'text-green-600' : item.isCancelled ? 'text-gray-400' : 'text-amber-600'}`}>
                {item.status}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}