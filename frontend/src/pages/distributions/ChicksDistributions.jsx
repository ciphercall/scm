import { useState } from "react";
import { PencilSquareIcon } from "@heroicons/react/16/solid";

export default function ChicksDistributions({
  delivery,
  setMainDelivery,
  routes,
}) {
  const [edit, setEdit] = useState(false);
  const [formData, setFormData] = useState({
    dealerName: delivery.dealerName,
    dealerAddress: delivery.dealerAddress,
    route: delivery.route,
    phone: delivery.phone,
  });

  const handleChange = (e) => {
    const { name, value } = e.target;

    // Update local form state
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));

    // Update parent state
    setMainDelivery((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSave = () => {
    console.log("Updated delivery info:", formData);
    setEdit(false);
    // Here you could call an API to save the changes
  };

  const handleCancel = () => {
    setFormData({
      dealerName: delivery.dealerName,
      dealerAddress: delivery.dealerAddress,
      route: delivery.route,
      phone: delivery.phone,
    });
    setEdit(false);
  };

  return (
    <div className="mt-4 rounded-xl text-white shadow dark:bg-neutral-800">
      <div className="relative rounded-t-md border-b border-neutral-600 px-4 py-8">
        {edit ? (
          <div className="flex flex-col gap-2">
            <div className="flex flex-row gap-2">
              <div className="flex w-1/2 flex-col gap-1">
                <label className="text-black">Dealer Name:</label>
                <input
                  name="dealerName"
                  type="text"
                  value={formData.dealerName}
                  onChange={handleChange}
                  className="text-black w-full rounded border p-1"
                />
              </div>

              <div className="flex w-1/2 flex-col gap-1">
                <label className="text-black">Dealer Address:</label>
                <input
                  name="dealerAddress"
                  type="text"
                  value={formData.dealerAddress}
                  onChange={handleChange}
                  className="text-black w-full rounded border p-1"
                />
              </div>
            </div>

            <div className="flex flex-row gap-2">
              <div className="flex w-1/2 flex-col gap-1">
                <label className="text-black">Route:</label>
                <select
                  name="route"
                  value={formData.route}
                  onChange={handleChange}
                  className="text-black w-full rounded border p-1"
                >
                  <option value="">Select a route</option>
                  {routes.map((r) => (
                    <option key={r.id} value={r.name}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex w-1/2 flex-col gap-1">
                <label className="text-black">Phone:</label>
                <input
                  name="phone"
                  type="text"
                  value={formData.phone}
                  onChange={handleChange}
                  className="text-black w-full rounded border p-1"
                />
              </div>
            </div>

            <div className="mt-2 flex justify-center gap-4">
              <button
                onClick={handleSave}
                className="rounded bg-green-600 px-3 py-1 text-white"
              >
                Save
              </button>
              <button
                onClick={handleCancel}
                className="rounded bg-gray-500 px-3 py-1 text-white"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="text-center">
            <h2 className="text-3xl font-semibold">{formData.dealerName}</h2>
            <p className="text-xl text-gray-800 dark:text-gray-400">
              {formData.dealerAddress}
            </p>
            <p className="text-base text-gray-800 dark:text-gray-400">
              Route: {formData.route}
            </p>
            <p className="text-base text-gray-800 dark:text-gray-400">
              {formData.phone}
            </p>
          </div>
        )}

        {!edit && (
          <div className="absolute right-4 top-4">
            <PencilSquareIcon
              onClick={() => setEdit(true)}
              className="h-6 w-6 cursor-pointer hover:text-amber-500"
            />
          </div>
        )}
      </div>

      <div className="px-4 py-2">
        <table className="w-full">
          <thead>
            <tr>
              <th className="pb-2 text-left text-sm text-gray-700 dark:text-gray-200">
                Product Name
              </th>
              <th className="pb-2 text-center text-sm text-gray-700 dark:text-gray-200">
                Available
              </th>
              <th className="pb-2 text-right text-sm text-gray-700 dark:text-gray-200">
                Supply
              </th>
            </tr>
          </thead>
          <tbody>
            {delivery.products.map((product) => (
              <tr key={product.id}>
                <td className="py-1 text-left text-sm text-gray-800 dark:text-gray-300">
                  {product.productname} - {product.batchNo}
                </td>
                <td className="py-1 text-center text-sm text-green-500">
                  {product.remainingQty}
                </td>
                <td className="py-1 text-right text-sm text-amber-500">
                  {product.totalQty}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
