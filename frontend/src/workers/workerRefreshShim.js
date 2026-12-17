// Must be the FIRST import of src/workers/pdfRender.worker.js:
//
//   import "./workerRefreshShim";
//   ...other imports...
//
// In `vite dev`, @vitejs/plugin-react adds React Fast Refresh calls
// ($RefreshReg$ / $RefreshSig$) to every .jsx component module. The browser
// page defines them in index.html, but a Web Worker has no refresh runtime, so
// loading a .jsx file (GenericSummaryPdf, PdfVerificationSeal, ...) inside the
// worker throws "$RefreshReg$ is not defined". No-op stubs make those calls harmless.
// Production builds do not contain these calls, so this changes nothing there.
if (typeof self !== "undefined") {
  self.$RefreshReg$ = self.$RefreshReg$ || (() => {});
  self.$RefreshSig$ = self.$RefreshSig$ || (() => (type) => type);
}
