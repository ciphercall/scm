import React from "react";
import dayjs from "dayjs";
import clsx from "clsx";
import PrintFooter from "@/components/printing/PrintFooter.jsx";

const columns = [
  "Product Details",
  "Entity / Location",
  "Stock Data",
  "Transaction Date",
  "Status",
];

export default function InventoryPrintTable({ data, poweredBy = "Supply Chain" }) {
  // Calculating total quantity across the current view
  const grandTotals = data?.reduce(
    (acc, item) => {
      acc.totalQuantity += Number(item?.quantity || 0);
      return acc;
    },
    { totalQuantity: 0 }
  );

  return (
    <div className="p-4 bg-white">
      {/* --- Letterhead --- */}
      <div className="mb-6 w-full text-center border-b-2 border-black pb-2">
        <h2 className="text-xl font-bold uppercase tracking-wide">
          Supply Chain
        </h2>
        <p className="text-xs">
          <span className="font-semibold">OFFICE:</span> 3 Shahid Tajuddin Ahmed Sharani, Maghbazar, Dhaka-1217.
        </p>
        <p className="text-xs">
          <span className="font-semibold">Phone:</span> 01705-478819 | <span className="font-semibold">IP:</span> 09611-525236
        </p>
      </div>

      <div className="text-center mb-4">
        <h1 className="text-lg font-bold uppercase underline">Inventory Report</h1>
        <p className="text-[10px] text-gray-500 italic">Generated on {dayjs().format("DD MMM YYYY, hh:mm A")}</p>
      </div>

      {/* --- Data Table --- */}
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-300 border border-gray-300">
          <thead className="bg-gray-50">
            <tr>
              {columns.map((column, i) => (
                <th
                  key={i}
                  className="border border-gray-300 px-3 py-2 text-left text-[10px] font-bold uppercase tracking-wider text-gray-700"
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>

          <tbody className="bg-white divide-y divide-gray-200">
            {data?.map((item, i) => (
              <tr key={item.id || i} className="hover:bg-gray-50 transition-colors">
                {/* Product Details */}
                <td className="border border-gray-300 px-3 py-2 text-xs text-gray-800">
                  <div className="font-bold text-sm text-blue-900">
                    {item?.product?.productName || "N/A"}
                  </div>
                  <div className="text-[10px] text-gray-500">Company: {item?.company?.nameEn}</div>
                </td>

                {/* Entity / Location */}
                <td className="border border-gray-300 px-3 py-2 text-xs text-gray-800">
                  <p><span className="font-semibold uppercase text-[9px]">Unit:</span> {item?.unit?.name || "N/A"}</p>
                  <p><span className="font-semibold uppercase text-[9px]">Endpoint:</span> {item?.salesEndpoint?.name || "Default"}</p>
                </td>

                {/* Stock Data */}
                <td className="border border-gray-300 px-3 py-2 text-xs font-bold text-gray-800">
                  {Number(item?.quantity).toLocaleString()} <span className="text-[9px] font-normal">{item?.unit?.name || "N/A"}</span>
                </td>

                {/* Transaction Date */}
                <td className="border border-gray-300 px-3 py-2 text-xs text-gray-800 italic">
                  {item?.date ? dayjs(item.date).format("DD-MMM-YYYY") : "-"}
                </td>

                {/* Status */}
                {/* <td className="border border-gray-300 px-3 py-2 text-xs text-center">
                  <span className={clsx(
                    "inline-block px-2 py-0.5 rounded-full text-[9px] font-bold uppercase border",
                    item?.status === 'active' || !item?.status ? "border-green-300 text-green-800 bg-green-50" : "border-red-300 text-red-800 bg-red-50"
                  )}>
                    {item?.status || "Active"}
                  </span>
                </td> */}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* --- Summary Footer Section --- */}
      <div className="mt-6 flex justify-end">
        <div className="w-[300px] rounded-lg border border-gray-300 bg-gray-50 p-3 shadow-sm">
          <h4 className="text-center font-bold text-xs uppercase border-b border-gray-300 pb-1 mb-2">Report Summary</h4>
          <div className="space-y-1 text-sm">
            <p className="flex justify-between">
              <span className="text-gray-600">Total Items:</span>
              <span className="font-bold text-gray-900">{data?.length || 0}</span>
            </p>
            <p className="flex justify-between">
              <span className="text-gray-600">Total Quantity:</span>
              <span className="font-bold text-blue-700">
                {grandTotals.totalQuantity.toLocaleString()}
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* --- Audit Info --- */}
      <div className="mt-8 flex justify-between text-[9px] text-gray-400 italic">
        <p>Report Generated By: System User</p>
        <p>Powered by {poweredBy}</p>
      </div>

      {/* --- Signature Section --- */}
      <div className="mt-16">
        <PrintFooter
          className="grid-cols-3"
          title={[
            "Store Keeper",
            "Verified By",
            "Authorized Signature",
          ]}
        />
      </div>
    </div>
  );
}