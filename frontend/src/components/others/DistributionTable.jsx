import { useState } from "react";
import { CheckIcon, EyeIcon, XMarkIcon } from "@heroicons/react/16/solid";
import { FramerModal } from "../utils/framerModel";
import DistributionItem from "./DistributionItem.jsx";

const tableHeadData = [
  "Dealer ID",
  "Dealer Name",
  "Address",
  "Total Supply",
  "Allocated",
  "Remaining",
  "Multi Delivery",
  "Action",
];

export default function DistributionTable({ data }) {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);

  const calculateStock = (item) => {
    const totalSupply =
      item.TotalSupply?.reduce(
        (sum, { quantity }) => sum + Number(quantity),
        0,
      ) || 0;
    const allocated =
      item.subDelars?.reduce((sum, subDelar) => {
        return (
          sum +
          (subDelar.products?.reduce(
            (pSum, product) => pSum + Number(product.quantity),
            0,
          ) || 0)
        );
      }, 0) || 0;
    const remaining = totalSupply - allocated;

    return { totalSupply, allocated, remaining };
  };

  return (
    <div className="container mx-auto p-2 sm:p-4">
      <div className="overflow-x-auto">
        <table className="dark:bg-muted min-w-full overflow-hidden rounded-lg bg-white shadow-sm">
          <thead className="bg-gray-50 dark:bg-gray-700">
            <tr>
              {tableHeadData.map((item, index) => (
                <th
                  key={index}
                  className="whitespace-nowrap px-3 py-3 text-left text-xs font-medium text-gray-700 dark:text-gray-200 sm:text-sm"
                >
                  {item}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 dark:divide-gray-600">
            {data.map((item) => {
              const { totalSupply, allocated, remaining } =
                calculateStock(item);

              return (
                <tr
                  key={item.id}
                  className="transition-colors hover:bg-gray-50 dark:hover:bg-gray-700/50"
                >
                  <td className="whitespace-nowrap px-3 py-3 text-xs sm:text-sm">
                    {item.id}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-xs sm:text-sm">
                    {item.dealerName}
                  </td>
                  <td className="max-w-[120px] truncate px-3 py-3 text-xs sm:max-w-none sm:text-sm">
                    {item.address}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-xs sm:text-sm">
                    {totalSupply}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-xs sm:text-sm">
                    {allocated}
                  </td>
                  <td
                    className={`whitespace-nowrap px-3 py-3 text-xs sm:text-sm ${
                      remaining < 0 ? "text-red-500" : "text-green-500"
                    }`}
                  >
                    {remaining}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-xs sm:text-sm">
                    {item.subDelars?.length ? (
                      <CheckIcon className="h-4 w-4 text-green-500 sm:h-5 sm:w-5" />
                    ) : (
                      <XMarkIcon className="h-4 w-4 text-red-500 sm:h-5 sm:w-5" />
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-xs sm:text-sm">
                    <button
                      onClick={() => {
                        setSelectedItem(item);
                        setIsOpen(true);
                      }}
                      className="transition-colors hover:text-blue-500 dark:hover:text-blue-400"
                      aria-label="MaintenanceView details"
                    >
                      <EyeIcon className="h-4 w-4 sm:h-5 sm:w-5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Modal - Made smaller on mobile */}
      <FramerModal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        maxWidth="max-w-5xl" // Smaller max-width for better mobile viewing
      >
        <DistributionItem item={selectedItem} />
      </FramerModal>
    </div>
  );
}
