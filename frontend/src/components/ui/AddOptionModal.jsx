import { Dialog, Transition } from '@headlessui/react';
import React, { Fragment, useState } from 'react';
import Icon from '@/components/ui/Icon';

import { useEffect } from 'react';
import Button from './Button';
import Tooltip from './Tooltip';

const AddOptionModal = ({
  open,
  setOpen,
  loading,
  onConfirm,
  noFade,
  disableBackdrop,
  className = 'max-w-5xl',
  children,
  footerContent,
  centered,
  scrollContent,
  themeClass = 'bg-primary-600',
  title = 'Basic Modal',
  uncontrol,
  label = 'Basic Modal',
  labelClass = 'btn-primary',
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

  const handleSubmit = async () => {
    try {
      await onConfirm();
    } catch (err) {
      console.log(err);
    }
  };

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
                  className={`flex min-h-full justify-center text-center p-6 ${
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
                      className={`w-full transform overflow-hidden rounded-md
                 bg-white dark:bg-slate-800 text-left align-middle shadow-xl transition-alll ${className}`}
                    >
                      <div
                        className={`relative overflow-hidden py-4 px-5 text-white flex justify-between  ${themeClass}`}
                      >
                        <h2 className='capitalize leading-6 tracking-wider font-medium text-base text-white'>
                          {title}
                        </h2>
                        <button onClick={closeModal} className='text-[22px]'>
                          <Icon icon='heroicons-outline:x' />
                        </button>
                      </div>
                      <div
                        className={`px-6 py-8 ${
                          scrollContent ? 'overflow-y-auto max-h-[400px]' : ''
                        }`}
                      >
                        {children}
                      </div>
                      {footerContent && (
                        <div className='px-4 py-3 flex justify-end space-x-3 border-t border-slate-100 dark:border-slate-700'>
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
            content='Add New'
            placement='top'
            arrow
            animation='shift-away'
            theme='primary'
          >
            <button
              type='button'
              onClick={() => setOpen(true)}
              className={`action-btn bg-primary-600 ${labelClass}`}
            >
              <Icon icon='heroicons:plus-circle' />
            </button>
          </Tooltip>
          <Transition appear show={open} as={Fragment}>
            <Dialog
              as='div'
              className='relative z-[99999]'
              onClose={() => setOpen(false)}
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
                  className={`flex min-h-full justify-center text-center p-6 ${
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
                      className={`w-full transform overflow-hidden rounded-md
                 bg-white dark:bg-slate-800 text-left align-middle shadow-xl transition-alll ${className}`}
                    >
                      <div
                        className={`relative overflow-hidden py-4 px-5 text-white flex justify-between  ${themeClass}`}
                      >
                        <h2 className='capitalize leading-6 tracking-wider font-medium text-base text-white'>
                          {title}
                        </h2>
                        <button
                          onClick={() => setOpen(false)}
                          className='text-[22px]'
                        >
                          <Icon icon='heroicons-outline:x' />
                        </button>
                      </div>
                      <div
                        className={`px-6 py-8 ${
                          scrollContent ? 'overflow-y-auto max-h-[400px]' : ''
                        }`}
                      >
                        {children}

                        <div className='grid grid-cols-2 gap-4 my-2'>
                          <Button
                            type='button'
                            text='Add'
                            className='btn-primary btn-sm'
                            onClick={() => handleSubmit()}
                            isLoading={loading}
                            disabled={loading}
                          />
                          <Button
                            type='button'
                            text='Cancel'
                            className='btn-danger btn-sm'
                            onClick={() => setOpen(false)}
                          />
                        </div>
                      </div>
                      {footerContent && (
                        <div className='px-4 py-3 flex justify-end space-x-3 border-t border-slate-100 dark:border-slate-700'>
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

export default AddOptionModal;
