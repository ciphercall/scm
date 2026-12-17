import { Dialog, Transition } from "@headlessui/react";
import { Fragment, useRef } from "react";
import { useReactToPrint } from "react-to-print";
import Barcode from "react-barcode";
import Icon from "@/components/ui/Icon";

const BARCODE_COPIES = 10;

function BarcodeStickerGrid({ value, label }) {
  const copies = Array.from({ length: BARCODE_COPIES }, (_, i) => i);

  return (
    <div className="barcode-sticker-sheet mx-auto max-w-[210mm] bg-white p-4">
      {/* Header row for printing context */}
      <div className="mb-4 border-b border-dashed border-slate-300 pb-2 text-center print-only-header">
        <h2 className="text-base font-bold text-slate-800">{label}</h2>
        <p className="text-xs text-slate-500">
          {BARCODE_COPIES} sticker copies &bull; {value}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5">
        {copies.map((index) => (
          <div
            key={index}
            className="barcode-sticker flex flex-col items-center rounded-lg border border-dashed border-slate-300 bg-white p-3"
          >
            <Barcode
              value={value}
              width={1.5}
              height={40}
              fontSize={10}
              margin={2}
              displayValue={false}
            />
            <span className="mt-1 text-center text-[11px] font-medium leading-tight text-slate-700 break-all">
              {value}
            </span>
          </div>
        ))}
      </div>

      <style>{`
        @media print {
          .print-only-header {
            display: block !important;
          }
          .barcode-sticker-sheet {
            margin: 0;
            padding: 5mm;
            max-width: 100%;
          }
          .barcode-sticker {
            border-style: solid !important;
            border-color: #cbd5e1 !important;
            page-break-inside: avoid;
          }
        }
      `}</style>
    </div>
  );
}

export default function BarcodeStickerModalInner({
  open,
  onClose,
  barcodeValue,
  barcodeLabel,
  title,
}) {
  const printContentRef = useRef(null);

  const handlePrint = useReactToPrint({
    contentRef: printContentRef,
    documentTitle: title
      ? `${title.replace(/\s+/g, "-")}-${barcodeValue}`
      : `barcode-${barcodeValue}`,
    onAfterPrint: () => {
      // Keep modal open after printing so user can reprint if needed
    },
  });

  return (
    <Transition show={open} as={Fragment}>
      <Dialog as="div" className="relative z-[99999]" onClose={onClose}>
        <Transition.Child
          as={Fragment}
          enter="ease-out duration-300"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="ease-in duration-200"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm" />
        </Transition.Child>

        <div className="fixed inset-0 overflow-y-auto p-4 sm:p-6">
          <div className="flex min-h-full items-center justify-center">
            <Transition.Child
              as={Fragment}
              enter="ease-out duration-300"
              enterFrom="opacity-0 scale-95"
              enterTo="opacity-100 scale-100"
              leave="ease-in duration-200"
              leaveFrom="opacity-100 scale-100"
              leaveTo="opacity-0 scale-95"
            >
              <Dialog.Panel className="w-full max-w-6xl overflow-hidden rounded-[28px] bg-white shadow-2xl ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700">
                {/* Header */}
                <div className="flex items-start justify-between border-b border-slate-200 px-6 py-5 dark:border-slate-700">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-violet-600 dark:text-violet-400">
                      Barcode Sticker Generator
                    </p>
                    <Dialog.Title className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
                      {title || "Barcode Stickers"}
                    </Dialog.Title>
                    <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                      {barcodeLabel}
                    </p>
                    <p className="mt-1 font-mono text-sm tracking-[0.15em] text-slate-700 dark:text-slate-300">
                      {barcodeValue}
                    </p>
                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-500">
                      {BARCODE_COPIES} sticker copies ready for printing &bull; Use for stickering purposes
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={onClose}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-slate-200 text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                  >
                    <Icon icon="heroicons-outline:x" className="text-lg" />
                  </button>
                </div>

                {/* Barcode Grid Preview */}
                <div className="px-6 py-4">
                  <div className="mb-4 flex items-center justify-end gap-3">
                    <button
                      type="button"
                      onClick={handlePrint}
                      className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-700 active:bg-violet-800"
                    >
                      <Icon icon="heroicons:printer" className="text-base" />
                      Print {BARCODE_COPIES} Stickers
                    </button>
                  </div>

                  <div className="overflow-auto rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-950">
                    <div ref={printContentRef}>
                      <BarcodeStickerGrid
                        value={barcodeValue}
                        label={barcodeLabel || barcodeValue}
                      />
                    </div>
                  </div>
                </div>
              </Dialog.Panel>
            </Transition.Child>
          </div>
        </div>
      </Dialog>
    </Transition>
  );
}