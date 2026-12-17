import { useState } from "react";
import {
  EllipsisVerticalIcon,
  TrashIcon,
  PlusCircleIcon,
  PencilSquareIcon,
} from "@heroicons/react/16/solid";
import AddMultiDelivery from "./AddMultiDelivery";
import { FramerDropdown } from "@/util/framerDropdown.jsx";
import EditMultiDelivery from "./EditMultiDelivery";
import NewProduct from "./NewProduct.jsx";

export default function MultiDelivery({
  item,
  addProducts,
  deliveries,
  setDeliveries,
  onAddSubDealer,
  subDeliveries,
  routes,
  allEdit,
  remainingProducts,
}) {
  const [editingIndex, setEditingIndex] = useState(null);
  const [addProductIndex, setAddProductIndex] = useState(null);
  const [isDropdownOpen, setIsDropdownOpen] = useState(null);
  const [expandedDeliveries, setExpandedDeliveries] = useState({});
  const [isLoading, setIsLoading] = useState(false);

  const handleAddMultiDelivery = (newItem) => {
    const maxId =
      deliveries.length > 0 ? Math.max(...deliveries.map((d) => d.id)) : 0;
    const newDelivery = {
      ...newItem,
      id: maxId + 1,
      products: newItem.products || [],
    };

    if (onAddSubDealer(newDelivery)) {
      setIsDropdownOpen(null);
    }
  };

  const handleEditDelivery = (index, updatedDelivery) => {
    const updatedDeliveries = [...deliveries];
    updatedDeliveries[index] = updatedDelivery;
    setDeliveries(updatedDeliveries);
    setEditingIndex(null);
  };

  const removeMultiDelivery = (index) => {
    setDeliveries((prev) => prev.filter((_, i) => i !== index));
    setIsDropdownOpen(null);
  };

  const handleAddProductSave = (index, updatedProducts) => {
    const updatedDeliveries = [...deliveries];
    updatedDeliveries[index].products = updatedProducts;
    setDeliveries(updatedDeliveries);
    setAddProductIndex(null);
  };

  const toggleExpansion = (index) => {
    setExpandedDeliveries((prev) => ({
      ...prev,
      [index]: !prev[index],
    }));
  };

  if (isLoading) {
    return <div className="py-4 text-center">Loading deliveries...</div>;
  }

  return (
    <div className="space-y-4 pt-4">
      <h2 className="text-center text-xl font-medium uppercase dark:text-gray-200">
        Sub-dealers
      </h2>

      <div className="space-y-4">
        {deliveries?.map((delivery, index) => {
          const isExpanded = expandedDeliveries[index];
          const showAll = isExpanded || delivery.products?.length <= 3;
          const visibleProducts = showAll
            ? delivery.products
            : delivery.products?.slice(0, 3);

          return (
            <div
              key={delivery.id}
              className="rounded-lg bg-gray-200 p-3 shadow-xl dark:bg-neutral-800"
            >
              {editingIndex === index ? (
                <EditMultiDelivery
                  delivery={delivery}
                  onSave={(updated) => handleEditDelivery(index, updated)}
                  onCancel={() => setEditingIndex(null)}
                  products={addProducts}
                  item={item}
                  subDeliveries={subDeliveries}
                  availableProducts={addProducts}
                  routes={routes}
                  remainingProducts={remainingProducts}
                />
              ) : (
                <>
                  <div className="flex items-center justify-between border-b border-gray-200 pb-2 dark:border-gray-700">
                    <div className="flex flex-col">
                      <h3 className="text-xl font-semibold dark:text-gray-200">
                        {delivery.name}
                      </h3>
                      <p className="text-base text-gray-800 dark:text-gray-400">
                        {delivery.address} - {delivery.phone}
                      </p>
                    </div>

                    <div className="relative">
                      <button
                        onClick={() =>
                          setIsDropdownOpen(
                            isDropdownOpen === index ? null : index,
                          )
                        }
                      >
                        <EllipsisVerticalIcon className="h-5 w-5 text-gray-500" />
                      </button>

                      {isDropdownOpen === index && editingIndex !== index && (
                        <FramerDropdown
                          isOpen
                          onClose={() => setIsDropdownOpen(null)}
                        >
                          <div className="flex flex-col gap-2 py-2">
                            <button
                              onClick={() => {
                                setEditingIndex(index);
                                setIsDropdownOpen(null);
                              }}
                              className="flex items-center gap-2 px-4 py-1 text-sm hover:bg-gray-200 hover:dark:bg-gray-700"
                            >
                              <PencilSquareIcon className="h-4 w-4" />
                              Edit
                            </button>
                            <button
                              onClick={() => {
                                setAddProductIndex(index);
                                setIsDropdownOpen(null);
                              }}
                              className="flex items-center gap-2 px-4 py-1 text-sm hover:bg-gray-200 hover:dark:bg-gray-700"
                            >
                              <PlusCircleIcon className="h-4 w-4" />
                              Add Product
                            </button>
                            <button
                              onClick={() => removeMultiDelivery(index)}
                              className="flex items-center gap-2 px-4 py-1 text-sm text-red-500 hover:bg-red-500/10"
                            >
                              <TrashIcon className="h-4 w-4" />
                              Remove
                            </button>
                          </div>
                        </FramerDropdown>
                      )}
                    </div>
                  </div>

                  <div className="mt-2 space-y-2">
                    {visibleProducts?.map((product, productIndex) => {
                      console.log("product", product);
                      return (
                        <div
                          key={`${product.productId}-${productIndex}`}
                          className="flex justify-between text-sm"
                        >
                          <span>
                            {product.productname} - {product.batchNo} - Product
                            ID: {product.productId}
                          </span>
                          <span>{product.quantity} pcs</span>
                        </div>
                      );
                    })}

                    {delivery.products?.length > 3 && (
                      <button
                        onClick={() => toggleExpansion(index)}
                        className="text-sm text-blue-500/50 hover:text-blue-500"
                      >
                        {isExpanded
                          ? "Show less"
                          : `Show all ${delivery.products.length} products`}
                      </button>
                    )}

                    {addProductIndex === index && (
                      <NewProduct
                        products={delivery.products || []}
                        setProducts={(updated) => {
                          const newDeliveries = [...deliveries];
                          newDeliveries[index].products = updated;
                          setDeliveries(newDeliveries);
                        }}
                        onSave={(updatedProducts) =>
                          handleAddProductSave(index, updatedProducts)
                        }
                        onCancel={() => setAddProductIndex(null)}
                        availableProducts={addProducts}
                        item={item}
                        subDeliveries={subDeliveries}
                      />
                    )}
                  </div>
                </>
              )}
            </div>
          );
        })}

        <AddMultiDelivery
          handleAddMultiDelivery={handleAddMultiDelivery}
          item={item}
          ddProducts={addProducts}
          routes={routes}
          allEdit={allEdit}
          remainingProducts={remainingProducts}
        />
      </div>
    </div>
  );
}
