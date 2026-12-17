import React from "react";
import clsx from "clsx";

export default function PrintFooter({ title, className }) {
  return (
    <div className="w-full">
      <div className={clsx("grid gap-8 text-center text-sm mt-16", className)}>
        {title?.map((lbl) => (
          <div key={lbl} className="flex flex-col items-center">
            {/* Signature line */}
            <div className="mb-2 h-px w-32 border-t border-gray-400" />

            {/* Label */}
            <p className="font-medium text-gray-700">{lbl}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
