import React, { useEffect, useRef, useState } from "react";
import Icon from "@/components/ui/Icon";
import {
  PRODUCT_REQUEST_IMAGE_ACCEPT,
  PRODUCT_REQUEST_MAX_IMAGES,
} from "@/utils/prepareProductRequestImage";

function isMobileImagePicker() {
  if (typeof window === "undefined") {
    return false;
  }
  return (
    "ontouchstart" in window && window.matchMedia("(max-width: 1024px)").matches
  );
}

export default function ProductRequestItemImageCell({
  previewUrls = [], // Array of image previews now
  onImageChange,
  onPreview,
  disabled = false,
  disabledTitle = "Select a product first",
  maxImages = PRODUCT_REQUEST_MAX_IMAGES,
}) {
  const uploadInputRef = useRef(null);
  const captureInputRef = useRef(null);
  const menuRef = useRef(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(isMobileImagePicker);

  useEffect(() => {
    const updateMobile = () => setIsMobile(isMobileImagePicker());
    window.addEventListener("resize", updateMobile);
    return () => window.removeEventListener("resize", updateMobile);
  }, []);

  useEffect(() => {
    if (!menuOpen) {
      return undefined;
    }

    const handleOutsideClick = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("touchstart", handleOutsideClick);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("touchstart", handleOutsideClick);
    };
  }, [menuOpen]);

  const handleFiles = (files) => {
    if (!files || files.length === 0 || disabled) {
      return;
    }

    setMenuOpen(false);

    if (!onImageChange) {
      return;
    }

    const currentCount = previewUrls?.length || 0;
    const remaining = Math.max(0, maxImages - currentCount);
    if (remaining <= 0) {
      return;
    }

    files.slice(0, remaining).forEach((file) => {
      onImageChange({
        imageFile: file,
        imagePreviewUrl: URL.createObjectURL(file),
      });
    });
  };

  const handleInputChange = (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    handleFiles(files);
  };

  const handleTriggerClick = () => {
    if (disabled) {
      return;
    }

    // If there are already any images uploaded, click to view/manage them all via the modal
    if (previewUrls && previewUrls.length > 0) {
      if (onPreview) {
        onPreview(previewUrls);
      }
      return;
    }

    if (isMobile) {
      setMenuOpen((open) => !open);
      return;
    }

    uploadInputRef.current?.click();
  };

  const cellClassName =
    "relative flex h-[38px] w-[54px] shrink-0 items-center justify-center overflow-hidden rounded-md border border-slate-300 bg-slate-50 dark:border-slate-600 dark:bg-slate-800";

  const hasImages = previewUrls && previewUrls.length > 0;
  const primaryPreview = hasImages ? previewUrls[0] : null;
  const extraCount = hasImages ? previewUrls.length - 1 : 0;

  return (
    <div
      className="relative"
      ref={menuRef}
      title={disabled ? disabledTitle : "Product images"}
    >
      <input
        ref={uploadInputRef}
        type="file"
        accept={PRODUCT_REQUEST_IMAGE_ACCEPT}
        multiple
        className="hidden"
        onChange={handleInputChange}
        disabled={disabled}
      />
      <input
        ref={captureInputRef}
        type="file"
        accept={PRODUCT_REQUEST_IMAGE_ACCEPT}
        capture="environment"
        className="hidden"
        onChange={handleInputChange}
        disabled={disabled}
      />

      <button
        type="button"
        onClick={handleTriggerClick}
        disabled={disabled}
        className={`${cellClassName} transition-colors hover:border-green-500 disabled:cursor-not-allowed disabled:opacity-60`}
        aria-label={hasImages ? "View product images" : "Add product images"}
      >
        {primaryPreview ? (
          <div className="relative h-full w-full">
            <img
              src={primaryPreview}
              alt="Product preview"
              className="h-full w-full object-cover"
            />
            {extraCount > 0 && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/50 text-[10px] font-bold text-white">
                +{extraCount}
              </div>
            )}
          </div>
        ) : (
          <Icon
            icon="heroicons:camera"
            className="text-sm text-slate-500 dark:text-slate-400"
          />
        )}
      </button>

      {menuOpen && isMobile && !hasImages ? (
        <div className="absolute left-0 top-[calc(100%+4px)] z-20 min-w-[120px] overflow-hidden rounded-md border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-800">
          <button
            type="button"
            className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700"
            onClick={() => captureInputRef.current?.click()}
          >
            <Icon icon="heroicons:camera" className="text-sm" />
            Capture
          </button>
          <button
            type="button"
            className="flex w-full items-center gap-2 border-t border-slate-100 px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-700"
            onClick={() => uploadInputRef.current?.click()}
          >
            <Icon icon="heroicons:arrow-up-tray" className="text-sm" />
            Upload
          </button>
        </div>
      ) : null}
    </div>
  );
}