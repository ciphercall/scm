import React from "react";
import dayjs from "dayjs";
import clsx from "clsx";

const columns = [
  "Tax Identity",
  "Hierarchy",
  "Financial Details",
  "Description",
  "Status",
];

export default function TaxPrintTable({ data }) {
  // Calculate Totals
  // const grandTotals = data?.reduce(
  //   (acc, item) => {
  //     acc.totalBudget += Number(item?.budget || 0);
  //     return acc;
  //   },
  //   { totalBudget: 0 }
  // );

  return (
    <div className="overflow-x-auto rounded-lg shadow-sm">
      <table className="min-w-full divide-y divide-gray-300 border border-gray-300">
        <thead className="bg-gray-100">
          <tr>
            {columns.map((column, i) => (
              <th
                key={i}
                className="border border-gray-300 px-4 py-2 text-left text-xs font-medium uppercase tracking-wider text-gray-600"
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>

        <tbody className="bg-white">
          {data?.map((item, i) => (
            <tr key={item.id || i}>
              {/* Tax Identity */}
              <td className="border border-gray-300 px-4 py-2 text-sm text-gray-800">
                <p className="font-bold text-blue-700">#{item?.taxCode}</p>
                <p className="font-semibold">{item?.taxName}</p>
                <p className="text-xs text-gray-500 italic">{item?.taxNameBn}</p>
              </td>

              {/* Hierarchy */}
              <td className="border border-gray-300 px-4 py-2 text-sm text-gray-800">
                <p><span className="font-semibold">Company:</span> {item?.company?.nameEn || "N/A"}</p>
                <p><span className="font-semibold">Category:</span> {item?.category?.name| "N/A"}</p>
                <p><span className="font-semibold">Type:</span> {item?.taxType?.replace('_', ' ') || "N/A"}</p>
              </td>

              {/* Financial Details */}
              <td className="border border-gray-300 px-4 py-2 text-sm text-gray-800">
                <p>Rate: <span className="font-semibold text-green-600">{item?.rate}%</span></p>
                <p>Inclusive: {item?.isInclusive ? "Yes" : "No"}</p>
              </td>

              {/* Description */}
              <td className="border border-gray-300 px-4 py-2 text-xs text-gray-600 italic">
                {item?.description || "-"}
              </td>

              {/* Status */}
              <td className="border border-gray-300 px-4 py-2 text-sm text-center">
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

      {/* Summary Footer Section */}
      <div className="mt-6 overflow-x-auto rounded-lg border border-gray-300 bg-gray-50">
        <table className="min-w-full">
          <tbody>
            <tr className="bg-gray-100">
              <td colSpan={4} className="border border-gray-300 px-4 py-3 text-right font-semibold text-gray-700">
                Report Summary
              </td>
              <td className="border border-gray-300 px-4 py-3 w-[250px]">
                <div className="space-y-2 rounded-md bg-white p-3 text-sm shadow-sm">
                  <p className="flex justify-between">
                    <span className="text-gray-600">Total Records:</span>
                    <span className="font-bold text-gray-900">{data?.length || 0}</span>
                  </p>
                  <p className="text-[10px] text-gray-400 text-center">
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