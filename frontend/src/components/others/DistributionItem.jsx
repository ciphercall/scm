import MultiDelivery from "./MultiDelivery";
import { XMarkIcon } from "@heroicons/react/16/solid";
import ChicksDistributions from "@/pages/distributions/ChicksDistributions.jsx";
import { showErrorToast } from "@/utils/sweetAlertToast";

export default function DistributionItem({
  item, // stock metadata
  addProducts, // array of product items
  routes,
  subDeliveries,
  setSubDeliveries,
  allEdit,
  onClose,
  distributionTable,
  header,
  delivery,
  remainingProducts,
  handleUpdate,
  setMainDelivery,
  isMainDelivery,
}) {
  // ✅ Calculate remaining quantity for a product
  const calculateRemaining = (productName) => {
    const product = addProducts.find((p) => p.productname === productName);
    if (!product) return 0;

    const allocated = subDeliveries.reduce((sum, subDelar) => {
      const matchedProduct = subDelar.products?.find(
        (p) => p.productname === productName,
      );
      return sum + (matchedProduct ? Number(matchedProduct.quantity) : 0);
    }, 0);

    return Number(product.quantity) - allocated;
  };

  const handleAddSubDealer = (newSubDealer) => {
    const invalidProducts = newSubDealer.products.filter((product) => {
      const remaining = calculateRemaining(product.productname);
      return Number(product.quantity) > remaining;
    });

    if (invalidProducts.length > 0) {
      void showErrorToast(
        `Cannot add: exceeds stock for ${invalidProducts
          .map((product) => product.productname)
          .join(", ")}`,
      );
      return false;
    }

    setSubDeliveries((prev) => [...prev, newSubDealer]);
    return true;
  };

  const date = new Date();

  return (
    <div className="mx-auto w-full max-w-5xl py-5">
      <button
        onClick={onClose}
        className="absolute right-6 top-6 rounded-full p-1 hover:bg-gray-400 dark:hover:bg-gray-600"
      >
        <XMarkIcon className="h-6 w-6 cursor-pointer dark:text-gray-200" />
      </button>
      <div className="space-y-6">
        {/* Header */}
        {header && (
          <div className="pb-4 text-center">
            <h1 className="text-xl font-semibold dark:text-white md:text-2xl">
              {item.contactName}
            </h1>
            <p className="text-gray-800 dark:text-gray-400">
              {item.contactAddress}
            </p>
            <p className="text-gray-800 dark:text-gray-400">
              {date.toDateString()}
            </p>
          </div>
        )}

        {/* Products Table */}
        {distributionTable && (
          <div className="space-y-3">
            <h2 className="pb-2 text-center text-xl font-medium dark:text-gray-200">
              Products
            </h2>
            <div className="overflow-x-auto">
              <table className="dark:bg-muted min-w-full overflow-hidden rounded-lg bg-white shadow-sm">
                <thead className="bg-gray-200 dark:bg-gray-700">
                  <tr>
                    <th className="px-3 py-3 text-left text-xs font-medium text-gray-700 dark:text-gray-200">
                      Product Name
                    </th>
                    <th className="px-3 py-3 text-left text-xs font-medium text-gray-700 dark:text-gray-200">
                      Available
                    </th>
                    <th className="px-3 py-3 text-left text-xs font-medium text-gray-700 dark:text-gray-200">
                      Supply
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-gray-800">
                  {addProducts?.map((product) => {
                    const allocated = subDeliveries?.reduce((sum, subDelar) => {
                      const matchedProduct = subDelar.products?.find(
                        (p) =>
                          String(p.productId) === String(product.productId) &&
                          p.batchNo === product.batchNo,
                      );
                      return (
                        sum +
                        (matchedProduct
                          ? Number(matchedProduct.quantity || 0)
                          : 0)
                      );
                    }, 0);

                    const remaining = Number(product.quantity || 0) - allocated;

                    return (
                      <tr
                        key={`${product.productId}-${product.batchNo}`}
                        className="border-b border-gray-200 dark:border-gray-700"
                      >
                        <td className="px-3 py-3 text-sm dark:text-gray-400">
                          {product.productname} — Batch: {product.batchNo}
                        </td>
                        <td className="px-3 py-3 text-sm text-green-600 dark:text-green-400">
                          {remaining}
                        </td>
                        <td className="px-3 py-3 text-sm text-amber-600 dark:text-amber-600">
                          {product.quantity}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Main Dealer Section */}
        {isMainDelivery && (
          <ChicksDistributions
            delivery={delivery}
            setMainDelivery={setMainDelivery}
            routes={routes}
          />
        )}

        {/* SubDealer Section */}
        <MultiDelivery
          item={item} // stock metadata
          routes={routes}
          addProducts={addProducts} // array of product items
          deliveries={subDeliveries}
          setDeliveries={setSubDeliveries}
          onAddSubDealer={handleAddSubDealer}
          subDeliveries={subDeliveries}
          allEdit={allEdit}
          remainingProducts={remainingProducts}
        />

        {!distributionTable && (
          <button
            onClick={handleUpdate}
            className="btn mx-auto block bg-success-400 text-white hover:bg-success-500 dark:bg-success-600"
          >
            Update Delivery
          </button>
        )}
      </div>
    </div>
  );
}
