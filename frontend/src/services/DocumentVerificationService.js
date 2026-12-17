import ServiceBase from "./ServiceBase";
import { normalizePrintRecord } from "./DocumentPrintService";

class DocumentVerificationService extends ServiceBase {
  normalizePrintRecord(record = {}) {
    return normalizePrintRecord(record);
  }

  async verifyCode(code) {
    const normalizedCode = String(code || "").trim();

    if (!normalizedCode) {
      return {
        verified: false,
        message: "Enter a verification code to continue.",
        requestedCode: "",
        record: null,
      };
    }

    const response = await this.axios.get(
      `${this.baseURL}/api/v2/document-verification${this.buildQuery({ code: normalizedCode })}`
    );
    const payload = response?.data || {};

    return {
      verified: Boolean(payload?.verified),
      message:
        payload?.message ||
        (payload?.verified ? "The document is verified" : "Document is fake"),
      requestedCode: payload?.requestedCode || normalizedCode.toUpperCase(),
      record: payload?.data ? this.normalizePrintRecord(payload.data) : null,
    };
  }
}

export default DocumentVerificationService;