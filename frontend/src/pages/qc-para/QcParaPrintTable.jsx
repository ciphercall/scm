import React from "react";
import dayjs from "dayjs";
import clsx from "clsx";
import PrintTimestampsInline from "@/components/printing/PrintTimestampsInline";

const columns = [
  "Parameter",
  "Scope",
  "Validation",
  "Flags",
  "Status",
];

export default function QcParaPrintTable({ data }) {
  const mandatoryCount = data?.filter((item) => Number(item?.isMandatory ?? 0)).length || 0;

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
              <td className="border border-gray-300 px-4 py-2 text-sm text-gray-800">
                <p className="font-bold text-blue-700">#{item?.parameterCode || item?.id}</p>
                <p className="font-semibold">{item?.parameterName}</p>
                <p className="text-xs text-gray-500 italic">{item?.parameterNameBn || "-"}</p>
              </td>

              <td className="border border-gray-300 px-4 py-2 text-sm text-gray-800">
                <p><span className="font-semibold">Category:</span> {item?.category?.name || "N/A"}</p>
                <p><span className="font-semibold">Product:</span> {item?.product?.productName || "N/A"}</p>
                <p><span className="font-semibold">Data Type:</span> {String(item?.dataType || "N/A").replace(/_/g, " ")}</p>
              </td>

              <td className="border border-gray-300 px-4 py-2 text-sm text-gray-800">
                <p><span className="font-semibold">Unit:</span> {item?.unit || "-"}</p>
                <p><span className="font-semibold">Min:</span> {item?.minValue ?? "-"}</p>
                <p><span className="font-semibold">Max:</span> {item?.maxValue ?? "-"}</p>
                <p><span className="font-semibold">Tolerance:</span> {item?.tolerance ?? "-"}</p>
              </td>

              <td className="border border-gray-300 px-4 py-2 text-xs text-gray-600">
                <p><span className="font-semibold">Mandatory:</span> {Number(item?.isMandatory ?? 0) ? "Yes" : "No"}</p>
                <p><span className="font-semibold">Fail on Out of Range:</span> {Number(item?.failOnOutOfRange ?? 0) ? "Yes" : "No"}</p>
                <p><span className="font-semibold">Display Order:</span> {item?.displayOrder ?? "-"}</p>
              </td>

              <td className="border border-gray-300 px-4 py-2 text-sm text-center">
                <span className={clsx(
                  "inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase",
                  Number(item?.isActive ?? 0) ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"
                )}>
                  {Number(item?.isActive ?? 0) ? "active" : "inactive"}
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
                  <p className="flex justify-between">
                    <span className="text-gray-600">Mandatory Parameters:</span>
                    <span className="font-bold text-gray-900">{mandatoryCount}</span>
                  </p>
                  <div className="border-t border-gray-200 pt-2 text-[10px] text-gray-600">
                    <PrintTimestampsInline
                      record={data?.[0]}
                      style={{ fontSize: "10px", columnGap: "12px" }}
                    />
                  </div>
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