import React, { useState } from "react";
import clsx from "clsx";

export default function DataShowTostStructure({ items, setItems }) {
  // const [items, setItems] = useState(initialData || []);
  const [draggedItemIndex, setDraggedItemIndex] = useState(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDragStart = (index) => {
    setDraggedItemIndex(index);
    setIsDragging(true);
  };

  const handleDragOver = (e, index) => {
    e.preventDefault();
    if (draggedItemIndex === index) return;

    const newItems = [...items];
    const draggedItem = newItems[draggedItemIndex];

    newItems.splice(draggedItemIndex, 1);
    newItems.splice(index, 0, draggedItem);

    setDraggedItemIndex(index);
    setItems(newItems);
  };

  const handleDragEnd = () => {
    setIsDragging(false);
    setDraggedItemIndex(null);
  };

  const handleSubmit = () => {
    console.log("Arranged Data:", items);
  };

  console.log("items:", items);

  return (
    <div className="mx-auto mt-10 max-w-full">
      <div className="space-y-3">
        {items.map((item, index) => (
          <div
            key={item.deliveryId}
            draggable
            onDragStart={() => handleDragStart(index)}
            onDragOver={(e) => handleDragOver(e, index)}
            onDragEnd={handleDragEnd}
            className={`flex cursor-move rounded-lg shadow-md transition-all duration-300 ease-in-out ${
              isDragging && draggedItemIndex === index
                ? "opacity-0"
                : "opacity-100"
            } ${isDragging && draggedItemIndex !== index ? "bg-neutral-200 dark:bg-gray-700" : "bg-white dark:bg-gray-800"}`}
          >
            <div class="flex w-8 items-center justify-center rounded-l-lg bg-cyan-500/80 text-white dark:bg-cyan-500">
              {index + 1}
            </div>
            <div class="p-2">
              <p className="text-gray-900">
                <span className="text-lg font-semibold text-gray-900 dark:text-white">
                  <span
                    className={clsx(
                      item.receiverType === "main"
                        ? "text-emerald-600"
                        : "text-orange-600",
                    )}
                  >
                    {item.receiverType === "main" ? "M." : "S."}
                  </span>{" "}
                  Dealer: {item.dealer},{" "}
                </span>
                <span className="text-sm font-semibold dark:text-white">
                  Sector:{" "}
                  <span className="font-normal">{item.sectorName}, </span>
                  Route: <span className="font-normal">{item.route}, </span>
                  Address: <span className="font-normal">{item.dAddress}</span>
                </span>
              </p>

              {/* Optional: Show delivery details */}
              <div className="mt-2 grid grid-cols-3 gap-2 text-xs text-gray-700 dark:text-gray-300">
                {item.deliveryDetails.map((d, i) => (
                  <p className="" key={i}>
                    {d.productName} - Qty: {d.sQty} - Batch: {d.batchNo},
                  </p>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
