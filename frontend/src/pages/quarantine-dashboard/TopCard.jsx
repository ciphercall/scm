import React from "react";
import { ArrowTrendingUpIcon } from "@heroicons/react/24/solid";

export default function TopCard({ title, value, icon }) {
  return (
    <div className="rounded-lg bg-cyan-700/20 p-4 shadow-md shadow-yellow-500">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="pb-2 text-lg font-semibold">{title}</h1>
          <div className="flex items-center gap-2">
            {icon}
            <p>{value}</p>
          </div>
        </div>
        <ArrowTrendingUpIcon className="h-8 w-8" />
      </div>
    </div>
  );
}
