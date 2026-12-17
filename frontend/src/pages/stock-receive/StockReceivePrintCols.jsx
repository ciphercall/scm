export const StockTransferPrintCols = [
  // Identity
  { key: "id", label: "ID", default: false },
  { key: "code", label: "Transfer Code", default: true },
  { key: "transferDate", label: "Date", default: true },

  // Logistics Path (From -> To)
  { key: "from_sector", label: "Source Sector", default: true },
  { key: "to_sector", label: "Destination Sector", default: true },
  { key: "fromSectorCode", label: "Source Sector Code", default: false },
  { key: "toSectorCode", label: "Destination Sector Code", default: false },
  { key: "fromSectorId", label: "Source ID", default: false },
  { key: "toSectorId", label: "Dest ID", default: false },

  // Content Metrics
  { key: "totalItems", label: "Item Count", default: true },
  { key: "totalQty", label: "Total Quantity", default: false },
  { key: "items", label: "Item Details", default: false }, // Usually for nested list view

  // Status & Workflow
  { key: "status", label: "Status", default: true },
  { key: "requestedByName", label: "Requested By", default: true },
  { key: "approvedBy", label: "Approved By", default: false },
  { key: "receivedBy", label: "Received By", default: false },

  // Transit & Tracking
  { key: "driverName", label: "Driver", default: false },
  { key: "vehicleNo", label: "Vehicle No", default: false },
  { key: "remarks", label: "Remarks", default: false },

  // Audit / Timestamps
  { key: "createdBy", label: "Created By", default: true },
  { key: "updatedBy", label: "Updated By", default: false },
  { key: "created_at", label: "Created At", default: false },
  { key: "updated_at", label: "Updated At", default: false },
];