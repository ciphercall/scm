import React from "react";

const columns = [
  "SL",
  "Product & SKU",
  "Storage/Sector",
  "Quantities",
  "Valuation",
  "Health Status",
];

export default function StockPrintTable({ data, lowStockKeys = new Set() }) {
  // Compute grand totals for the stock report
  const grandTotals = data?.reduce(
    (acc, record) => {
      acc.totalValue += Number(record.totalValue || 0);
      acc.totalQty += Number(record.qty || 0);
      return acc;
    },
    { totalValue: 0, totalQty: 0 }
  );

  return (
    <div className="overflow-x-auto rounded-lg shadow-sm">
      <table className="min-w-full divide-y divide-gray-300 border border-gray-300">
        <thead className="bg-gray-100">
          <tr>
            {columns.map((col, i) => (
              <th
                key={i}
                className="border border-gray-300 px-2 py-1 text-left text-xs font-medium uppercase text-gray-600"
              >
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="bg-white">
          {data?.map((item, i) => {
            const isLow = lowStockKeys.has(`${item.productId || "na"}:${item.sectorId || "na"}`);
            const isExpiring = item.isExpiringSoon || item.isExpired;

            return (
              <tr key={item.id || i}>
                {/* SL */}
                <td className="border border-gray-300 px-2 py-1 text-xs text-center">{i + 1}</td>

                {/* Product & SKU */}
                <td className="border border-gray-300 px-2 py-1 text-xs">
                  <p className="font-bold text-blue-600">{item.sku}</p>
                  <p className="font-medium text-slate-800">{item.productName}</p>
                </td>

                {/* Storage/Sector */}
                <td className="border border-gray-300 px-2 py-1 text-xs">
                  <p>{item.sectorName}</p>
                  <p className="text-[10px] text-gray-400 italic">UOM: {item.unit}</p>
                </td>

                {/* Quantities */}
                <td className="border border-gray-300 px-2 py-1 text-xs">
                  <p className={isLow ? "text-red-600 font-bold" : "text-slate-800"}>
                    <span className="text-gray-500 font-normal">Available:</span> {item.availableQty}
                  </p>
                  <p className="text-[10px]">
                    <span className="text-gray-500">Total:</span> {item.qty} | 
                    <span className="text-gray-500"> Reserved:</span> {item.reservedQty}
                  </p>
                </td>

                {/* Valuation */}
                <td className="border border-gray-300 px-2 py-1 text-xs text-right">
                  <p className="font-bold text-slate-700">{item.totalValue?.toLocaleString()}</p>
                  <p className="text-[9px] text-gray-500">{item.unitCost?.toLocaleString()}</p>
                </td>

                {/* Health Status */}
                <td className="border border-gray-300 px-2 py-1 text-xs font-bold uppercase text-center">
                  {isLow ? (
                    <span className="text-red-600">Low Stock</span>
                  ) : isExpiring ? (
                    <span className="text-amber-600">Expiring</span>
                  ) : (
                    <span className="text-green-600">{item.status || "Good"}</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
        
        {/* Table Footer for Grand Totals */}
        <tfoot className="bg-gray-50 font-bold">
          <tr>
            <td colSpan={3} className="border border-gray-300 px-2 py-2 text-right text-xs text-gray-600">
              STOCK CONSOLIDATION
            </td>
            <td className="border border-gray-300 px-2 py-2 text-xs text-slate-800">
               {grandTotals.totalQty.toLocaleString()} Items
            </td>
            <td className="border border-gray-300 px-2 py-2 text-right text-sm text-blue-700">
              {grandTotals.totalValue.toLocaleString()}
            </td>
            <td className="border border-gray-300"></td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}