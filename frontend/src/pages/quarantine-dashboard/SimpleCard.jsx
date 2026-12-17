import React from "react";
import clsx from "clsx";

export default function SimpleCard({ title, value, className, icon }) {
  return (
    <div
      className={clsx(
        "rounded-lg bg-cyan-500 p-6 shadow-md shadow-cyan-500 dark:bg-cyan-500/50",
        className,
      )}
    >
      <h1 className="text-xl font-semibold text-white">{title}</h1>
      <div className="flex items-center gap-2 text-white">
        {icon}
        <p className="text-2xl font-bold">{value}</p>
      </div>
    </div>
  );
}
