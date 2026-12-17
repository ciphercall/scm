import React, { Fragment } from "react";
import Icon from "@/components/ui/Icon";
import { useSelector, useDispatch } from "react-redux";
import { Transition } from "@headlessui/react";
import {
  handleCustomizerDefault,
  handleCustomizerQuick,
  handleCustomizerMaintenanceSidebar,
} from "@/store/layout";
import SimpleBar from "simplebar-react";
import clsx from "clsx";
import {
  AdjustmentsVerticalIcon,
  WrenchScrewdriverIcon,
} from "@heroicons/react/16/solid/index.js";

const SideSettings = ({
  children,
  poweredBy,
  className,
  width,
  reloading,
  handleReload,
}) => {
  const isOpen = useSelector((state) => {
    if (poweredBy === "default-setting") {
      return state.layout.customizerDefault;
    }

    if (poweredBy === "quick-setting") {
      return state.layout.customizerQuick;
    }

    if (poweredBy === "maintenance-sidebar") {
      return state.layout.customizerMaintenanceSidebar;
    }

    return false;
  });

  const dispatch = useDispatch();

  const setCustomizer = (val) => {
    if (poweredBy === "default-setting") {
      dispatch(handleCustomizerDefault(val));
    } else if (poweredBy === "quick-setting") {
      dispatch(handleCustomizerQuick(val));
    } else if (poweredBy === "maintenance-sidebar") {
      dispatch(handleCustomizerMaintenanceSidebar(val));
    }
  };

  return (
    <div>
      {!isOpen && (
        <span
          className={clsx(
            "cursor-pointer items-center px-2 py-2 text-sm font-medium shadow-deep",
            className,
          )}
          onClick={() => {
            setCustomizer(true);
            handleReload?.();
          }}
        >
          {poweredBy === "default-setting" && (
            <span className="flex items-center justify-center rounded-full bg-slate-800 shadow-md hover:bg-slate-700">
              <Icon
                icon="clarity:settings-line"
                className="h-6 w-6 animate-spin text-lg text-slate-50"
              />
            </span>
          )}

          {poweredBy === "quick-setting" && (
            <span className="ltr:ml relative hidden md:inline-block rtl:mr-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-yellow-400 opacity-75"></span>
              <AdjustmentsVerticalIcon className="h-6 w-6 text-lg text-slate-50" />
            </span>
          )}

          {poweredBy === "maintenance-sidebar" && (
            <span className="ltr:ml relative hidden md:inline-block rtl:mr-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-pink-500 opacity-75"></span>
              <WrenchScrewdriverIcon className="h-6 w-6 text-lg text-slate-50" />
            </span>
          )}
        </span>
      )}

      <div
        className={clsx(
          "setting-wrapper fixed top-0 z-[9999] h-screen border border-slate-200 bg-white pb-[100px] shadow-base2 transition-all duration-150 dark:border-slate-700 dark:bg-slate-800 dark:shadow-base3 md:pb-6 ltr:right-0 rtl:left-0",
          width,
          isOpen
            ? "visible translate-x-0 opacity-100"
            : "invisible opacity-0 ltr:translate-x-full rtl:-translate-x-full",
        )}
      >
        <SimpleBar className="h-full px-2">
          <header className="-mx-6 flex items-center justify-between border-b border-slate-100 px-6 py-[15px] dark:border-slate-700">
            {poweredBy === "default-setting" && (
              <div>
                <span className="block text-xl font-medium text-slate-900 dark:text-[#eee]">
                  Theme customizer
                </span>
                <span className="block text-sm font-light text-[#68768A] dark:text-[#eee]">
                  Customize & Preview in Real Time
                </span>
              </div>
            )}
            {poweredBy === "quick-setting" && (
              <div>
                <span className="block text-xl font-medium uppercase text-slate-900 dark:text-[#eee]">
                  Quick Access
                </span>
              </div>
            )}
            {poweredBy === "maintenance-sidebar" && (
              <div>
                <span className="block text-xl font-medium uppercase text-slate-900 dark:text-[#eee]">
                  Maintenance Sidebar
                </span>
              </div>
            )}
            <div
              className="cursor-pointer text-2xl text-slate-800 dark:text-slate-200"
              onClick={() => setCustomizer(false)}
            >
              <Icon icon="heroicons-outline:x" />
            </div>
          </header>

          {children}
        </SimpleBar>
      </div>

      <Transition as={Fragment} show={isOpen}>
        <div
          className="overlay fixed inset-0 z-[999] bg-white bg-opacity-0"
          onClick={() => setCustomizer(false)}
        ></div>
      </Transition>
    </div>
  );
};

export default SideSettings;