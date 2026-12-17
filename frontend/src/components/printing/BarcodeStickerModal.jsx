import React, { lazy, Suspense } from "react";

const BarcodeStickerModalInner = lazy(() => import("./BarcodeStickerModalInner"));

export default function BarcodeStickerModal(props) {
  if (!props?.open) {
    return null;
  }
  return (
    <Suspense fallback={null}>
      <BarcodeStickerModalInner {...props} />
    </Suspense>
  );
}