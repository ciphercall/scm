import React, { useState } from "react";
import { InputField } from "../ui/FromField.jsx";
import { PlusCircleIcon, TrashIcon } from "@heroicons/react/16/solid";
import clsx from "clsx";

export default function AddProduct({
  data,
  products,
  setProducts,
  remainingProducts,
  errorKeys,
}) {
  const [errors, setErrors] = useState({});

  // Get remaining quantity for a product batch
  const getRemainingQty = (productId, batchNo) => {
    if (!productId || !batchNo) return 0;
    const found = remainingProducts.find(
      (rp) =>
        String(rp.productId) === String(productId) && rp.batchNo === batchNo,
    );
    return found?.remainingQty ?? 0;
  };

  // Validate product quantity against remaining stock
  const validateQuantity = (productId, batchNo, quantity) => {
    if (!quantity || isNaN(quantity)) return "Quantity is required";
    if (Number(quantity) <= 0) return "Quantity must be positive";

    const remQty = getRemainingQty(productId, batchNo);
    if (Number(quantity) > remQty) return `Max allowed: ${remQty}`;

    return null;
  };

  const handleProductChange = (index, e) => {
    const { name, value } = e.target;
    const updatedProducts = [...products];

    updatedProducts[index] = {
      ...updatedProducts[index],
      [name]: value,
    };

    // Validate quantity in real-time
    if (name === "quantity") {
      const error = validateQuantity(
        updatedProducts[index].productId,
        updatedProducts[index].batchNo,
        value,
      );

      setErrors((prev) => ({
        ...prev,
        [index]: error || null,
      }));
    }

    setProducts(updatedProducts);
  };

  const handleSelectChange = (index, e) => {
    const [productId, batchNo] = e.target.value.split("|");
    const selectedProduct = data.find(
      (p) => String(p.productId) === productId && p.batchNo === batchNo,
    );

    const updatedProducts = [...products];
    updatedProducts[index] = {
      productId,
      batchNo,
      productname: selectedProduct?.productname || "",
      quantity: "",
    };

    // Clear errors when product changes
    setErrors((prev) => {
      const newErrors = { ...prev };
      delete newErrors[index];
      return newErrors;
    });

    setProducts(updatedProducts);
  };

  const addMoreProduct = () => {
    // Validate all current products before adding new one
    const hasErrors = products.some((p, idx) => {
      if (!p.productId || !p.batchNo) return true;

      const quantityError = validateQuantity(
        p.productId,
        p.batchNo,
        p.quantity,
      );

      if (quantityError) {
        setErrors((prev) => ({ ...prev, [idx]: quantityError }));
        return true;
      }

      return false;
    });

    if (hasErrors) return;

    setProducts([
      ...products,
      { productId: "", productname: "", batchNo: "", quantity: "" },
    ]);
  };

  const removeProduct = (index) => {
    const updated = [...products];
    updated.splice(index, 1);
    setProducts(updated);

    // Remove error for deleted product
    setErrors((prev) => {
      const newErrors = { ...prev };
      delete newErrors[index];

      // Reindex remaining errors
      const result = {};
      Object.keys(newErrors).forEach((key) => {
        const numKey = Number(key);
        if (numKey > index) {
          result[numKey - 1] = newErrors[key];
        } else if (numKey < index) {
          result[numKey] = newErrors[key];
        }
      });

      return result;
    });
  };

  // Get available products that haven't been selected yet
  const getAvailableProducts = (currentIndex) => {
    return data.filter((supply) => {
      const remaining = remainingProducts.find(
        (rp) =>
          String(rp.productId) === String(supply.productId) &&
          rp.batchNo === supply.batchNo,
      );

      if (!remaining || remaining.remainingQty <= 0) return false;

      const isSelectedElsewhere = products.some(
        (p, i) =>
          i !== currentIndex &&
          String(p.productId) === String(supply.productId) &&
          p.batchNo === supply.batchNo,
      );

      return !isSelectedElsewhere;
    });
  };

  // Check if there are any available products left to add
  const hasAvailableProducts = () => {
    const allAvailable = data.filter((supply) => {
      const remaining = remainingProducts.find(
        (rp) =>
          String(rp.productId) === String(supply.productId) &&
          rp.batchNo === supply.batchNo,
      );
      return remaining && remaining.remainingQty > 0;
    });

    // Get all currently selected product-batch combinations
    const selectedCombinations = products
      .map((p) => `${p.productId}|${p.batchNo}`)
      .filter(Boolean);

    // Check if there's any available product not selected
    return allAvailable.some(
      (supply) =>
        !selectedCombinations.includes(`${supply.productId}|${supply.batchNo}`),
    );
  };

  return (
    <div>
      <h3 className="mb-2 font-medium text-gray-700 dark:text-gray-200">
        Products
      </h3>

      {products.map((product, index) => {
        const remQty = getRemainingQty(product.productId, product.batchNo);
        const hasLocalError = !!errors[index];
        const hasParentError =
          !!errorKeys[`quantity-${index}`] || !!errorKeys[`product-${index}`];
        const availableProducts = getAvailableProducts(index);

        return (
          <div key={index} className="mb-4 space-y-1">
            <div className="flex items-center gap-2">
              {/* Product select */}
              <select
                name="productname"
                value={
                  product.productId && product.batchNo
                    ? `${product.productId}|${product.batchNo}`
                    : ""
                }
                onChange={(e) => handleSelectChange(index, e)}
                className={clsx(
                  "dark:bg-secondary flex-1 rounded border border-gray-300 bg-gray-200 p-2 text-sm dark:border-gray-600 dark:bg-gray-700",
                  hasParentError && "border-red-500 focus:border-red-500",
                )}
                data-error-key={`product-${index}`}
                required
              >
                <option value="" disabled>
                  {availableProducts.length > 0
                    ? "Select Product"
                    : "No available products"}
                </option>
                {availableProducts.map((supply) => (
                  <option
                    key={`${supply.productId}-${supply.batchNo}`}
                    value={`${supply.productId}|${supply.batchNo}`}
                  >
                    {supply.productname} → {supply.batchNo} (Remaining:{" "}
                    {remainingProducts.find(
                      (rp) =>
                        String(rp.productId) === String(supply.productId) &&
                        rp.batchNo === supply.batchNo,
                    )?.remainingQty || 0}
                    )
                  </option>
                ))}
              </select>

              {/* Quantity input */}
              <InputField
                name="quantity"
                type="number"
                value={product.quantity}
                onChange={(e) => handleProductChange(index, e)}
                placeholder="Qty"
                min="1"
                max={remQty}
                data-error-key={`quantity-${index}`}
                className={clsx(
                  "max-w-[100px]",
                  (hasLocalError || hasParentError) &&
                    "border-red-500 focus:border-red-500",
                )}
                disabled={!product.productId || !product.batchNo}
              />

              {/* Remove product button */}
              {products.length > 1 && (
                <button
                  onClick={() => removeProduct(index)}
                  className="text-red-500 hover:text-red-700"
                  type="button"
                  aria-label="Remove product"
                >
                  <TrashIcon className="h-5 w-5" />
                </button>
              )}
            </div>

            {/* Show validation error messages */}
            {(hasLocalError || hasParentError) && (
              <span className="text-xs text-red-500">
                {errors[index] || "This field is required"}
              </span>
            )}

            {/* Remaining quantity display */}
            {product.productId && product.batchNo && (
              <span
                className={clsx(
                  "text-xs",
                  remQty > 0 ? "text-green-500" : "text-red-500",
                )}
              >
                Remaining: {remQty} pcs
              </span>
            )}
          </div>
        );
      })}

      {/* Only show Add Product button if there are available products left */}
      {hasAvailableProducts() && (
        <button
          type="button"
          onClick={addMoreProduct}
          className="mt-2 flex items-center gap-1 text-sm text-blue-500"
          aria-label="Add product"
        >
          <PlusCircleIcon className="h-5 w-5" />
          Add Product
        </button>
      )}
    </div>
  );
}
