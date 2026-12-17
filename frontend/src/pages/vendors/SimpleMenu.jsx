import { Menu } from "@headlessui/react";
import Icon from "@/components/ui/Icon.jsx";
import Dropdown from "@/components/ui/Dropdown.jsx";
import { EllipsisVerticalIcon } from "@heroicons/react/24/solid";
import Renderer from "@/components/ui/authorization/Renderer.jsx"
import clsx from "clsx";

export default function SimpleMenu({
  handleAction,
  className,
  DropClassName,
  id,
  actions,
}) {
  return (
    <div className={className}>
      <Dropdown
        classMenuItems={clsx(
          "right-0 w-[140px] top-[110%] z-[99]",
          DropClassName,
        )}
        label={
          <span className="block w-full text-center text-xl">
            <EllipsisVerticalIcon className="h-6 w-6 cursor-pointer rounded-full font-bold text-amber-500 hover:bg-gray-200/20" />
          </span>
        }
      >
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {actions?.map((item, i) => (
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
      </Dropdown>
    </div>
  );
}
