export const InventoryPrintCols = [
  { key: "id", label: "ID", default: true },
  
  // Relationships 
  { key: "product.nameEn", label: "Product Name", default: true },
  { key: "unit.nameEn", label: "Unit", default: true },
  { key: "company.nameEn", label: "Company", default: true },
  { key: "salesEndpoint.name", label: "Sales Endpoint", default: true },

  // Data Fields
  { key: "quantity", label: "Total Quantity", default: true },
  { key: "available_quantity", label: "Available Qty", default: false }, 
  { key: "date", label: "Date", default: true },

  // Audit Fields 
  { key: "createdBy.name", label: "Created By", default: true },
  { key: "approvedBy.name", label: "Approved By", default: false },
  { key: "created_at", label: "System Date", default: false },
];