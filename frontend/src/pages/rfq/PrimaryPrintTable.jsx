import React from "react";

const columns = [
  "SL",
  "RFQ Details",
  "Timeline",
  "Source & Vendors",
  "Status",
  "Completion",
];

export default function RfqPrintTable({ data }) {
  return (
    <div className="overflow-x-auto rounded-lg shadow-sm">
      <table className="min-w-full divide-y divide-gray-300 border border-gray-300">
        <thead className="bg-gray-100">
          <tr>
            {columns.map((column, i) => (
              <th key={i} className="border border-gray-300 px-2 py-1 text-left text-xs font-medium uppercase tracking-wider text-gray-600">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="bg-white">
          {data?.map((rfq, i) => (
            <tr key={rfq.id || i}>
              <td className="border border-gray-300 px-2 py-1 text-xs text-center">{i + 1}</td>
              <td className="border border-gray-300 px-2 py-1 text-xs">
                <p className="font-bold text-blue-600">{rfq.code}</p>
                <p className="font-medium">{rfq.title}</p>
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs">
                <p><span className="text-gray-500">Date:</span> {rfq.date}</p>
                <p className="text-red-600 font-medium"><span className="text-gray-500">Due:</span> {rfq.deadline}</p>
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs">
                <p><span className="text-gray-500">PR:</span> {rfq.sourcePR || "N/A"}</p>
                <p><span className="text-gray-500">Invited:</span> {rfq.vendorsInvited} Vendors</p>
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs uppercase font-semibold">
                {rfq.status?.replace(/_/g, " ")}
              </td>
              <td className="border border-gray-300 px-2 py-1 text-xs text-center">
                <p className="text-lg font-bold text-gray-700">
                  {Math.round(((rfq.responsesReceived || 0) / (rfq.vendorsInvited || 1)) * 100)}%
                </p>
                <p className="text-[9px] text-gray-400">RESPONSE RATE</p>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}