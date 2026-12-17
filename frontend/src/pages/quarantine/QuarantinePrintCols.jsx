export const QuarantinePrintCols = [
  { key: "code", label: "Entry No", default: true },
  { key: "entryDate", label: "Date", default: true },
  { key: "sectorName", label: "Origin sector", default: true },
  { key: "sectorCode", label: "Sector Code", default: false },
  { key: "quarantineSectorName", label: "Recheck sector", default: true },
  { key: "source", label: "Source", default: true }, // GRN, Stock, Return, etc.
  { key: "totalItems", label: "SKUs", default: true },
  { key: "totalQty", label: "Total Qty", default: true },
  { key: "totalValue", label: "Estimated Value", default: true },
  { key: "status", label: "Status", default: true },
  { key: "disposition", label: "Final Decision", default: false }, // Scrapped, Returned, Restored
  { key: "remarks", label: "Inspector Remarks", default: false },
];