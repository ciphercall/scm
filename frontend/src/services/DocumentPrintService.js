import ServiceBase from "./ServiceBase";

export function normalizePrintRecord(record = {}) {
  return {
    ...record,
    id: record?.id || null,
    documentType: record?.documentType || "",
    documentLabel: record?.documentLabel || "",
    documentId: record?.documentId || null,
    documentNumber: record?.documentNumber || "",
    companyId: record?.companyId || null,
    verificationCode: record?.verificationCode || "",
    barcodeValue: record?.barcodeValue || record?.verificationCode || "",
    barcodeFormat: record?.barcodeFormat || "code128",
    printedAt: record?.printedAt || "",
    printedById: record?.printedById || null,
    printedByName: record?.printedByName || record?.printedBy?.name || "",
    snapshot: record?.snapshot || {},
    meta: record?.meta || {},
  };
}

class DocumentPrintService extends ServiceBase {
  async createPrintRecord(payload = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/document-print-records`, payload);
    return normalizePrintRecord(this.unwrapData(response));
  }

  async createTransientPreview(payload = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/document-print-previews`, payload);
    return normalizePrintRecord(this.unwrapData(response));
  }
}

export default DocumentPrintService;