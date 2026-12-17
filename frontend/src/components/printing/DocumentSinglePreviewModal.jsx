import React, { lazy, Suspense } from "react";

const DocumentSinglePreviewModalInner = lazy(() => import("./DocumentSinglePreviewModalInner"));

export default function DocumentSinglePreviewModal(props) {
  if (!props?.open) {
    return null;
  }
  return (
    <Suspense fallback={null}>
      <DocumentSinglePreviewModalInner {...props} />
    </Suspense>
  );
}