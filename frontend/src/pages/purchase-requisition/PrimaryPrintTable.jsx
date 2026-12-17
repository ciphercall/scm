import React from "react";
import { sectorLabel } from "@/services/SectorService";

// Columns tailored for Purchase Requisitions
const columns = [
  "SL",
  "Requisition Info",
  "Organization",
  "Source Details",
  "Priority & Status",
  "Financials",
];

export default function PurchaseRequisitionPrintTable({ data }) {
  // Compute grand totals for the list
  const grandTotals = data?.reduce(
    (acc, pr) => {
      acc.totalCost += Number(pr.grandTotal || 0);
      // Count total linked product requests across all PRs
      acc.sourceCount += pr.productRequests?.length || 0;
      return acc;
    },
    { totalCost: 0, sourceCount: 0 }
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

                {/* Requisition Info */}
                <td className="border border-gray-300 px-2 py-1 text-xs text-gray-800">
                  <p className="font-bold text-blue-600">{pr.prNo}</p>
                  <p className="font-medium truncate max-w-[200px]">{pr.title}</p>
                  <p className="text-[10px] text-gray-500">Date: {pr.prDate}</p>
                </td>

                {/* Organization */}
                <td className="border border-gray-300 px-2 py-1 text-xs text-gray-800">
                  <p className="font-medium">{pr.company?.nameEn}</p>
                  {/* `Name (SectorCode)` — the code is HRM-assigned and read-only. */}
                  <p className="text-gray-600">{sectorLabel(pr.sector, "")}</p>
                  <p className="text-[10px] text-gray-500 italic">By: {pr.creator?.name}</p>
                </td>

                {/* Source Details (Linked Product Requests) */}
                <td className="border border-gray-300 px-2 py-1 text-xs text-gray-800">
                  <p className="font-semibold text-gray-600 uppercase text-[9px]">Linked Requests:</p>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {pr.productRequests?.length > 0 ? (
                      pr.productRequests.map((req) => (
                        <span key={req.id} className="bg-gray-100 px-1 border border-gray-200 rounded text-[10px]">
                          {req.requestNo}
                        </span>
                      ))
                    ) : (
                      <span className="text-gray-400 italic">Direct Entry</span>
                    )}
                  </div>
                </td>

                {/* Priority & Status */}
                <td className="border border-gray-300 px-2 py-1 text-xs text-gray-800">
                  <p>
                    <span className="font-semibold text-gray-600">Priority:</span> {pr.priority?.toUpperCase()}
                  </p>
                  <p>
                    <span className="font-semibold text-gray-600">Status:</span> {pr.status?.replace(/_/g, " ").toUpperCase()}
                  </p>
                </td>

                {/* Financials */}
                <td className="border border-gray-300 px-2 py-1 text-xs text-gray-800 text-right">
                  <p className="font-bold">৳{Number(pr.grandTotal || 0).toLocaleString()}</p>
                  <p className="text-[9px] text-gray-500">Est. Total</p>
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
                colSpan={3}
                className="border border-gray-300 px-4 py-2 text-right text-gray-700"
              >
                Requisition Summary
              </td>
              <td className="border border-gray-300 px-4 py-2 text-center text-xs">
                Consolidated Requests: {grandTotals.sourceCount}
              </td>
              <td className="border border-gray-300 px-4 py-2 text-right text-sm text-blue-700">
                Total Estimated Cost: ৳{grandTotals.totalCost.toLocaleString()}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="mt-2 text-[10px] text-gray-400 italic text-right">
        PR List Generated on: {new Date().toLocaleString()}
      </div>
    </div>
  );
}