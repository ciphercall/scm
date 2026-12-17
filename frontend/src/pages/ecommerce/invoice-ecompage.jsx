import React, { lazy, Suspense } from "react";
import Loading from "@/components/Loading";

const InvoicePreviewPage = lazy(() => import("@/pages/utility/invoice-preview"));

const InvoiceEPage = () => {
  return (
    <Suspense fallback={<Loading />}>
      <InvoicePreviewPage />
    </Suspense>
  );
};

export default InvoiceEPage;
