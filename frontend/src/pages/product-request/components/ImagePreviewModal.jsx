import React, { useRef } from "react";
import Modal from "@/components/ui/Modal";
import Icon from "@/components/ui/Icon";
import {
  PRODUCT_REQUEST_IMAGE_ACCEPT,
  PRODUCT_REQUEST_MAX_IMAGES,
} from "@/utils/prepareProductRequestImage";

export default function ImagePreviewModal({
  imageUrls = [],
  onClose,
  onImageChange, // Triggered when a new image is appended
  onImageRemove, // Triggered when an image is deleted
  disabled = false,
  maxImages = PRODUCT_REQUEST_MAX_IMAGES,
}) {
  const fileInputRef = useRef(null);

  const handleInputChange = (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = ""; // clear file path

    if (files.length === 0 || !onImageChange) {
      return;
    }

    const remaining = Math.max(0, maxImages - (imageUrls?.length || 0));
    files.slice(0, remaining).forEach((file) => {
      onImageChange({
        imageFile: file,
        imagePreviewUrl: URL.createObjectURL(file),
      });
    });
  };

  const hasImages = imageUrls && imageUrls.length > 0;

  return (
    <Modal
      activeModal={hasImages}
      onClose={onClose}
      title="Product Images"
      centered
      className="max-w-3xl"
      labelClass="hidden"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept={PRODUCT_REQUEST_IMAGE_ACCEPT}
        multiple
        className="hidden"
        onChange={handleInputChange}
        disabled={disabled || imageUrls.length >= maxImages}
      />

      {hasImages ? (
        <div className="flex flex-col gap-6">
          {/* Grid Layout for Multiple Images */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-h-[60vh] overflow-y-auto p-1">
            {imageUrls.map((url, index) => (
              <div 
                key={url + index} 
                className="group relative overflow-hidden rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center aspect-square"
              >
                <img
                  src={url}
                  alt={`Product ${index + 1}`}
                  className="h-full w-full object-contain p-2"
                />
                
                {/* Remove Image Overlay Button */}
                {!disabled && onImageRemove && (
                  <button
                    type="button"
                    onClick={() => onImageRemove(index)}
                    className="absolute top-2 right-2 p-1.5 bg-red-600 hover:bg-red-700 text-white rounded-full shadow transition-transform transform scale-0 group-hover:scale-100 focus:scale-100"
                    title="Remove image"
                  >
                    <Icon icon="heroicons:trash" className="text-sm" />
                  </button>
                )}
              </div>
            ))}
          </div>

          {/* Actions Bar inside Modal */}
          <div className="flex justify-between items-center border-t border-slate-100 dark:border-slate-800 pt-4">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {imageUrls.length} / {maxImages} images uploaded
            </span>
            <div className="flex gap-3">
              {imageUrls.length < maxImages && (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Icon icon="heroicons:plus" className="text-base" />
                  Add Image
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}