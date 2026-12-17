import { useState } from "react";
import { InputField } from "../ui/FromField.jsx";
import { CheckIcon, XMarkIcon } from "@heroicons/react/16/solid";

export default function NewProduct({
  products,
  setProducts,
  onCancel,
  availableProducts,
}) {
  const [newProduct, setNewProduct] = useState({
    productId: "",
    productname: "",
    batchNo: "",
    quantity: "",
  });

  const addedKeys = products.map((p) => `${p.productId}-${p.batchNo}`);

  const filteredProducts = availableProducts.filter(
    (p) => !addedKeys.includes(`${p.productId}-${p.batchNo}`),
  );

  const handleChange = (e) => {
    const { name, value } = e.target;

    if (name === "productKey") {
      const [productId, batchNo] = value.split("|");
      const selected = availableProducts.find(
        (p) =>
          String(p.productId) === productId && String(p.batchNo) === batchNo,
      );

      if (selected) {
        setNewProduct((prev) => ({
          ...prev,
          productId: selected.productId,
          productname: selected.productname,
          batchNo: selected.batchNo,
          quantity: "", // Reset quantity when product changes
        }));
      }
    } else {
      setNewProduct((prev) => ({ ...prev, [name]: value }));
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const { productId, quantity, batchNo } = newProduct;
    if (!productId || !quantity || !batchNo) return;

    setProducts([...products, newProduct]);
    onCancel();
  };

  // Find the selected product to get its max quantity
  const selectedProduct = availableProducts.find(
    (p) =>
      String(p.productId) === String(newProduct.productId) &&
      String(p.batchNo) === String(newProduct.batchNo),
  );

  const maxQuantity = selectedProduct ? selectedProduct.quantity : "";

  return (
    <div className="mt-3 rounded-lg bg-white p-3 dark:bg-neutral-900">
      <h4 className="mb-2 text-sm font-medium">Add New Product</h4>
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="flex justify-between gap-2">
          {/* Product Dropdown */}
          <select
            name="productKey"
            value={
              newProduct.productId && newProduct.batchNo
                ? `${newProduct.productId}|${newProduct.batchNo}`
                : ""
            }
            onChange={handleChange}
            className="text-gray-2 block w-full rounded border border-gray-600 px-3 py-2 text-sm focus:border-blue-500 focus:ring-blue-500 dark:bg-gray-800"
            required
          >
            <option value="">Select Product</option>
            {filteredProducts.map((product) => (
              <option
                key={`${product.productId}-${product.batchNo}`}
                value={`${product.productId}|${product.batchNo}`}
              >
                {product.productname} — Batch: {product.batchNo} (Available:{" "}
                {product.quantity})
              </option>
            ))}
          </select>

          {/* Quantity Field */}
          <InputField
            name="quantity"
            type="number"
            value={newProduct.quantity}
            onChange={handleChange}
            placeholder="Qty"
            min="1"
            max={maxQuantity}
            required
          />
        </div>

        {selectedProduct && (
          <div className="text-xs text-gray-400">
            Maximum available: {maxQuantity}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="flex items-center gap-1 rounded border px-3 py-1 text-sm"
          >
            <XMarkIcon className="h-4 w-4" />
            Cancel
          </button>
          <button
            type="submit"
            className="flex items-center gap-1 rounded bg-blue-500 px-3 py-1 text-sm text-white"
          >
            <CheckIcon className="h-4 w-4" />
            Add
          </button>
        </div>
      </form>
    </div>
  );
}
