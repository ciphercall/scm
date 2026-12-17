import { Dialog, Transition } from '@headlessui/react';
import React, { Fragment, useState } from 'react';
import Icon from '@/components/ui/Icon';

import { useEffect } from 'react';
import Tooltip from '@/components/ui/Tooltip';

const EffectModal = ({
  onOpen,
  noFade,
  disableBackdrop,
  className = 'max-w-xl',
  children,
  footerContent,
  centered,
  scrollContent,
  themeClass = 'bg-success-600',
  title = 'Basic Modal',
  uncontrol,
  label = 'Basic Modal',
  labelClass,
  ref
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

  useEffect(() => {
    if (showModal) {
      onOpen();
    }
  }, [showModal]);

  return (
    <>
      {uncontrol ? (
        <>
          <button
            type='button'
            onClick={openModal}
            className={`btn ${labelClass}`}
          >
            {label}
          </button>
          <Transition appear show={showModal} as={Fragment}>
            <Dialog
              as='div'
              className='relative z-[99999]'
              onClose={!disableBackdrop ? closeModal : returnNull}
            >
              {!disableBackdrop && (
                <Transition.Child
                  as={Fragment}
                  enter={noFade ? '' : 'duration-300 ease-out'}
                  enterFrom={noFade ? '' : 'opacity-0'}
                  enterTo={noFade ? '' : 'opacity-100'}
                  leave={noFade ? '' : 'duration-200 ease-in'}
                  leaveFrom={noFade ? '' : 'opacity-100'}
                  leaveTo={noFade ? '' : 'opacity-0'}
                >
                  <div className='fixed inset-0 bg-slate-900/50 backdrop-filter backdrop-blur-sm' />
                </Transition.Child>
              )}

              <div className='fixed inset-0 overflow-y-auto'>
                <div
                  className={`flex min-h-full justify-center p-3 text-center sm:p-6 ${
                    centered ? 'items-center' : 'items-start '
                  }`}
                >
                  <Transition.Child
                    as={Fragment}
                    enter={noFade ? '' : 'duration-300  ease-out'}
                    enterFrom={noFade ? '' : 'opacity-0 scale-95'}
                    enterTo={noFade ? '' : 'opacity-100 scale-100'}
                    leave={noFade ? '' : 'duration-200 ease-in'}
                    leaveFrom={noFade ? '' : 'opacity-100 scale-100'}
                    leaveTo={noFade ? '' : 'opacity-0 scale-95'}
                  >
                    <Dialog.Panel
                      className={`w-full max-h-[calc(100vh-1.5rem)] flex flex-col transform overflow-hidden rounded-md bg-white text-left align-middle shadow-xl transition-alll dark:bg-slate-800 sm:max-h-[calc(100vh-3rem)] ${className}`}
                    >
                      <div
                        className={`relative shrink-0 overflow-hidden py-4 px-5 text-white flex justify-between  ${themeClass}`}
                      >
                        <h2 className='capitalize leading-6 tracking-wider font-medium text-base text-white'>
                          {title}
                        </h2>
                        <button onClick={closeModal} className='text-[22px]'>
                          <Icon icon='heroicons-outline:x' />
                        </button>
                      </div>
                      <div className='flex-1 min-h-0 overflow-y-auto px-4 py-5 sm:px-6 sm:py-8'>
                        {children}
                      </div>
                      {footerContent && (
                        <div className='shrink-0 px-4 py-3 flex justify-end space-x-3 border-t border-slate-100 dark:border-slate-700'>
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
          <Tooltip
            content='View'
            placement='top'
            arrow
            animation='shift-away'
            theme='success'
          >
            <button
              type='button'
              onClick={() => openModal()}
              className={`action-btn bg-success-600 ${labelClass}`}
            >
              <Icon icon='heroicons:eye' />
            </button>
          </Tooltip>
          <Transition appear show={showModal} as={Fragment}>
            <Dialog
              as='div'
              className='relative z-[99999]'
              onClose={closeModal}
            >
              <Transition.Child
                as={Fragment}
                enter={noFade ? '' : 'duration-300 ease-out'}
                enterFrom={noFade ? '' : 'opacity-0'}
                enterTo={noFade ? '' : 'opacity-100'}
                leave={noFade ? '' : 'duration-200 ease-in'}
                leaveFrom={noFade ? '' : 'opacity-100'}
                leaveTo={noFade ? '' : 'opacity-0'}
              >
                {!disableBackdrop && (
                  <div className='fixed inset-0 bg-slate-900/50 backdrop-filter backdrop-blur-sm' />
                )}
              </Transition.Child>

              <div className='fixed inset-0 overflow-y-auto'>
                <div
                  className={`flex min-h-full justify-center p-3 text-center sm:p-6 ${
                    centered ? 'items-center' : 'items-start '
                  }`}
                >
                  <Transition.Child
                    as={Fragment}
                    enter={noFade ? '' : 'duration-300  ease-out'}
                    enterFrom={noFade ? '' : 'opacity-0 scale-95'}
                    enterTo={noFade ? '' : 'opacity-100 scale-100'}
                    leave={noFade ? '' : 'duration-200 ease-in'}
                    leaveFrom={noFade ? '' : 'opacity-100 scale-100'}
                    leaveTo={noFade ? '' : 'opacity-0 scale-95'}
                  >
                    <Dialog.Panel
                      className={`w-full max-h-[calc(100vh-1.5rem)] flex flex-col transform overflow-hidden rounded-md bg-white text-left align-middle shadow-xl transition-alll dark:bg-slate-800 sm:max-h-[calc(100vh-3rem)] ${className}`}
                    >
                      <div
                        className={`relative shrink-0 overflow-hidden py-4 px-5 text-white flex justify-between  ${themeClass}`}
                      >
                        <h2 className='capitalize leading-6 tracking-wider font-medium text-base text-white'>
                          {title}
                        </h2>
                        <button onClick={closeModal} className='text-[22px]'>
                          <Icon icon='heroicons-outline:x' />
                        </button>
                      </div>
                      <div className='flex-1 min-h-0 overflow-y-auto px-4 py-5 sm:px-6 sm:py-8'>
                        {children}
                      </div>
                      {footerContent && (
                        <div className='shrink-0 px-4 py-3 flex justify-end space-x-3 border-t border-slate-100 dark:border-slate-700'>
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

export default EffectModal;
