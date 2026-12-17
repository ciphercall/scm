import React from "react";

// Columns tailored for Stock Transfers
const columns = [
  "SL",
  "Transfer Details",
  "Movement Path",
  "Items & Volume",
  "Status",
  "Authorized By",
];

export default function StockTransferPrintTable({ data }) {
  // Compute summary totals for the transfer list
  const summary = data?.reduce(
    (acc, transfer) => {
      acc.totalItems += Number(transfer.totalItems || transfer.items?.length || 0);
      acc.recordCount += 1;
      return acc;
    },
    { totalItems: 0, recordCount: 0 }
  );

  return (
    <div className="overflow-x-auto rounded-lg shadow-sm">
      <table className="min-w-full divide-y divide-gray-300 border border-gray-300">
        <thead className="bg-gray-100">
          <tr>
            {columns.map((column, i) => (
              <th
                key={i}
                className="border border-gray-300 px-2 py-1 text-left text-xs font-medium uppercase tracking-wider text-gray-600"
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>

        <tbody className="bg-white">
          {data?.map((transfer, i) => {
            return (
              <tr key={transfer.id || i}>
                {/* SL */}
                <td className="border border-gray-300 px-2 py-1 text-xs text-gray-800 text-center">
                  {i + 1}
                </td>

                {/* Transfer Details */}
                <td className="border border-gray-300 px-2 py-1 text-xs text-gray-800">
                  <p className="font-bold text-green-700">{transfer.code}</p>
                  <p className="text-[10px] text-gray-500">Date: {transfer.transferDate}</p>
                  {transfer.referenceNo && (
                    <p className="text-[9px] text-slate-400">Ref: {transfer.referenceNo}</p>
                  )}
                </td>

                {/* Movement Path */}
                <td className="border border-gray-300 px-2 py-1 text-xs text-gray-800">
                  <div className="flex flex-col gap-1">
                    <p>
                      <span className="font-semibold text-gray-500 text-[9px] uppercase">From:</span>{" "}
                      {transfer.from_sector?.name || "N/A"}
                    </p>
                    <p>
                      <span className="font-semibold text-gray-500 text-[9px] uppercase">To:</span>{" "}
                      {transfer.to_sector?.name || "N/A"}
                    </p>
                  </div>
                </td>

                {/* Items & Volume */}
                <td className="border border-gray-300 px-2 py-1 text-xs text-gray-800">
                  <p className="font-medium">
                    {transfer.totalItems || transfer.items?.length || 0} Line Items
                  </p>
                  <p className="text-[10px] text-gray-500 italic">
                    Type: {transfer.transferType?.replace(/_/g, " ")}
                  </p>
                </td>

                {/* Status */}
                <td className="border border-gray-300 px-2 py-1 text-xs">
                  <span className={`font-semibold uppercase text-[10px] ${
                    transfer.status === 'completed' ? 'text-blue-600' : 'text-amber-600'
                  }`}>
                    {transfer.status?.replace(/_/g, " ")}
                  </span>
                </td>

                {/* Authorized By */}
                <td className="border border-gray-300 px-2 py-1 text-xs text-gray-800">
                  <p className="font-medium">{transfer.requestedByName || "System"}</p>
                  <p className="text-[10px] text-gray-500 italic">Role: {transfer.requestedByRole || 'Staff'}</p>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* Summary Section */}
      <div className="mt-4 overflow-x-auto rounded-lg border border-gray-300 bg-gray-50">
        <table className="min-w-full">
          <tbody>
            <tr className="bg-gray-100 font-bold">
              <td
                colSpan={3}
                className="border border-gray-300 px-4 py-2 text-right text-gray-700"
              >
                Transfer Summary
              </td>
              <td className="border border-gray-300 px-4 py-2 text-center text-xs">
                Total Records: {summary.recordCount}
              </td>
              <td className="border border-gray-300 px-4 py-2 text-right text-sm text-green-700">
                Total Items Transferred: {summary.totalItems}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="mt-2 text-[10px] text-gray-400 italic text-right">
        Stock Transfer Report Generated on: {new Date().toLocaleString()}
      </div>
    </div>
  );
}