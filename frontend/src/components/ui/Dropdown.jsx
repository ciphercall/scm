import { Menu, Transition } from "@headlessui/react";
import { Fragment, useEffect, useRef, useState, useCallback } from "react";
import { createPortal } from "react-dom";
import { NavLink } from "react-router-dom";
import Icon from "@/components/ui/Icon";

// Renders Menu.Items into document.body via a portal, positioned against
// the trigger button's live coordinates. This escapes any stacking context
// / overflow clipping created by parent containers (e.g. table rows/cells).
function MenuItemsPortal({ open, buttonRef, align, children, className }) {
  const [coords, setCoords] = useState(null);

  const updatePosition = useCallback(() => {
    const btn = buttonRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    setCoords({
      top: rect.bottom + 4, // small gap below the button
      left: align === "left" ? rect.left : undefined,
      right: align === "left" ? undefined : window.innerWidth - rect.right,
    });
  }, [buttonRef, align]);

  useEffect(() => {
    if (!open) return;
    updatePosition();
    window.addEventListener("scroll", updatePosition, true);
    window.addEventListener("resize", updatePosition);
    return () => {
      window.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("resize", updatePosition);
    };
  }, [open, updatePosition]);

  if (!open || !coords) return null;

  return createPortal(
    <div
      style={{
        position: "fixed",
        top: coords.top,
        left: coords.left,
        right: coords.right,
        zIndex: 9999,
      }}
    >
      <Menu.Items
        static
        className={`origin-top-right border border-slate-100
        rounded bg-white dark:bg-slate-800 dark:border-slate-700 shadow-dropdown
        ${className}`}
      >
        {children}
      </Menu.Items>
    </div>,
    document.body,
  );
}

const Dropdown = ({
  label = "Dropdown",
  wrapperClass = "inline-block",
  labelClass = "label-class-custom",
  children,
  classMenuItems = "mt-2 w-[220px]",
  items = [
    {
      label: "Action",
      link: "#",
    },
    {
      label: "Another action",
      link: "#",
    },
    {
      label: "Something else here",
      link: "#",
    },
  ],
  classItem = "px-4 py-2",
  className = "",
  align = "right", // "right" (default, ltr:right-0 behaviour) or "left"
}) => {
  const buttonRef = useRef(null);

  return (
    <div className={`relative ${wrapperClass}`}>
      <Menu as="div" className={`block w-full ${className}`}>
        {({ open }) => (
          <>
            <Menu.Button ref={buttonRef} className="block w-full">
              <div className={labelClass}>{label}</div>
            </Menu.Button>

            <MenuItemsPortal
              open={open}
              buttonRef={buttonRef}
              align={align}
              className={classMenuItems}
            >
              <Transition
                as={Fragment}
                show={open}
                appear
                enter="transition ease-out duration-100"
                enterFrom="transform opacity-0 scale-95"
                enterTo="transform opacity-100 scale-100"
                leave="transition ease-in duration-75"
                leaveFrom="transform opacity-100 scale-100"
                leaveTo="transform opacity-0 scale-95"
              >
                <div>
                  {children
                    ? children
                    : items?.map((item, index) => (
                        <Menu.Item key={index}>
                          {({ active }) => (
                            <div
                              className={`${
                                active
                                  ? "bg-slate-100 text-slate-900 dark:bg-slate-600 dark:text-slate-300 dark:bg-opacity-50"
                                  : "text-slate-600 dark:text-slate-300"
                              } block     ${
                                item.hasDivider
                                  ? "border-t border-slate-100 dark:border-slate-700"
                                  : ""
                              }`}
                            >
                              {item.link ? (
                                <NavLink
                                  to={item.link}
                                  className={`block ${classItem}`}
                                >
                                  {item.icon ? (
                                    <div className="flex items-center">
                                      <span className="block text-xl ltr:mr-3 rtl:ml-3">
                                        <Icon icon={item.icon} />
                                      </span>
                                      <span className="block text-sm">
                                        {item.label}
                                      </span>
                                    </div>
                                  ) : (
                                    <span className="block text-sm">
                                      {item.label}
                                    </span>
                                  )}
                                </NavLink>
                              ) : (
                                <div
                                  className={`block cursor-pointer ${classItem}`}
                                >
                                  {item.icon ? (
                                    <div className="flex items-center">
                                      <span className="block text-xl ltr:mr-3 rtl:ml-3">
                                        <Icon icon={item.icon} />
                                      </span>
                                      <span className="block text-sm">
                                        {item.label}
                                      </span>
                                    </div>
                                  ) : (
                                    <span className="block text-sm">
                                      {item.label}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </Menu.Item>
                      ))}
                </div>
              </Transition>
            </MenuItemsPortal>
          </>
        )}
      </Menu>
    </div>
  );
};

export default Dropdown;