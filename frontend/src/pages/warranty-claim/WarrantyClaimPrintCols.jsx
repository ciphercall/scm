export const WarrantyClaimPrintCols = [
  // Identity
  { key: "code", label: "Claim Code", default: true },
  { key: "claimDate", label: "Claimed On", default: true },

  // Product & Vendor
  { key: "productName", label: "Product", default: true },
  { key: "vendorName", label: "Vendor", default: true },
  
  // Incident Details
  { key: "issueOccurredDate", label: "Issue Date", default: true },
  { key: "issueTitle", label: "Issue Summary", default: true },
  { key: "claimType", label: "Claim Type", default: false },

  // Financials
  { key: "claimAmount", label: "Claim Val (৳)", default: true },

  // Workflow
  { key: "status", label: "Status", default: true },
  { key: "resolutionDate", label: "Resolved On", default: false },
];