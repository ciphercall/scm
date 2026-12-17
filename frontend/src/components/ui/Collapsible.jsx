import { useState } from "react";
import { ChevronDownIcon, ChevronUpIcon } from "@heroicons/react/24/outline";

export default function Collapsible({ title, children, defaultOpen = false }) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <div className="mb-4 overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex w-full items-center justify-between bg-gray-50 px-5 py-4 text-left hover:bg-gray-100 transition-colors"
      >
        <span className="text-lg font-semibold text-gray-800">{title}</span>
        {isOpen ? (
          <ChevronUpIcon className="h-6 w-6 text-gray-500" />
        ) : (
          <ChevronDownIcon className="h-6 w-6 text-gray-500" />
        )}
      </button>
      
      {/*  handles the logic */}
      {isOpen && (
        <div className="border-t border-gray-200 p-5 animate-fadeIn">
          {children}
        </div>
      )}
    </div>
  );
}