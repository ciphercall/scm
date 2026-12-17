import React from "react";
import clsx from "clsx";

export default function Card({ title, children, className }) {
  return (
    <div
      className={clsx(
        "rounded-lg bg-gradient-to-bl from-white to-gray-50 p-4 shadow-gray-400 dark:from-emerald-900/80 dark:to-emerald-800/50 dark:shadow dark:shadow-emerald-500",
        className,
      )}
    >
      <h6 className="pb-4 text-xl font-semibold capitalize">{title}</h6>
      {children}
    </div>
  );
}
