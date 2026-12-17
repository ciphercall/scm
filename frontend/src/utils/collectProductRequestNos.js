/**
 * Deduped product request numbers from a purchase requisition API payload.
 */
export function collectProductRequestNos(purchaseRequisition) {
  const seen = new Set();
  const requestNos = [];

  const pushRequestNo = (requestNo) => {
    const normalized = String(requestNo || "").trim();
    if (!normalized || seen.has(normalized)) return;
    seen.add(normalized);
    requestNos.push(normalized);
  };

  const refs = Array.isArray(purchaseRequisition?.productRequestReferences)
    ? purchaseRequisition.productRequestReferences
    : [];
  for (const ref of refs) {
    pushRequestNo(
      ref?.requestNo ||
        (ref?.requestId != null && ref?.requestId !== ""
          ? `Request #${ref.requestId}`
          : ""),
    );
  }

  const linked = Array.isArray(purchaseRequisition?.productRequests)
    ? purchaseRequisition.productRequests
    : [];
  for (const req of linked) {
    pushRequestNo(req?.requestNo);
  }

  return requestNos;
}
