export const VendorPrintCols = [
  // Identity
  { key: "id", label: "ID", default: true },
  { key: "vendor_code", label: "Vendor Code", default: true },
  { key: "legal_name", label: "Legal Name", default: true },
  { key: "display_name", label: "Display Name", default: true },

  // Categorization
  { key: "vendor_category", label: "Onboarding Category", default: true }, // Local, Fixed
  { key: "vendor_type", label: "Business Type", default: false }, // manufacturer, reseller

  // Contact Info / Bank (from vendor_info)
  { key: "phone", label: "Phone", default: true },
  { key: "email", label: "Email", default: true },
  { key: "contact_name", label: "Contact Name", default: false },
  { key: "role", label: "Role", default: false },
  { key: "is_default", label: "Default Contact", default: false },
  { key: "bank_name", label: "Bank Name", default: false },
  { key: "branch_name", label: "Branch Name", default: false },
  { key: "account_name", label: "Account Name", default: false },
  { key: "account_no", label: "Account Number", default: false },
  { key: "routing_no", label: "Routing No", default: false },
  { key: "swift_code", label: "SWIFT Code", default: false },
  { key: "address_line1", label: "Address Line 1", default: false },
  { key: "address_line2", label: "Address Line 2", default: false },
  { key: "city", label: "City", default: false },
  { key: "district", label: "District", default: false },
  { key: "postal_code", label: "Postal Code", default: false },
  { key: "country_code", label: "Country", default: false },
  { key: "zone", label: "Zone", default: false },
  { key: "alt_phone", label: "Alt Phone", default: false },

  // Compliance IDs
  { key: "tin_no", label: "TIN No", default: false },
  { key: "vat_no", label: "VAT No", default: false },
  { key: "bin_no", label: "BIN No", default: false },
  { key: "trade_license_no", label: "Trade License", default: false },

  // Commercial / Terms
  { key: "credit_limit", label: "Credit Limit", default: false },
  { key: "payment_term_days", label: "Payment Terms (Days)", default: false },
  { key: "default_currency", label: "Currency", default: false },

  // Capabilities (from vendor_category_capabilities)
  { key: "category_id", label: "Category ID", default: false },
  { key: "product_id", label: "Product ID", default: false },
  { key: "vendor_group", label: "Vendor Group", default: false },
  { key: "capability_level", label: "Capability Level", default: false },
  { key: "default_lead_days", label: "Default Lead Days", default: false },
  { key: "moq", label: "MOQ", default: false },

  // Contracts (from vendor_contracts)
  { key: "contract_no", label: "Contract No", default: false },
  { key: "start_date", label: "Start Date", default: false },
  { key: "end_date", label: "End Date", default: false },
  { key: "contract_status", label: "Contract Status", default: false },
  { key: "terms", label: "Contract Terms", default: false },
  { key: "sla", label: "SLA", default: false },

  // Contract Items (from vendor_contract_items)
  { key: "product_contract_id", label: "Contract Item ID", default: false },
  { key: "product_contract_product_id", label: "Contract Product ID", default: false },
  { key: "contract_price", label: "Contract Price", default: false },
  { key: "rebate", label: "Rebate", default: false },

  // KPI Monthly (from vendor_kpi_monthly)
  { key: "kpi_year", label: "KPI Year", default: false },
  { key: "kpi_month", label: "KPI Month", default: false },
  { key: "po_count", label: "PO Count", default: false },
  { key: "grn_count", label: "GRN Count", default: false },
  { key: "total_spend", label: "Total Spend", default: false },
  { key: "ontime_delivery_rate", label: "On-time Delivery", default: false },
  { key: "avg_lead_days", label: "Average Lead Days", default: false },
  { key: "qc_pass_rate", label: "QC Pass Rate", default: false },
  { key: "defect_rate", label: "Defect Rate", default: false },

  // Status & Risk
  { key: "risk_level", label: "Risk Level", default: true },
  { key: "status", label: "Status", default: true },
  { key: "approval_status", label: "Approval", default: false },

  // Audit / Timestamps
  { key: "created_by", label: "Created By", default: false },
  { key: "updated_by", label: "Updated By", default: false },
  { key: "created_at", label: "Created At", default: false },
  { key: "updated_at", label: "Updated At", default: false },
];