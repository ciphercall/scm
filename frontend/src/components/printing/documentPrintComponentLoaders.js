import { getDocumentPrintConfig } from "@/components/printing/documentPrintPayloads";

const PRINT_COMPONENT_LOADERS = {
  genericSummaryPdf: () =>
    import("@/components/printing/GenericSummaryPdf").then((module) => module.default),
  productRequestPrint: () =>
    import("@/pages/product-request/ProductRequestPrint").then((module) => module.default),
  productRequestSinglePrint: () =>
    import("@/pages/product-request/ProductRequestSinglePrint").then((module) => module.default),
  purchaseRequisitionPrint: () =>
    import("@/pages/purchase-requisition/PurchaseRequisitionPrint").then((module) => module.default),
  purchaseRequisitionSinglePrint: () =>
    import("@/pages/purchase-requisition/PurchaseRequisitionSinglePrint").then((module) => module.default),

  purchaseOrderPrint: () =>
    import("@/pages/purchase-order/PurchaseOrderPrint").then((module) => module.default),
  purchaseOrderSinglePrint: () =>
    import("@/pages/purchase-order/PurchaseOrderSinglePrint").then((module) => module.default),

  qcInspectionPrint: () =>
    import("@/pages/qc-inspection/QcInspectionPrint").then((module) => module.default),
  qcInspectionSinglePrint: () =>
    import("@/pages/qc-inspection/QcInspectionSinglePrint").then((module) => module.default),

  grnPrint: () =>
    import("@/pages/grn/GrnPrint").then((module) => module.default),
  grnSinglePrint: () =>
    import("@/pages/grn/GrnSinglePrint").then((module) => module.default),

  supplierInvoicePrint: () =>
    import("@/pages/supplier-invoice/SupplierInvoicePrint").then((module) => module.default),
  supplierInvoiceSinglePrint: () =>
    import("@/pages/supplier-invoice/SupplierInvoiceSinglePrint").then((module) => module.default),

  vendorPrint: () =>
    import("@/pages/vendors/VendorPrint").then((module) => module.default),
  vendorSinglePrint: () =>
    import("@/pages/vendors/VendorSinglePrint").then((module) => module.default),

  currentStockPrint: () =>
    import("@/pages/stock/CurrentStockPrint").then((module) => module.default),
  currentStockSinglePrint: () =>
    import("@/pages/stock/CurrentStockSinglePrint").then((module) => module.default),

  disposalPrint: () =>
    import("@/pages/disposal/DisposalPrint").then((module) => module.default),
  disposalSinglePrint: () =>
    import("@/pages/disposal/DisposalSinglePrint").then((module) => module.default),

  stockTransferPrint: () =>
    import("@/pages/stock-transfer/StockTransferPrint").then((module) => module.default),
  stockTransferSinglePrint: () =>
    import("@/pages/stock-transfer/StockTransferSinglePrint").then((module) => module.default),

  stockIssuePrint: () =>
    import("@/pages/stock-issue/StockIssuePrint").then((module) => module.default),
  stockIssueSinglePrint: () =>
    import("@/pages/stock-issue/StockIssueSinglePrint").then((module) => module.default),

  repairOrderPrint: () =>
    import("@/pages/repair-order/RepairOrderPrint").then((module) => module.default),
  repairOrderSinglePrint: () =>
    import("@/pages/repair-order/RepairOrderSinglePrint").then((module) => module.default),

  scrapSalePrint: () =>
    import("@/pages/scrap-sale/ScrapSalePrint").then((module) => module.default),
  scrapSaleSinglePrint: () =>
    import("@/pages/scrap-sale/ScrapSaleSinglePrint").then((module) => module.default),

  wastagePrint: () =>
    import("@/pages/wastage/WastagePrint").then((module) => module.default),
  wastageSinglePrint: () =>
    import("@/pages/wastage/WastageSinglePrint").then((module) => module.default),

  vendorReturnPrint: () =>
    import("@/pages/vendor-return/VendorReturnPrint").then((module) => module.default),
  vendorReturnSinglePrint: () =>
    import("@/pages/vendor-return/VendorReturnSinglePrint").then((module) => module.default),

  quarantinePrint: () =>
    import("@/pages/quarantine/QuarantinePrint").then((module) => module.default),
  quarantineSinglePrint: () =>
    import("@/pages/quarantine/QuarantineSinglePrint").then((module) => module.default),
  quotationPrint: () =>
    import("@/pages/quotation/QuotationPrint").then((module) => module.default),

  quotationSinglePrint: () =>
    import("@/pages/quotation/QuotationSinglePrint").then((module) => module.default),

manualQuotationPrint: () =>
    import("@/pages/quotation/ManualQuotationPrint").then((module) => module.default),

  manualQuotationSinglePrint: () =>
    import("@/pages/quotation/ManualQuotationSinglePrint").then((module) => module.default),


materialReturnPrint: () =>
    import("@/pages/material-return/MaterialReturnPrint").then((module) => module.default),

  materialReturnSinglePrint: () =>
    import("@/pages/material-return/MaterialReturnSinglePrint").then((module) => module.default),

stockReceivePrint: () =>
    import("@/pages/stock-receive/StockReceivePrint").then((module) => module.default),

  stockReceiveSinglePrint: () =>
    import("@/pages/stock-receive/StockReceiveSinglePrint").then((module) => module.default),

  workOrderPrint: () =>
    import("@/pages/work-order/WorkOrderPrint").then((module) => module.default),

  workOrderSinglePrint: () =>
    import("@/pages/work-order/WorkOrderSinglePrint").then((module) => module.default),

   bomPrint: () =>
    import("@/pages/bom/BomPrint").then((module) => module.default),

  bomSinglePrint: () =>
    import("@/pages/bom/BomSinglePrint").then((module) => module.default),

   productionOutputPrint: () =>
    import("@/pages/production-output/ProductionOutputPrint").then((module) => module.default),

  productionOutputSinglePrint: () =>
    import("@/pages/production-output/ProductionOutputSinglePrint").then((module) => module.default),


};

const resolvedPrintComponents = new Map();

export function getPrintComponentLoader(key = "") {
  return PRINT_COMPONENT_LOADERS[String(key || "").trim()] || null;
}

export async function loadPrintComponentByKey(key = "") {
  const normalizedKey = String(key || "").trim();

  if (!normalizedKey) {
    return null;
  }

  if (resolvedPrintComponents.has(normalizedKey)) {
    return resolvedPrintComponents.get(normalizedKey);
  }

  const loader = getPrintComponentLoader(normalizedKey);

  if (!loader) {
    return null;
  }

  const component = await loader();
  resolvedPrintComponents.set(normalizedKey, component);
  return component;
}

export async function loadDocumentPrintComponent(documentType = "", { single = false } = {}) {
  const config = getDocumentPrintConfig(documentType);

  if (!config) {
    return null;
  }

  const key = single
    ? config.singlePrintComponentKey || config.printComponentKey
    : config.printComponentKey;

  return loadPrintComponentByKey(key);
}

export async function loadPdfViewer() {
  const { PDFViewer } = await import("@react-pdf/renderer");
  return PDFViewer;
}

export async function loadGrnPrintableDocument() {
  const module = await import("@/pages/grn/GrnPrintableDocument");
  return module.default;
}
