import React from "react";
import { sectorCodeDisplay } from "@/services/SectorService";

// KeyValuePair component for individual fields with colored labels and values
const KeyValuePair = ({ name, value }) => {
  return (
    <div className="flex justify-between py-2">
      <div className="font-semibold text-gray-600 dark:text-gray-300">
        {name}
      </div>
      <div className="text-gray-900 dark:text-gray-100">{value}</div>
    </div>
  );
};

// StatusBadge component to handle the color of status based on its value
const StatusBadge = ({ status }) => {
  const statusColors = {
    approved: "bg-green-500 text-white",
    pending: "bg-orange-500 text-white",
    declined: "bg-red-500 text-white",
  };

  return (
    <span
      className={`rounded-full px-3 py-1 text-sm font-semibold ${statusColors[status]}`}
    >
      {status}
    </span>
  );
};

// Main SectorDetails component
const SectorDetails = ({ details }) => {
  if (!details) {
    return <div>Loading...</div>;
  }

  return (
    <div className="mx-auto max-w-3xl rounded-lg bg-white p-6 shadow-lg dark:bg-gray-800">
      <h2 className="mb-4 text-center text-2xl font-bold text-gray-800 dark:text-white">
        SalesPoint Details
      </h2>

      {/* Flexbox layout for two columns */}
      <div className="flex gap-6">
        {/* Left Column */}
        <div className="w-1/2">
          <KeyValuePair value={details?.company?.nameEn} name="Company " />
          <KeyValuePair
            value={!!Number(details?.isFarm) ? "Yes" : "No"}
            name="Is Farm"
          />
          <KeyValuePair
            name={"SalesPoint Type"}
            value={details?.sectorType || "N/A"}
          />
          <KeyValuePair
            name={"Feed DepotCost"}
            value={details?.feedDepotCost || "N/A"}
          />
          <KeyValuePair
            name={"Incharge Name"}
            value={details?.inchargeName || "N/A"}
          />
          <KeyValuePair
            name={"Incharge Address"}
            value={details?.inchargeAddress || "N/A"}
          />
          <KeyValuePair name={"Description"} value={details?.description} />
        </div>

        {/* Middle Divider with blue border */}
        <div className="border-l-2 border-blue-500"></div>

        {/* Right Column */}
        <div className="w-1/2">
          <KeyValuePair name={"Name"} value={details?.name} />
          <KeyValuePair
            name={"Sector Code"}
            value={
              <span className="font-mono">
                {sectorCodeDisplay(details)}
              </span>
            }
          />
          <KeyValuePair
            value={!!Number(details?.isSalesPoint) ? "Yes" : "No"}
            name="Sales Point"
          />
          <KeyValuePair
            name="Main Inventory"
            value={!!Number(details?.isMainInventory) ? "Yes" : "No"}
          />
          <KeyValuePair
            name={"Sales Point Name"}
            value={details?.salesPointName || "N/A"}
          />
          <KeyValuePair
            name={"Chicks DepotCost"}
            value={details?.chicksDepotCost || "N/A"}
          />
          <KeyValuePair
            name={"Incharge Phone"}
            value={details?.inchargePhone || "N/A"}
          />
        </div>
      </div>

      {/* Status at the bottom */}
      <div className="mt-4 text-center">
        <span>Status :</span> <StatusBadge status={details?.status} />
      </div>
    </div>
  );
};

export default SectorDetails;
