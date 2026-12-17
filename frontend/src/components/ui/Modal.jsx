import { Dialog, Transition } from "@headlessui/react";
import React, { Fragment, useState } from "react";
import Icon from "@/components/ui/Icon";
import Button from "./Button";

/**
 * Controlled mode (`uncontrol` false): pass `setActiveModal` only when Modal should render
 * the opener button; omit it when the parent opens the dialog (row actions, etc.).
 */
const Modal = ({
  activeModal,
  setActiveModal,
  onClose,
  noFade,
  disableBackdrop,
  className = "max-w-xl",
  children,
  footerContent,
  centered,
  scrollContent,
  themeClass = "bg-slate-900 dark:bg-slate-800 dark:border-b dark:border-slate-700",
  title,
  uncontrol,
  label = "Basic Modal",
  labelClass,
  fullScreen = false, // Add fullScreen prop with default value as false
}) => {
  const [showModal, setShowModal] = useState(false);

  const closeModal = () => {
    setShowModal(false);
  };

  const openModal = () => {
    setShowModal(!showModal);
  };
  const returnNull = () => {
    return null;
  };

  return (
    <>
      {uncontrol ? (
        <>
          <button
            type="button"
            onClick={openModal}
            className={`btn ${labelClass}`}
          >
            {label}
          </button>
          <Transition appear show={showModal} as={Fragment}>
            <Dialog
              as="div"
              className="relative z-[99999]"
              onClose={!disableBackdrop ? closeModal : returnNull}
            >
              {!disableBackdrop && (
                <Transition.Child
                  as={Fragment}
                  enter={noFade ? "" : "duration-300 ease-out"}
                  enterFrom={noFade ? "" : "opacity-0"}
                  enterTo={noFade ? "" : "opacity-100"}
                  leave={noFade ? "" : "duration-200 ease-in"}
                  leaveFrom={noFade ? "" : "opacity-100"}
                  leaveTo={noFade ? "" : "opacity-0"}
                >
                  <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm backdrop-filter" />
                </Transition.Child>
              )}

              <div className="fixed inset-0 overflow-y-auto">
                <div
                  className={`flex min-h-full justify-center p-3 text-center sm:p-6 ${
                    centered ? "items-center" : "items-start"
                  }`}
                >
                  <Transition.Child
                    as={Fragment}
                    enter={noFade ? "" : "duration-300  ease-out"}
                    enterFrom={noFade ? "" : "opacity-0 scale-95"}
                    enterTo={noFade ? "" : "opacity-100 scale-100"}
                    leave={noFade ? "" : "duration-200 ease-in"}
                    leaveFrom={noFade ? "" : "opacity-100 scale-100"}
                    leaveTo={noFade ? "" : "opacity-0 scale-95"}
                  >
                    <Dialog.Panel
                      className={`max-h-[calc(100vh-1.5rem)] flex flex-col transform overflow-hidden sm:max-h-[calc(100vh-3rem)] ${
                        fullScreen
                          ? "h-full w-full rounded-none" // Apply full screen styles if fullScreen is true
                          : `w-full ${className}`
                      } bg-white text-left align-middle shadow-xl transition-all dark:bg-slate-800`}
                    >
                      <div
                        className={`relative shrink-0 flex justify-between overflow-hidden px-5 py-4 text-white ${themeClass}`}
                      >
                        <h2 className="text-base font-medium capitalize leading-6 tracking-wider text-white">
                          {title}
                        </h2>
                        <button onClick={closeModal} className="text-[22px]">
                          <Icon icon="heroicons-outline:x" />
                        </button>
                      </div>
                      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-5 sm:px-6 sm:py-8">
                        {children}
                      </div>
                      {footerContent && (
                        <div className="shrink-0 flex justify-end space-x-3 border-t border-slate-100 px-4 py-3 dark:border-slate-700">
                          {footerContent}
                        </div>
                      )}
                    </Dialog.Panel>
                  </Transition.Child>
                </div>
              </div>
            </Dialog>
          </Transition>
        </>
      ) : (
        <>
          {typeof setActiveModal === "function" && (
            <button
              type="button"
              onClick={() => setActiveModal()}
              className={`btn ${
                labelClass || "btn-primary"
              } btn-sm btn-primary flex items-center rounded-xl`}
            >
              <Icon icon="heroicons:plus" className="mr-2" />
              {label}
            </button>
          )}
          <Transition appear show={activeModal} as={Fragment}>
            <Dialog as="div" className="relative z-[99999]" onClose={onClose}>
              <Transition.Child
                as={Fragment}
                enter={noFade ? "" : "duration-300 ease-out"}
                enterFrom={noFade ? "" : "opacity-0"}
                enterTo={noFade ? "" : "opacity-100"}
                leave={noFade ? "" : "duration-200 ease-in"}
                leaveFrom={noFade ? "" : "opacity-100"}
                leaveTo={noFade ? "" : "opacity-0"}
              >
                {!disableBackdrop && (
                  <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm backdrop-filter" />
                )}
              </Transition.Child>

              <div className="fixed inset-0 overflow-y-auto">
                <div
                  className={`flex min-h-full justify-center p-3 text-center sm:p-6 ${
                    centered ? "items-center" : "items-start"
                  }`}
                >
                  <Transition.Child
                    as={Fragment}
                    enter={noFade ? "" : "duration-300  ease-out"}
                    enterFrom={noFade ? "" : "opacity-0 scale-95"}
                    enterTo={noFade ? "" : "opacity-100 scale-100"}
                    leave={noFade ? "" : "duration-200 ease-in"}
                    leaveFrom={noFade ? "" : "opacity-100 scale-100"}
                    leaveTo={noFade ? "" : "opacity-0 scale-95"}
                  >
                    <Dialog.Panel
                      className={`max-h-[calc(100vh-1.5rem)] flex flex-col transform overflow-hidden sm:max-h-[calc(100vh-3rem)] ${
                        fullScreen
                          ? "h-full w-full rounded-none"
                          : `w-full ${className}`
                      } bg-white text-left align-middle shadow-xl transition-all dark:bg-slate-800`}
                    >
                      {title && (
                        <div
                          className={`relative shrink-0 flex justify-between overflow-hidden px-5 py-4 text-white ${themeClass}`}
                        >
                          <h2 className="text-base font-medium capitalize leading-6 tracking-wider text-white">
                            {title}
                          </h2>
                          {title && (
                            <button onClick={onClose} className="text-[22px]">
                              <Icon icon="heroicons-outline:x" />
                            </button>
                          )}
                        </div>
                      )}
                      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-5 sm:px-6 sm:py-8">
                        {children}
                      </div>
                      {footerContent && (
                        <div className="shrink-0 flex justify-end space-x-3 border-t border-slate-100 px-4 py-3 dark:border-slate-700">
                          {footerContent}
                        </div>
                      )}
                    </Dialog.Panel>
                  </Transition.Child>
                </div>
              </div>
            </Dialog>
          </Transition>
        </>
      )}
    </>
  );
};

export default Modal;
