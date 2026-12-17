import React from "react";
import clsx from "clsx";
import { sectorLabel } from "@/services/SectorService";

// Columns tailored for Product Requests
const columns = [
  "SL",
  "Request Info",
  "Organization",
  "Status & Priority",
  "Item Summary",
  "Financials",
];

export default function ProductRequestPrintTable({ data }) {
  // Compute grand totals for the list
  const grandTotals = data?.reduce(
    (acc, pr) => {
      acc.totalCost += Number(pr.totalAmount || 0);
      acc.totalItems += pr.items?.length || 0;
      return acc;
    },
    { totalCost: 0, totalItems: 0 }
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
          {data?.map((pr, i) => {
            return (
              <tr key={pr.id || i}>
                {/* SL */}
                <td className="border border-gray-300 px-2 py-1 text-xs text-gray-800 text-center">
                  {i + 1}
                </td>

                {/* Request Info */}
                <td className="border border-gray-300 px-2 py-1 text-xs text-gray-800">
                  <p className="font-bold text-blue-600">{pr.requestNo}</p>
                  <p>Type: {pr.requestType}</p>
                  <p>Req. Date: {pr.requiredDate}</p>
                  <p className="text-[10px] text-gray-500">By: {pr.creator?.name}</p>
                </td>

                {/* Organization */}
                <td className="border border-gray-300 px-2 py-1 text-xs text-gray-800">
                  <p className="font-medium">{pr.company?.nameEn}</p>
                  {/* `Name (SectorCode)` — the code is HRM-assigned and read-only. */}
                  <p className="text-gray-600">{sectorLabel(pr.sector, "")}</p>
                  {pr.project && <p className="text-[10px]">Project: {pr.project?.name}</p>}
                </td>

                {/* Status & Priority */}
                <td className="border border-gray-300 px-2 py-1 text-xs text-gray-800">
                  <p>
                    <span className="font-semibold text-gray-600">Status:</span> {pr.status?.toUpperCase()}
                  </p>
                  <p>
                    <span className="font-semibold text-gray-600">Priority:</span> {pr.priority}
                  </p>
                </td>

                {/* Item Summary */}
                <td className="border border-gray-300 px-2 py-1 text-xs text-gray-800 text-center">
                  <p className="text-lg font-semibold">{pr.items?.length || 0}</p>
                  <p className="text-[10px] text-gray-500 uppercase">Items</p>
                </td>

                {/* Financials */}
                <td className="border border-gray-300 px-2 py-1 text-xs text-gray-800 text-right">
                  <p className="font-bold">৳{Number(pr.totalAmount || 0).toLocaleString()}</p>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* Grand Totals Section */}
      <div className="mt-4 overflow-x-auto rounded-lg border border-gray-300 bg-gray-50">
        <table className="min-w-full">
          <tbody>
            <tr className="bg-gray-100 font-bold">
              <td
                colSpan={4}
                className="border border-gray-300 px-4 py-2 text-right text-gray-700"
              >
                Summary Totals
              </td>
              <td className="border border-gray-300 px-4 py-2 text-center text-xs">
                Total Items: {grandTotals.totalItems}
              </td>
              <td className="border border-gray-300 px-4 py-2 text-right text-sm text-blue-700">
                Total Amount: ৳{grandTotals.totalCost.toLocaleString()}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="mt-2 text-[10px] text-gray-400 italic text-right">
        Generated on: {new Date().toLocaleString()}
      </div>
    </div>
  );
}