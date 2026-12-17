import { useState } from "react";
import { InputField } from "../../components/ui/FromField";
import { TrashIcon } from "@heroicons/react/16/solid";

export default function EditMultiDelivery({
  delivery,
  onSave,
  onCancel,
  availableProducts,
  routes,
}) {
  const [formData, setFormData] = useState({
    name: delivery.name || "",
    address: delivery.address || "",
    phone: delivery.phone || "",
    route: delivery.route || "",
  });

  const [deliveryProducts, setDeliveryProducts] = useState(
    delivery.products || [],
  );

  // Create a map of available quantities for easy lookup
  const availableQuantitiesMap = availableProducts.reduce((acc, product) => {
    const id = product.productId || product.productid;
    const key = `${id}-${product.batchNo}`;
    acc[key] = product.quantity || product.qty || 0;
    return acc;
  }, {});

  const handleProductChange = (index, field, value) => {
    const updated = [...deliveryProducts];

    if (field === "productId") {
      // When product changes, reset quantity and get new max value
      const selectedProduct = availableProducts.find(
        (p) =>
          String(p.productId) === String(value) ||
          String(p.productid) === String(value),
      );

      const batchNo = selectedProduct?.batchNo || "";
      const maxQty = getAvailableQuantity(value, batchNo);

      updated[index] = {
        ...updated[index],
        productId: value,
        batchNo: batchNo,
        quantity: Math.min(updated[index]?.quantity || 1, maxQty),
      };
    } else if (field === "quantity") {
      const numericValue = Number(value);
      const productId = updated[index]?.productId;
      const batchNo = updated[index]?.batchNo;
      const maxQty = getAvailableQuantity(productId, batchNo);

      // Ensure quantity doesn't exceed available stock
      updated[index] = {
        ...updated[index],
        quantity: Math.min(numericValue, maxQty),
      };
    } else {
      updated[index] = {
        ...updated[index],
        [field]: field === "quantity" ? Number(value) : value,
      };
    }

    setDeliveryProducts(updated);
  };

  const handleRemoveProduct = (index) => {
    const updated = [...deliveryProducts];
    updated.splice(index, 1);
    setDeliveryProducts(updated);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const selectedRoute = routes.find((r) => r.value === formData.route);
    onSave({
      ...delivery,
      ...formData,
      route: selectedRoute.value,
      products: deliveryProducts.filter((p) => p.productId && p.quantity),
    });
  };

  // Get available quantity for a product
  const getAvailableQuantity = (productId, batchNo) => {
    if (!productId || !batchNo) return 0;
    const key = `${productId}-${batchNo}`;
    return availableQuantitiesMap[key] || 0;
  };

  // Find the product details by ID
  const getProductDetails = (productId) => {
    return availableProducts.find(
      (p) =>
        String(p.productId) === String(productId) ||
        String(p.productid) === String(productId),
    );
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <InputField
          label="Name"
          value={formData.name}
          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
          required
        />
        <InputField
          label="Phone"
          value={formData.phone}
          onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
        />
        <InputField
          label="Address"
          value={formData.address}
          onChange={(e) =>
            setFormData({ ...formData, address: e.target.value })
          }
          required
        />

        <select
          value={formData.route}
          onChange={(e) => setFormData({ ...formData, route: e.target.value })}
          className="flex-1 rounded border bg-gray-200 p-2 text-sm dark:bg-gray-800"
          required
        >
          <option value="">Select Route</option>
          {routes.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-3">
        <h4 className="text-sm font-medium">Products</h4>
        {deliveryProducts.map((product, index) => {
          const productDetails = getProductDetails(product.productId);
          const batchNo = productDetails?.batchNo || product.batchNo || "";
          const maxQty = getAvailableQuantity(product.productId, batchNo);

          return (
            <div key={index} className="flex items-center gap-2">
              <select
                value={product.productId || ""}
                onChange={(e) =>
                  handleProductChange(index, "productId", e.target.value)
                }
                className="flex-1 rounded border bg-gray-200 p-2 text-sm dark:bg-gray-800"
                required
              >
                <option value="">Select Product</option>
                {availableProducts.map((p) => {
                  const id = p.productId || p.productid;
                  const availableQty = getAvailableQuantity(id, p.batchNo);
                  return (
                    <option
                      key={`${id}-${p.batchNo}`}
                      value={id}
                      disabled={availableQty <= 0}
                    >
                      {p.productname} - {p.batchNo}
                      {` (Available: ${availableQty})`}
                    </option>
                  );
                })}
              </select>

              <InputField
                type="number"
                value={product.quantity || ""}
                onChange={(e) =>
                  handleProductChange(index, "quantity", e.target.value)
                }
                placeholder="Qty"
                min="1"
                max={maxQty}
                required
              />

              <span className="whitespace-nowrap text-xs text-gray-500">
                Max: {maxQty}
              </span>

              <button
                type="button"
                onClick={() => handleRemoveProduct(index)}
                className="text-red-500"
              >
                <TrashIcon className="h-5 w-5" />
              </button>
            </div>
          );
        })}
      </div>

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded border px-4 py-2"
        >
          Cancel
        </button>
        <button
          type="submit"
          className="rounded bg-blue-500 px-4 py-2 text-white"
        >
          Save
        </button>
      </div>
    </form>
  );
}
