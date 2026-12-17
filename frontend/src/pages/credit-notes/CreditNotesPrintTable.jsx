import React from "react";
import dayjs from "dayjs";
import clsx from "clsx";

const columns = ["Note", "Parties", "Amounts", "Description", "Status"];

export default function CreditNotesPrintTable({ data }) {
  const grandTotals = data?.reduce(
    (acc, item) => {
      acc.totalAmount += Number(item?.totalAmount || 0);
      return acc;
    },
    { totalAmount: 0 }
  );

  return (
    <div className="overflow-x-auto rounded-lg shadow-sm">
      <table className="min-w-full divide-y divide-gray-300 border border-gray-300">
        <thead className="bg-gray-50">
          <tr>
            {columns.map((column, i) => (
              <th
                key={i}
                className="border border-gray-300 px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-gray-700"
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>

        <tbody className="bg-white divide-y divide-gray-200">
          {data?.map((item, i) => (
            <tr key={item.id || i} className="hover:bg-gray-50 transition-colors">
              <td className="border border-gray-300 px-4 py-2 text-sm text-gray-800">
                <div className="font-medium text-blue-700 underline">#{item?.creditNoteNo || item?.id}</div>
                <div className="font-bold text-base">{item?.creditNoteDate || "-"}</div>
                <div className="text-xs text-gray-500 italic">{item?.reason || "-"}</div>
              </td>

              <td className="border border-gray-300 px-4 py-2 text-sm text-gray-800">
                <p><span className="font-semibold">Vendor:</span> {item?.vendor?.dealerName || item?.vendor?.name || "N/A"}</p>
                <p><span className="font-semibold">Company:</span> {item?.company?.nameEn || item?.company?.name || "N/A"}</p>
                <p><span className="font-semibold">Invoice:</span> {item?.invoice?.invoiceNo || item?.invoiceId || "N/A"}</p>
              </td>

              <td className="border border-gray-300 px-4 py-2 text-sm text-gray-800">
                <p className="font-semibold text-green-700">Amount: {Number(item?.amount || 0).toLocaleString()}</p>
                <p>Tax: {Number(item?.taxAmount || 0).toLocaleString()}</p>
                <p>Total: {Number(item?.totalAmount || 0).toLocaleString()}</p>
                <p>Balance: {Number(item?.balanceAmount || 0).toLocaleString()}</p>
              </td>

              <td className="border border-gray-300 px-4 py-2 text-xs text-gray-600 italic">
                {item?.description || "-"}
              </td>

              <td className="border border-gray-300 px-4 py-2 text-sm text-gray-800">
                <span className={clsx(
                  "inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase",
                  item?.status === 'active' ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"
                )}>
                  {item?.status}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Summary Footer Section (Matching TripPrint Style) */}
      <div className="mt-6 overflow-x-auto rounded-lg border border-gray-300 bg-gray-50">
        <table className="min-w-full">
          <tbody>
            <tr className="bg-gray-100">
              <td className="px-4 py-3 text-right font-semibold text-gray-700">
                Report Summary
              </td>
              <td className="border-l border-gray-300 px-4 py-3 w-[300px]">
                <div className="space-y-1 rounded-md bg-white p-3 text-sm shadow-sm border border-gray-200">
                  <p className="flex justify-between">
                    <span className="text-gray-600">Total Records:</span>
                    <span className="font-bold text-gray-900">{data?.length || 0}</span>
                  </p>
                  <p className="flex justify-between">
                    <span className="text-gray-600">Total Amount:</span>
                    <span className="font-bold text-green-700">
                       {grandTotals.totalAmount.toLocaleString()}
                    </span>
                  </p>
                  <hr className="my-1" />
                  <p className="text-[10px] text-gray-400 italic text-center">
                    Generated on {dayjs().format("DD MMM YYYY, hh:mm A")}
                  </p>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}