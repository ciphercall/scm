import React from "react";
import ViewPrint from "@/components/printing/ViewPrint.jsx";

export default function ReportCard({ children, title, data, activeTab }) {
  const documentTitle = activeTab || title || "Report";

  return (
    <div>
      <h4>{title}</h4>
      <div className="py-5">{children}</div>

      <ViewPrint documentTitle={documentTitle} view={null}>
        <div className="space-y-4">
          <h2 className="text-lg font-semibold">{documentTitle}</h2>
          {data ? (
            <pre className="whitespace-pre-wrap text-xs">
              {JSON.stringify(data, null, 2)}
            </pre>
          ) : (
            <div className="text-sm text-slate-500">
              No print data prepared yet.
            </div>
          )}
        </div>
      </ViewPrint>
    </div>
  );
}
