import { Fragment, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Menu, Transition } from "@headlessui/react";
import Icon from "@/components/ui/Icon.jsx";
import { EllipsisVerticalIcon } from "@heroicons/react/24/solid";
import Renderer from "@/components/ui/authorization/Renderer.jsx";
import clsx from "clsx";

export default function SimpleMenu({
  handleAction,
  className,
  DropClassName,
  id,
  actions,
}) {
  const buttonRef = useRef(null);
  const [coords, setCoords] = useState(null);

  const updatePosition = () => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    // position: fixed is already viewport-relative — do NOT add window.scrollX/scrollY here,
    // or the panel gets pushed off-screen by however far the page is scrolled.
    setCoords({
      top: rect.bottom + 4, // 4px gap, mirrors old top-[110%]
      left: rect.right, // panel right-aligns to button, like old right-0
    });
  };

  // Recompute on open, and keep in sync with scroll/resize while open
  useLayoutEffect(() => {
    if (!coords) return;
    const handler = () => updatePosition();
    window.addEventListener("scroll", handler, true);
    window.addEventListener("resize", handler);
    return () => {
      window.removeEventListener("scroll", handler, true);
      window.removeEventListener("resize", handler);
    };
  }, [coords]);

  return (
    <div className={className}>
      <Menu as="div" className="relative inline-block text-left">
        {({ open }) => {
          // Menu just opened -> compute position for the portal
          if (open && !coords) {
            // schedule after render to avoid setState-during-render warnings
            requestAnimationFrame(updatePosition);
          }
          if (!open && coords) {
            // reset so position recalculates fresh next time it opens
            requestAnimationFrame(() => setCoords(null));
          }

          return (
            <>
              <Menu.Button ref={buttonRef} as="span" className="block w-full text-center text-xl">
                <EllipsisVerticalIcon className="h-6 w-6 cursor-pointer rounded-full font-bold text-amber-500 hover:bg-gray-200/20" />
              </Menu.Button>

              {open &&
                coords &&
                createPortal(
                  <Transition
                    as={Fragment}
                    show={open}
                    enter="transition ease-out duration-100"
                    enterFrom="transform opacity-0 scale-95"
                    enterTo="transform opacity-100 scale-100"
                    leave="transition ease-in duration-75"
                    leaveFrom="transform opacity-100 scale-100"
                    leaveTo="transform opacity-0 scale-95"
                  >
                    <Menu.Items
                      static
                      className={clsx(
                        "fixed w-[140px] z-[9999] -translate-x-full rounded-md bg-white shadow-lg ring-1 ring-black/5 focus:outline-none dark:bg-slate-800",
                        DropClassName,
                      )}
                      style={{ top: coords.top, left: coords.left }}
                    >
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {actions?.map((item) => (
                          <Renderer
                            key={item.value}
                            permissions={item.permission ? [item.permission] : []}
                          >
                            <Menu.Item>
                              {({ close }) => (
                                <div
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleAction(item.value, id);
                                    close();
                                  }}
                                  className={`${
                                    item.name === "delete"
                                      ? "bg-danger-500 bg-opacity-30 text-danger-500 hover:bg-opacity-100 hover:text-white"
                                      : "hover:bg-slate-900 hover:text-white dark:hover:bg-slate-600 dark:hover:bg-opacity-50"
                                  } flex w-full cursor-pointer items-center space-x-2 border-b border-b-gray-500 border-opacity-10 px-4 py-2 text-sm first:rounded-t last:rounded-b rtl:space-x-reverse`}
                                >
                                  <Icon className="h-5 w-5" icon={item.icon} />
                                  <span className="font-bold capitalize">{item.name}</span>
                                </div>
                              )}
                            </Menu.Item>
                          </Renderer>
                        ))}
                      </div>
                    </Menu.Items>
                  </Transition>,
                  document.body,
                )}
            </>
          );
        }}
      </Menu>
    </div>
  );
}