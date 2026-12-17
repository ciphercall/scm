import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { XMarkIcon } from "@heroicons/react/24/solid";
import clsx from "clsx";

export default function SlideInSidePanel({
  children,
  title,
  buttonClassName,
  isOpen,
  setIsOpen,
}) {
  const [mounted, setMounted] = useState(false);
  const panelRef = useRef(null);

  useEffect(() => {
    setMounted(true);
    // Remove the cleanup function that was causing the error
    // return () => setIsOpen(false); // This line was causing the error
  }, []); // Remove setIsOpen from dependencies

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (panelRef.current && !panelRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen, setIsOpen]); // Add setIsOpen to dependencies

  const modalContent = (
    <>
      {/* Vertical Toggle Buttons (Right side) */}
      <div
        className={clsx(
          "fixed z-50 flex -translate-y-1/2 rotate-90 transform flex-row gap-2",
          buttonClassName,
        )}
      >
        {!isOpen && (
          <button
            onClick={() => setIsOpen(!isOpen)}
            className="h-full rounded-l bg-green-600 px-3 py-2 text-sm text-white shadow-lg transition-all hover:bg-green-700"
          >
            {title}
          </button>
        )}
      </div>

      {/* Modal Overlay */}
      <div
        className={`z-60 bg-black/50 fixed inset-0 flex items-center justify-end bg-opacity-30 transition-opacity ${
          isOpen
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0"
        }`}
      >
        {/* Slide Panel */}
        <div
          ref={panelRef}
          className={`z-70 relative max-h-screen w-full max-w-2xl transform overflow-y-auto bg-white shadow-xl transition-transform duration-300 dark:bg-gray-800 ${
            isOpen ? "translate-x-0" : "translate-x-full"
          }`}
        >
          {/* Close Button */}
          <button
            onClick={() => setIsOpen(false)}
            className="z-80 absolute right-4 top-24 text-gray-600 hover:text-red-500 dark:text-gray-300"
          >
            <XMarkIcon className="h-6 w-6" />
          </button>

          {/* Panel Content */}
          <div className="min-h-screen space-y-4 pt-24">{children}</div>
        </div>
      </div>
    </>
  );

  return mounted ? createPortal(modalContent, document.body) : null;
}
