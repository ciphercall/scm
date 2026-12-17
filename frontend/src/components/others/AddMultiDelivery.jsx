import { useState } from "react";
import { PlusCircleIcon } from "@heroicons/react/16/solid";
import { InputField } from "../ui/FromField.jsx";
import AddProduct from "./AddProduct.jsx";
import clsx from "clsx";

export default function AddMultiDelivery({
  handleAddMultiDelivery,
  ddProducts,
  routes,
  remainingProducts,
}) {
  const [formData, setFormData] = useState({
    name: "",
    phone: "",
    address: "",
    route: "",
    receiverType: "sub",
  });

  const [products, setProducts] = useState([
    { productId: "", productname: "", quantity: "", batchNo: "" },
  ]);

  const [addingNewDelivery, setAddingNewDelivery] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const validateDelivery = () => {
    const errors = {};
    let isValid = true;

    // Subdealer info validation
    if (!formData.name) {
      errors.name = true;
      isValid = false;
    }
    if (!formData.phone) {
      errors.phone = true;
      isValid = false;
    }
    if (!formData.address) {
      errors.address = true;
      isValid = false;
    }
    if (!formData.route) {
      errors.route = true;
      isValid = false;
    }

    // Product validation
    products.forEach((p, idx) => {
      if (!p.productId || !p.batchNo) {
        errors[`product-${idx}`] = true;
        isValid = false;
      }

      if (!p.quantity || Number(p.quantity) <= 0) {
        errors[`quantity-${idx}`] = true;
        isValid = false;
      } else {
        // Check remaining quantity
        const remainingProduct = remainingProducts.find(
          (rp) =>
            String(rp.productId) === String(p.productId) &&
            rp.batchNo === p.batchNo,
        );

        if (remainingProduct) {
          const remainingQty = Number(remainingProduct.remainingQty);
          const requestedQty = Number(p.quantity);

          if (requestedQty > remainingQty) {
            errors[`quantity-${idx}`] = true;
            isValid = false;
          }
        } else {
          // Product not found in remaining products
          errors[`product-${idx}`] = true;
          isValid = false;
        }
      }
    });

    setFieldErrors(errors);

    if (!isValid) {
      const firstError = Object.keys(errors)[0];
      const el = document.querySelector(`[data-error-key="${firstError}"]`);
      if (el) el.focus();
      return false;
    }

    return true;
  };

  const handleSave = async () => {
    if (!validateDelivery()) return;

    setIsLoading(true);
    try {
      const payload = {
        ...formData,
        products: products.map((p) => ({
          productId: p.productId,
          productname: p.productname,
          quantity: Number(p.quantity),
          batchNo: p.batchNo,
        })),
      };

      console.log("Submitting:", payload);
      handleAddMultiDelivery(payload);

      // Reset form
      setFormData({ name: "", phone: "", address: "", route: "" });
      setProducts([
        { productId: "", productname: "", quantity: "", batchNo: "" },
      ]);
      setAddingNewDelivery(false);
      setError(null);
    } catch (err) {
      setError(err.message || "Failed to save delivery");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      {addingNewDelivery && (
        <div className="space-y-4">
          <form className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <InputField
              name="name"
              value={formData.name}
              onChange={handleInputChange}
              placeholder="Subdealer Name"
              data-error-key="name"
              className={clsx(
                fieldErrors.name && "border-red-500 focus:border-red-500",
              )}
              required
            />

            <InputField
              name="phone"
              value={formData.phone}
              onChange={handleInputChange}
              placeholder="Phone Number"
              data-error-key="phone"
              className={clsx(
                fieldErrors.phone && "border-red-500 focus:border-red-500",
              )}
              required
            />

            <select
              name="route"
              value={formData.route}
              onChange={handleInputChange}
              className={clsx(
                "rounded border border-gray-200 bg-white p-2 text-sm focus:outline-none dark:border-gray-600 dark:bg-gray-800",
                fieldErrors.route && "border-red-500 focus:border-red-500",
              )}
              data-error-key="route"
              required
            >
              <option value="" disabled>
                Select Route
              </option>
              {routes.map((route) => (
                <option key={route.value} value={route.value}>
                  {route.label}
                </option>
              ))}
            </select>

            <InputField
              name="address"
              value={formData.address}
              onChange={handleInputChange}
              placeholder="Address"
              data-error-key="address"
              className={clsx(
                "dark:border-gray-600 dark:bg-gray-800",
                fieldErrors.address && "border-red-500 focus:border-red-500",
              )}
              required
            />
          </form>

          <AddProduct
            data={ddProducts}
            products={products}
            setProducts={setProducts}
            remainingProducts={remainingProducts}
            errorKeys={fieldErrors}
          />
        </div>
      )}

      {error && (
        <div className="py-2 text-center text-sm text-red-500">{error}</div>
      )}

      <div className="flex justify-center">
        {!addingNewDelivery ? (
          <button
            onClick={() => setAddingNewDelivery(true)}
            className="flex items-center gap-1 rounded bg-blue-500 px-4 py-2 text-white"
          >
            <PlusCircleIcon className="h-5 w-5" />
            Add New Delivery
          </button>
        ) : (
          <div className="flex gap-4">
            <button
              onClick={() => {
                setAddingNewDelivery(false);
                setError(null);
              }}
              className="rounded border px-4 py-2"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={isLoading}
              className="flex items-center gap-2 rounded bg-green-500 px-4 py-2 text-white disabled:opacity-70"
            >
              {isLoading ? (
                <>
                  <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24">
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    ></circle>
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    ></path>
                  </svg>
                  Saving...
                </>
              ) : (
                "Save Delivery"
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
