export const RETURN_DESTINATION_SOURCE = "source_sector";
export const RETURN_DESTINATION_MAIN = "main_inventory";

export function buildStockReturnPayload({
  returnDestination = RETURN_DESTINATION_SOURCE,
  mainSectorId = null,
  items = [],
} = {}) {
  const payload = {
    returnDestination,
    mainSectorId: mainSectorId ? Number(mainSectorId) : null,
  };

  if (items.length) {
    payload.items = items.map((line) => ({
      id: Number(line.id),
      returnQty: line.returnQty != null ? Number(line.returnQty) : 0,
      remarks: line.remarks || null,
    }));
  }

  return payload;
}

export function normalizeReturnHistoryRows(rows = []) {
  return (rows || []).map((row) => ({
    id: row?.id,
    returnQty: Number(row?.returnQty || 0),

    returnDestination:
      row?.returnDestination || RETURN_DESTINATION_SOURCE,

    returnStoreId:
      row?.returnStoreId ||
      row?.returnStore?.id ||
      null,

    returnStoreName:
      row?.returnStore?.name ||
      row?.returnStoreName ||
      "-",

    stockCondition:
      row?.stockCondition || "good",

    returnedAt:
      row?.returnedAt ||
      row?.created_at ||
      null,

    returnedByName:
      row?.returnedByUser?.name ||
      row?.returnedByUser?.username ||
      row?.returnedByName ||
      "-",

    productName:
      row?.quarantineItem?.product?.productName ||
      row?.repairOrderItem?.product?.productName ||
      row?.warrantyClaimItem?.product?.productName ||
      row?.productName ||
      "-",

    remarks: row?.remarks || "",
  }));
}