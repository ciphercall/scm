import React from "react";
import TopCard from "@/pages/egg-dashboard/TopCard.jsx";
import { FaCrown } from "react-icons/fa6";

export default function TopReward() {
  return (
    <div className="rounded-lg bg-cyan-700/20 p-4">
      <h1 className="pb-4 text-3xl font-semibold">Top Reward</h1>
      <div className="grid grid-cols-2 gap-4">
        <TopCard
          title="Top Product"
          value="12100"
          icon={<FaCrown className="h-5 w-5 text-yellow-500" />}
        />
        <TopCard
          title="Top Seler"
          value="12100"
          icon={<FaCrown className="h-5 w-5 text-yellow-500" />}
        />
        <TopCard
          title="Top Customer"
          value="12100"
          icon={<FaCrown className="h-5 w-5 text-yellow-500" />}
        />
        <TopCard
          title="Top Supplier"
          value="12100"
          icon={<FaCrown className="h-5 w-5 text-yellow-500" />}
        />
        <TopCard
          title="Top Farmer"
          value="12100"
          icon={<FaCrown className="h-5 w-5 text-yellow-500" />}
        />
      </div>
    </div>
  );
}
