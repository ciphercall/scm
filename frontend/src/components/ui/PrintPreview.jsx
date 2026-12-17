import { Document, Page, pdfjs } from "react-pdf";
import { useState } from "react";
import "react-pdf/dist/Page/AnnotationLayer.css"; 
import "react-pdf/dist/Page/TextLayer.css";

// Use a CDN worker that serves the correct JavaScript MIME type.
pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

export default function PrintPreview({ file }) {
  const [numPages, setNumPages] = useState(null);
  const [pageNumber, setPageNumber] = useState(1);

  function onDocumentLoadSuccess({ numPages }) {
    setNumPages(numPages);
  }
return (
  <div className="flex flex-col items-center w-full">
    <div className="flex gap-4 mb-4 sticky top-0 bg-white dark:bg-slate-800 p-2 z-10 rounded-lg shadow-sm border border-slate-200 dark:border-slate-700">
      <button 
        className="px-3 py-1 bg-slate-200 dark:bg-slate-700 rounded disabled:opacity-50"
        onClick={() => setPageNumber(p => Math.max(p - 1, 1))}
        disabled={pageNumber <= 1}
      >
        Prev
      </button>
      <span className="flex items-center text-sm font-medium">
        Page {pageNumber} of {numPages}
      </span>
      <button 
        className="px-3 py-1 bg-slate-200 dark:bg-slate-700 rounded disabled:opacity-50"
        onClick={() => setPageNumber(p => Math.min(p + 1, numPages))}
        disabled={pageNumber >= numPages}
      >
        Next
      </button>
    </div>

    <div className="border shadow-inner bg-white overflow-hidden">
      <Document file={file} onLoadSuccess={onDocumentLoadSuccess}>
        <Page pageNumber={pageNumber} scale={1.0} renderAnnotationLayer={false} renderTextLayer={false} />
      </Document>
    </div>
  </div>
);
}