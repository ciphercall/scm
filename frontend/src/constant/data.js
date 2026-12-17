import permissions from "./permissions";

export const menuItems = [
  {
    isHeadr: true,
    title: "menu",
  },
  {
    title: "SCM Dashboard",
    icon: "heroicons-outline:chart-bar-square",
    link: "dashboard-hub",
    permission: [
      permissions.dashboardHub.read,
      permissions.scmDashboard.read,
      permissions.stockManagement.read,
      permissions.accDashboard.read,
      permissions.scmReport.read,
    ],
  },
  {
    title: "Approval Inbox",
    icon: "heroicons-outline:inbox-arrow-down",
    link: "scm-approvals",
    permission: permissions.approval.viewPending,
  },
  {
    title: "All Dashboards",
    icon: "heroicons-outline:banknotes",
    // icon: 'heroicons-outline:user-plus',
    isOpen: true,
    hideFor: null,
    isHide: false,
    child: [
      // {
      //   childtitle: 'Employees',
      //   childlink: 'employees',
      //   permission: permissions.employee.read,
      // },
      {
        childtitle: "Procurement Qc & Receiving",
        childlink: "procurement-dashboard",
        permission: permissions.scmDashboard.read,
      },
      {
        childtitle: "Inventory & Stock",
        childlink: "inventory-stock-dashboard",
        permission: permissions.scmDashboard.read,
      },
      {
        childtitle: "Recheck & Wastage",
        childlink: "quarantine-dashboard",
        permission: permissions.scmDashboard.read,
      },
    ],
  },
  {
    title: "Accounts",
    icon: "heroicons-outline:banknotes",
    // icon: 'heroicons-outline:user-plus',
    isOpen: true,
    hideFor: null,
    isHide: false,
    child: [
      // {
      //   childtitle: 'Employees',
      //   childlink: 'employees',
      //   permission: permissions.employee.read,
      // },
      {
        childtitle: "BankList",
        childlink: "bank-lists",
        permission: permissions.bankList.read,
      },
      {
        childtitle: "Bank Transfer",
        childlink: "bt-infos",
        permission: permissions.btInfo.read,
      },
      {
        childtitle: "Payment Received",
        childlink: "pr-infos",
        permission: permissions.prInfo.read,
      },
      {
        childtitle: "Payment Received Report",
        childlink: "payment-receive-reports",
        permission: permissions.prReport.read,
      },
      {
        childtitle: "Payment Payable",
        childlink: "pp-infos",
        permission: permissions.ppInfo.read,
      },
      {
        childtitle: "Journal Entry",
        childlink: "j-entries",
        permission: permissions.jEntry.read,
      },
      {
        childtitle: "Bank Ledger Report",
        childlink: "b-ledgers",
        permission: permissions.bankLedger.read,
      },
      {
        childtitle: "ChartOfHead Ledger",
        childlink: "all-chart-ledgers",
        permission: permissions.chartLedger.read,
      },
    ],
  },
  {
    title: "Vendor Info",
    icon: "heroicons-outline:rectangle-stack",
    isOpen: true,
    hideFor: null,
    isHide: false,
    child: [
      {
        childtitle: "Zone",
        childlink: "zones",
        permission: permissions.zone.read,
      },
      // {
      //   childtitle: "Partner",
      //   childlink: "dealers",
      //   permission: permissions.dealer.read,
      // },
      {
        childtitle: "Vendors",
        childlink: "vendors",
        permission: permissions.vendor.read,
      },
      {
        childtitle: "Vendor Ledger",
        childlink: "vendor-ledgers",
        permission: permissions.vendor.read,
      },
      {
        childtitle: "Vendor Scorecards",
        childlink: "vendor-scorecards",
        permission: permissions.vendorScorecard.read,
      },
    ],
  },
  {
    title: "Reports",
    icon: "heroicons-outline:document-text",
    isOpen: true,
    hideFor: null,
    isHide: false,
    child: [
      {
        childtitle: "Procurement",
        childlink: "procurement-reports",
        permission: permissions.report.procurement,
      },
      {
        childtitle: "Product",
        childlink: "product-reports",
        permission: permissions.report.product,
      },
      {
        childtitle: "QC & Receiving",
        childlink: "qc-receiving-reports",
        permission: [permissions.report.qc, permissions.report.receiving],
      },
      {
        childtitle: "Inventory & Stock",
        childlink: "reports",
        permission: permissions.report.inventoryStock,
      },
      {
        childtitle: "Vendor Performance",
        childlink: "vendor-performance-reports",
        permission: permissions.report.vendorPerformance,
      },
      {
        childtitle: "Production",
        childlink: "production-reports",
        permission: permissions.report.production,
      },
      {
        childtitle: "Purchase order Reports",
        childlink: "purchase-reports",
        permission: permissions.report.procurement,
      },
      {
        childtitle: "Issue & Return Reports",
        childlink: "materials-reports",
        permission: permissions.report.issueReturn,
      },
      {
        childtitle: "Transfer & Receive Reports",
        childlink: "transfer-receive-reports",
        permission: permissions.report.transferReceive,
      },
    ],
  },
  {
    title: "Audit Report",
    icon: "heroicons-outline:document-magnifying-glass",
    isOpen: true,
    hideFor: null,
    isHide: false,
    child: [
      {
        childtitle: "Financial Audit",
        childlink: "financial-audit-reports",
        permission: permissions.report.financialAudit,
      },
      {
        childtitle: "Procurement Audit",
        childlink: "procurement-audit-reports",
        permission: permissions.report.financial_audit_report,
      },
      {
        childtitle: "Inventory Audit",
        childlink: "inventory-audit-reports",
        permission: permissions.report.financial_audit_report,
      },
      {
        childtitle: "Invoice Payable Audit",
        childlink: "invoice-payable-reports",
        permission: permissions.report.financial_audit_report,
      },
    ],
  },
  {
    title: "Projects",
    icon: "heroicons-outline:rectangle-stack",
    isOpen: true,
    hideFor: null,
    isHide: false,
    child: [
      {
        childtitle: "Projects",
        childlink: "projects",
        permission: permissions.project.view,
      },
    ],
  },
  {
    title: "Accounts Settings",
    icon: "heroicons-outline:cube-transparent",
    isOpen: true,
    hideFor: null,
    isHide: false,
    child: [
      {
        childtitle: "Account Class",
        childlink: "acc-class",
        permission: permissions.accClass.read,
      },
      {
        childtitle: "Account Group",
        childlink: "acc-groups",
        permission: permissions.accGroup.read,
      },
      {
        childtitle: "Account SubGroup",
        childlink: "acc-sub-groups",
        permission: permissions.accSubGroup.read,
      },
      {
        childtitle: "Account Ledger Name",
        childlink: "acc-ledger-names",
        permission: permissions.accLedgerName.read,
      },
    ],
  },
  {
    title: "Inventory Serial",
    icon: "heroicons-outline:rectangle-stack",
    isOpen: true,
    hideFor: null,
    isHide: false,
    child: [
      {
        childtitle: "Inventory Serial",
        childlink: "inventory-serials",
        permission: permissions.inventorySerial.read,
      },
      {
        childtitle: "Serial Assignment",
        childlink: "inventory-serial-create",
        permission: permissions.inventorySerial.create,
      },
      // {
      //   childtitle: "Partner",
      //   childlink: "dealers",
      //   permission: permissions.dealer.read,
      // },
      {
        childtitle: "inventory Serial Transaction",
        childlink: "inventory-serial-transactions",
        permission: permissions.inventorySerial.read,
      },
      // {
      //   childtitle: "Vendor Ledger",
      //   childlink: "vendor-ledgers",
      //   permission: permissions.vendor.read,
      // },
      // {
      //   childtitle: "Vendor Scorecards",
      //   childlink: "vendor-scorecards",
      //   permission: permissions.vendorScorecard.read,
      // },
    ],
  },
  {
    title: "Product Settings",
    icon: "heroicons-outline:cog",
    isOpen: true,
    hideFor: null,
    isHide: false,
    child: [
      {
        childtitle: "Product",
        childlink: "products-index",
        permission: permissions.product.read,
      },
      {
        childtitle: "Category",
        childlink: "categories",
        permission: permissions.category.read,
      },
      {
        childtitle: "Sub Category",
        childlink: "sub-categories",
        permission: permissions.subCategory.read,
      },
      {
        childtitle: "Child Category",
        childlink: "child-categories",
        permission: permissions.childCategory.read,
      },
      {
        childtitle: "Brand",
        childlink: "brands",
        permission: permissions.brand.read,
      },

      {
        childtitle: "Unit",
        childlink: "units",
        permission: permissions.unit.read,
      },
      {
        childtitle: "UOM Groups",
        childlink: "uom-groups",
        permission: permissions.unit.read,
      },
      {
        childtitle: "Payment Type",
        childlink: "p-types",
        permission: permissions.paymentType.read,
      },
      {
        childtitle: "Quantity Type",
        childlink: "q-types",
        permission: permissions.quantityType.read,
      },
      {
        childtitle: "Tax Rules",
        childlink: "tax-rules",
        permission: permissions.taxRule.read,
      },
      {
        childtitle: "Fright Rules",
        childlink: "fright-rules",
        permission: permissions.frightRule.read,
      },
    ],
  },
  // ─── Supply Chain Management ───────────────────────────────────
  {
    isHeadr: true,
    title: "Supply Chain",
  },
  {
    title: "SCM Guide",
    icon: "heroicons-outline:sparkles",
    isOpen: true,
    hideFor: null,
    isHide: false,
    child: [
      {
        childtitle: "Operations Guide",
        childlink: "scm-operations-guide",
        permission: permissions.scmDashboard.read,
      },
    ],
  },
  {
    title: "Procurement",
    icon: "heroicons-outline:shopping-cart",
    isOpen: true,
    hideFor: null,
    isHide: false,
    child: [
      {
        childtitle: "Product Requests",
        childlink: "product-requests",
        permission: permissions.productRequest.read,
      },
      {
        childtitle: "Purchase Requisitions",
        childlink: "purchase-requisitions",
        permission: permissions.purchaseRequisition.read,
      },
      {
        childtitle: "RFQ",
        childlink: "rfqs",
        permission: permissions.rfq.read,
      },
      {
        childtitle: "Quotations",
        childlink: "quotations",
        permission: permissions.quotation.read,
      },
      {
        childtitle: "Manual Quotations",
        childlink: "manual-quotations",
        permission: permissions.quotation.read,
      },
      // {
      //   childtitle: "Vendors",
      //   childlink: "vendors",
      //   permission: permissions.vendor.read,
      // },
      // {
      //   childtitle: "Projects",
      //   childlink: "projects",
      //   permission: permissions.project.view,
      // },
      // {
      //   childtitle: "Vendor Scorecards",
      //   childlink: "vendor-scorecards",
      //   permission: permissions.vendorScorecard.read,
      // },
      {
        childtitle: "Purchase Orders",
        childlink: "purchase-orders",
        permission: permissions.purchaseOrder.read,
      },
    ],
  },
  {
    title: "Receiving & QC",
    icon: "heroicons-outline:clipboard-document-check",
    isOpen: true,
    hideFor: null,
    isHide: false,
    child: [
      {
        childtitle: "QC Departments",
        childlink: "qc-departments",
        permission: permissions.qcDepartment?.read,
      },
      {
        childtitle: "QC Inspections",
        childlink: "qc-inspections",
        permission: permissions.qcInspection.read,
      },
      {
        childtitle: "QC Failed Items",
        childlink: "qc-failed-items",
        permission: permissions.qcFailedItem.read,
      },
      {
        childtitle: "GRN",
        childlink: "grn",
        permission: permissions.grn.read,
      },
      {
        childtitle: "Supplier Invoices",
        childlink: "supplier-invoices",
        permission: permissions.supplierInvoice.read,
      },
      {
        childtitle: "QC Parameters",
        childlink: "qc-para",
        permission: permissions.qcPara.read,
      },
    ],
  },
  {
    title: "Inventory",
    icon: "heroicons-outline:cube",
    isOpen: true,
    hideFor: null,
    isHide: false,
    child: [
      {
        childtitle: "Current Stock",
        childlink: "stock-current",
        permission: permissions.stockManagement.read,
      },
      {
        childtitle: "Stock Insights",
        childlink: "stock-insights",
        permission: permissions.stockManagement.read,
      },
      {
        childtitle: "Stock Adjustments",
        childlink: "stock-adjustments",
        permission: permissions.stockManagement.adjust,
      },
      {
        childtitle: "Stock Adjustments History",
        childlink: "stock-adjustments-history",
        permission: permissions.stockManagement.adjust,
      },
      {
        childtitle: "Stock Ledger",
        childlink: "stock-ledger",
        permission: permissions.stockManagement.read,
      },
      {
        childtitle: "Product Serials",
        childlink: "product-serials",
        permission: permissions.stockManagement.read,
      },
      {
        childtitle: "Stock Valuation",
        childlink: "stock-valuations",
        permission: permissions.stockManagement.read,
      },
      {
        childtitle: "Stock Reservations",
        childlink: "stock-reservations",
        permission: permissions.stockReservation.read,
      },
      {
        childtitle: "Stock Transfers",
        childlink: "stock-transfers",
        permission: permissions.stockTransfer.read,
      },
      {
        childtitle: "Stock Received",
        childlink: "stock-receives",
        permission: permissions.stockReceive.read,
      },
      {
        childtitle: "Stock Issues",
        childlink: "stock-issues",
        permission: permissions.stockIssue.read,
      },
      {
        childtitle: "Stock Returns",
        childlink: "material-returns",
        permission: permissions.materialReturn.read,
      },
      {
        childtitle: "Stock Alerts",
        childlink: "stock-alerts",
        permission: permissions.stockManagement.read,
      },
      {
        childtitle: "Sector Stock",
        childlink: "sector-stock",
        permission: permissions.sectorStock.read,
      },
      {
        childtitle: "Employee Stock",
        childlink: "user-stock",
        permission: permissions.employeeStock.read,
      },
      {
        childtitle: "Vehicle Stock",
        childlink: "vehicle-stock",
        permission: permissions.vehicleStock.read,
      },
      {
        childtitle: "Used Stock Details",
        childlink: "used-stock-details",
        permission: [
          permissions.stockManagement.read,
          permissions.stockCustody.read,
        ],
      },
      {
        childtitle: "Vehicles",
        childlink: "vehicles",
        permission: permissions.vehicle.read,
      },
    ],
  },
  {
    title: "Losses & Recovery",
    icon: "heroicons:shield-exclamation",
    isOpen: true,
    hideFor: null,
    isHide: false,
    child: [
      {
        childtitle: "Recheck",
        childlink: "quarantine",
        childicon: "heroicons:beaker",
        permission: permissions.quarantine.read,
      },
      {
        childtitle: "Recheck Info",
        childlink: "quarantine-info",
        childicon: "heroicons:beaker",
        permission: permissions.quarantine.read,
      },
      {
        childtitle: "Recheck Justification",
        childlink: "rcheck-details-info",
        childicon: "heroicons:scale",
        permission: permissions.quarantine.justification,
      },
      {
        childtitle: "Repair Orders",
        childlink: "repair-orders",
        childicon: "heroicons:wrench-screwdriver",
        permission: permissions.repairOrder.read,
      },
      {
        childtitle: "Scrap Sales",
        childlink: "scrap-sales",
        childicon: "heroicons:scale",
        permission: permissions.scrapSale.read,
      },
      {
        childtitle: "Wastage",
        childlink: "wastage",
        childicon: "heroicons:archive-box-x-mark",
        permission: permissions.wastage.read,
      },
      {
        childtitle: "Vendor Returns",
        childlink: "vendor-returns",
        childicon: "heroicons:arrow-uturn-left",
        permission: permissions.vendorReturn.read,
      },
      {
        childtitle: "Warranties",
        childlink: "warranties",
        childicon: "heroicons:shield-exclamation",
        permission: permissions.warranty.read,
      },
      {
        childtitle: "Warranty Claims",
        childlink: "warranty-claims",
        childicon: "heroicons:shield-check",
        permission: permissions.warrantyClaim.read,
      },
      {
        childtitle: "Disposal",
        childlink: "disposal",
        childicon: "heroicons:trash",
        permission: permissions.disposal.read,
      },
    ],
  },
  {
    title: "Production",
    icon: "heroicons-outline:wrench-screwdriver",
    isOpen: true,
    hideFor: null,
    isHide: false,
    child: [
      {
        childtitle: "Bill of Materials",
        childlink: "bom",
        permission: permissions.bom.read,
      },
      {
        childtitle: "Bill of Materials- Feeds",
        childlink: "feed-bom",
        permission: permissions.bom.feed,
      },
      {
        childtitle: "Work Orders",
        childlink: "work-orders",
        permission: permissions.workOrder.read,
      },
      {
        childtitle: "Production Output",
        childlink: "production-output",
        permission: permissions.productionOutput.read,
      },
    ],
  },
  {
    title: "Audit & Payments",
    icon: "heroicons-outline:document-magnifying-glass",
    isOpen: true,
    hideFor: null,
    isHide: false,
    child: [
      {
        childtitle: "Cycle Count",
        childlink: "cycle-count",
        permission: permissions.cycleCount.read,
      },
      {
        childtitle: "Payable Queue",
        childlink: "payable-queue",
        permission: permissions.payableQueue.read,
      },
    ],
  },
  {
    title: "Settings",
    icon: "heroicons-outline:cog-6-tooth",
    isOpen: true,
    hideFor: null,
    isHide: false,
    child: [
      {
        childtitle: "Sales Point",
        childlink: "sectors",
        childicon: "heroicons:building-storefront",
        permission: permissions.sector.read,
      },
      {
        childtitle: "Companies",
        childlink: "companies",
        childicon: "heroicons:building-office-2",
        permission: permissions.company.read,
      },
      {
        childtitle: "Departments",
        childlink: "departments",
        childicon: "heroicons:rectangle-group",
        permission: permissions.department.read,
      },
      {
        childtitle: "Designations",
        childlink: "designations",
        childicon: "heroicons:identification",
        permission: permissions.designation.read,
      },
      {
        childtitle: "Account Setting",
        childlink: "accsetting",
        childicon: "heroicons:banknotes",
        // permission: permissions.accSetting.read
      },
      {
        childtitle: "Sales Setting",
        childlink: "salesetting",
        childicon: "heroicons:chart-bar-square",
        // permission: permissions.saleSetting.read
      },
      {
        childtitle: "Stock Alert Configuration",
        childlink: "stock-alert-configuration",
        childicon: "heroicons:bell-alert",
        permission: permissions.sectorStock.read,
      },
      // {
      //   childtitle: "Sales Point",
      //   childlink: "sectors",
      //   childicon: "heroicons:building-storefront",
      //   permission: permissions.sector.read,
      // },
      {
        childtitle: "Flock",
        childlink: "flocks",
        childicon: "heroicons:building-storefront",
      },
    ],
  },
  {
    title: "User & Admin",
    icon: "heroicons-outline:user",
    isOpen: true,
    hideFor: null,
    isHide: false,
    child: [
      {
        childtitle: "Permissions",
        childlink: "permissions",
        childicon: "heroicons:key",
        permission: permissions.permissions.read,
      },
      {
        childtitle: "Roles",
        childlink: "roles",
        childicon: "heroicons:shield-exclamation",
        permission: permissions.roles.read,
      },
      {
        childtitle: "Users",
        childlink: "users",
        childicon: "heroicons:users",
        permission: permissions.user.read,
      },
      {
        childtitle: "Employee Sales Group",
        childlink: "emp-sales-groups",
        childicon: "heroicons:user-group",
        permission: permissions.empSalesGroup.read,
      },
      {
        childtitle: "User Activity",
        childlink: "user-activity",
        childicon: "heroicons:bolt",
        permission: permissions.userActivity.read,
      },
      {
        childtitle: "Log Activity",
        childlink: "log-activity",
        childicon: "heroicons:document-text",
        permission: permissions.logActivity.read,
      },
    ],
  },
];

export const topMenu = [
  {
    title: "SCM Dashboard",
    icon: "heroicons-outline:chart-bar-square",
    link: "dashboard-hub",
  },
  {
    title: "App",
    icon: "heroicons-outline:chip",
    link: "/app/home",
    child: [
      {
        childtitle: "Calendar",
        childlink: "calender",
        childicon: "heroicons-outline:calendar",
      },
      {
        childtitle: "Kanban",
        childlink: "kanban",
        childicon: "heroicons-outline:view-boards",
      },
      {
        childtitle: "Todo",
        childlink: "todo",
        childicon: "heroicons-outline:clipboard-check",
      },
    ],
  },
  {
    title: "Pages",
    icon: "heroicons-outline:view-boards",
    link: "/app/home",
    megamenu: [
      {
        megamenutitle: "Authentication",
        megamenuicon: "heroicons-outline:user",
        singleMegamenu: [
          {
            m_childtitle: "Signin One",
            m_childlink: "/",
          },
          {
            m_childtitle: "Signin Two",
            m_childlink: "/login2",
          },
          {
            m_childtitle: "Signin Three",
            m_childlink: "/login3",
          },
          {
            m_childtitle: "Signup One",
            m_childlink: "/register",
          },
          {
            m_childtitle: "Signup Two",
            m_childlink: "/register2",
          },
          {
            m_childtitle: "Signup Three",
            m_childlink: "/register3",
          },
          {
            m_childtitle: "Forget Password One",
            m_childlink: "/forgot-password",
          },
          {
            m_childtitle: "Forget Password Two",
            m_childlink: "/forgot-password2",
          },
          {
            m_childtitle: "Forget Password Three",
            m_childlink: "/forgot-password3",
          },
          {
            m_childtitle: "Lock Screen One",
            m_childlink: "/lock-screen",
          },
          {
            m_childtitle: "Lock Screen Two",
            m_childlink: "/lock-screen2",
          },
          {
            m_childtitle: "Lock Screen Three",
            m_childlink: "/lock-screen3",
          },
        ],
      },

      {
        megamenutitle: "Components",
        megamenuicon: "heroicons-outline:user",
        singleMegamenu: [
          {
            m_childtitle: "typography",
            m_childlink: "typography",
          },
          {
            m_childtitle: "colors",
            m_childlink: "colors",
          },
          {
            m_childtitle: "alert",
            m_childlink: "alert",
          },
          {
            m_childtitle: "button",
            m_childlink: "button",
          },
          {
            m_childtitle: "card",
            m_childlink: "card",
          },
          {
            m_childtitle: "carousel",
            m_childlink: "carousel",
          },
          {
            m_childtitle: "dropdown",
            m_childlink: "dropdown",
          },
          {
            m_childtitle: "image",
            m_childlink: "image",
          },
          {
            m_childtitle: "modal",
            m_childlink: "modal",
          },
          {
            m_childtitle: "Progress bar",
            m_childlink: "progress-bar",
          },
          {
            m_childtitle: "Placeholder",
            m_childlink: "placeholder",
          },

          {
            m_childtitle: "Tab & Accordion",
            m_childlink: "tab-accordion",
          },
        ],
      },
      {
        megamenutitle: "Forms",
        megamenuicon: "heroicons-outline:user",
        singleMegamenu: [
          {
            m_childtitle: "Input",
            m_childlink: "input",
          },
          {
            m_childtitle: "Input group",
            m_childlink: "input-group",
          },
          {
            m_childtitle: "Input layout",
            m_childlink: "input-layout",
          },
          {
            m_childtitle: "Form validation",
            m_childlink: "form-validation",
          },
          {
            m_childtitle: "Wizard",
            m_childlink: "form-wizard",
          },
          {
            m_childtitle: "Input mask",
            m_childlink: "input-mask",
          },
          {
            m_childtitle: "File input",
            m_childlink: "file-input",
          },
          {
            m_childtitle: "Form repeater",
            m_childlink: "form-repeater",
          },
          {
            m_childtitle: "Textarea",
            m_childlink: "textarea",
          },
          {
            m_childtitle: "Checkbox",
            m_childlink: "checkbox",
          },
          {
            m_childtitle: "Radio button",
            m_childlink: "radio-button",
          },
          {
            m_childtitle: "Switch",
            m_childlink: "switch",
          },
        ],
      },
      {
        megamenutitle: "Utility",
        megamenuicon: "heroicons-outline:user",
        singleMegamenu: [
          {
            m_childtitle: "Invoice",
            m_childlink: "invoice",
          },
          {
            m_childtitle: "Pricing",
            m_childlink: "pricing",
          },

          // {
          //   m_childtitle: "Testimonial",
          //   m_childlink: "testimonial",
          // },
          {
            m_childtitle: "FAQ",
            m_childlink: "faq",
          },
          {
            m_childtitle: "Blank page",
            m_childlink: "blank-page",
          },
          {
            m_childtitle: "Blog",
            m_childlink: "blog",
          },
          {
            m_childtitle: "404 page",
            m_childlink: "/404",
          },
          {
            m_childtitle: "Coming Soon",
            m_childlink: "/coming-soon",
          },
          {
            m_childtitle: "Under Maintanance page",
            m_childlink: "/under-construction",
          },
        ],
      },
    ],
  },

  {
    title: "Widgets",
    icon: "heroicons-outline:view-grid-add",
    link: "form-elements",
    child: [
      {
        childtitle: "Basic",
        childlink: "basic",
        childicon: "heroicons-outline:document-text",
      },
      {
        childtitle: "Statistic",
        childlink: "statistic",
        childicon: "heroicons-outline:document-text",
      },
    ],
  },

  {
    title: "Extra",
    icon: "heroicons-outline:template",

    child: [
      {
        childtitle: "Basic Table",
        childlink: "table-basic",
        childicon: "heroicons-outline:table",
      },
      {
        childtitle: "Advanced table",
        childlink: "table-advanced",
        childicon: "heroicons-outline:table",
      },
      {
        childtitle: "Apex chart",
        childlink: "appex-chart",
        childicon: "heroicons-outline:chart-bar",
      },
      {
        childtitle: "Chart js",
        childlink: "chartjs",
        childicon: "heroicons-outline:chart-bar",
      },
      {
        childtitle: "Map",
        childlink: "map",
        childicon: "heroicons-outline:map",
      },
    ],
  },
];

import User1 from "@/assets/images/all-img/user.png";
import User2 from "@/assets/images/all-img/user2.png";
import User3 from "@/assets/images/all-img/user3.png";
import User4 from "@/assets/images/all-img/user4.png";
export const notifications = [
  {
    title: "Your order is placed",
    desc: "Amet minim mollit non deser unt ullamco est sit aliqua.",

    image: User1,
    link: "#",
  },
  {
    title: "Congratulations Darlene  🎉",
    desc: "Won the monthly best seller badge",
    unread: true,
    image: User2,
    link: "#",
  },
  {
    title: "Revised Order 👋",
    desc: "Won the monthly best seller badge",

    image: User3,
    link: "#",
  },
  {
    title: "Brooklyn Simmons",
    desc: "Added you to Top Secret Project group...",

    image: User4,
    link: "#",
  },
];

export const message = [
  {
    title: "Wade Warren",
    desc: "Hi! How are you doing?.....",
    active: true,
    hasnotifaction: true,
    notification_count: 1,
    image: User1,
    link: "#",
  },
  {
    title: "Savannah Nguyen",
    desc: "Hi! How are you doing?.....",
    active: false,
    hasnotifaction: false,
    image: User2,
    link: "#",
  },
  {
    title: "Ralph Edwards",
    desc: "Hi! How are you doing?.....",
    active: false,
    hasnotifaction: true,
    notification_count: 8,
    image: User3,
    link: "#",
  },
  {
    title: "Cody Fisher",
    desc: "Hi! How are you doing?.....",
    active: true,
    hasnotifaction: false,
    image: User4,
    link: "#",
  },
  {
    title: "Savannah Nguyen",
    desc: "Hi! How are you doing?.....",
    active: false,
    hasnotifaction: false,
    image: User2,
    link: "#",
  },
  {
    title: "Ralph Edwards",
    desc: "Hi! How are you doing?.....",
    active: false,
    hasnotifaction: true,
    notification_count: 8,
    image: User3,
    link: "#",
  },
  {
    title: "Cody Fisher",
    desc: "Hi! How are you doing?.....",
    active: true,
    hasnotifaction: false,
    image: User4,
    link: "#",
  },
];

export const colors = {
  primary: "#4669FA",
  secondary: "#A0AEC0",
  danger: "#F1595C",
  black: "#111112",
  warning: "#FA916B",
  info: "#0CE7FA",
  light: "#425466",
  success: "#50C793",
  "gray-f7": "#F7F8FC",
  dark: "#1E293B",
  "dark-gray": "#0F172A",
  gray: "#68768A",
  gray2: "#EEF1F9",
  "dark-light": "#CBD5E1",
};

export const hexToRGB = (hex, alpha) => {
  var r = parseInt(hex.slice(1, 3), 16),
    g = parseInt(hex.slice(3, 5), 16),
    b = parseInt(hex.slice(5, 7), 16);

  if (alpha) {
    return "rgba(" + r + ", " + g + ", " + b + ", " + alpha + ")";
  } else {
    return "rgb(" + r + ", " + g + ", " + b + ")";
  }
};

export const topFilterLists = [
  {
    name: "Inbox",
    value: "all",
    icon: "uil:image-v",
  },
  {
    name: "Starred",
    value: "fav",
    icon: "heroicons:star",
  },
  {
    name: "Sent",
    value: "sent",
    icon: "heroicons-outline:paper-airplane",
  },

  {
    name: "Drafts",
    value: "drafts",
    icon: "heroicons-outline:pencil-alt",
  },
  {
    name: "Spam",
    value: "spam",
    icon: "heroicons:information-circle",
  },
  {
    name: "Trash",
    value: "trash",
    icon: "heroicons:trash",
  },
];

export const bottomFilterLists = [
  {
    name: "personal",
    value: "personal",
    icon: "heroicons:chevron-double-right",
  },
  {
    name: "Social",
    value: "social",
    icon: "heroicons:chevron-double-right",
  },
  {
    name: "Promotions",
    value: "promotions",
    icon: "heroicons:chevron-double-right",
  },
  {
    name: "Business",
    value: "business",
    icon: "heroicons:chevron-double-right",
  },
];

import meetsImage1 from "@/assets/images/svg/sk.svg";
import meetsImage2 from "@/assets/images/svg/path.svg";
import meetsImage3 from "@/assets/images/svg/dc.svg";
import meetsImage4 from "@/assets/images/svg/sk.svg";

export const meets = [
  {
    img: meetsImage1,
    title: "Meeting with client",
    date: "01 Nov 2021",
    meet: "Zoom meeting",
  },
  {
    img: meetsImage2,
    title: "Design meeting (team)",
    date: "01 Nov 2021",
    meet: "Skyp meeting",
  },
  {
    img: meetsImage3,
    title: "Background research",
    date: "01 Nov 2021",
    meet: "Google meeting",
  },
  {
    img: meetsImage4,
    title: "Meeting with client",
    date: "01 Nov 2021",
    meet: "Zoom meeting",
  },
];
import file1Img from "@/assets/images/icon/file-1.svg";
import file2Img from "@/assets/images/icon/pdf-1.svg";
import file3Img from "@/assets/images/icon/zip-1.svg";
import file4Img from "@/assets/images/icon/pdf-2.svg";
import file5Img from "@/assets/images/icon/scr-1.svg";

export const files = [
  {
    img: file1Img,
    title: "Dashboard.fig",
    date: "06 June 2021 / 155MB",
  },
  {
    img: file2Img,
    title: "Ecommerce.pdf",
    date: "06 June 2021 / 155MB",
  },
  {
    img: file3Img,
    title: "Job portal_app.zip",
    date: "06 June 2021 / 155MB",
  },
  {
    img: file4Img,
    title: "Ecommerce.pdf",
    date: "06 June 2021 / 155MB",
  },
  {
    img: file5Img,
    title: "Screenshot.jpg",
    date: "06 June 2021 / 155MB",
  },
];

// ecommarce data

import blackJumper from "@/assets/images/e-commerce/product-card/classical-black-tshirt.png";
import blackTshirt from "@/assets/images/e-commerce/product-card/black-t-shirt.png";
import checkShirt from "@/assets/images/e-commerce/product-card/check-shirt.png";
import grayJumper from "@/assets/images/e-commerce/product-card/gray-jumper.png";
import grayTshirt from "@/assets/images/e-commerce/product-card/gray-t-shirt.png";
import pinkBlazer from "@/assets/images/e-commerce/product-card/pink-blazer.png";
import redTshirt from "@/assets/images/e-commerce/product-card/red-t-shirt.png";
import yellowFrok from "@/assets/images/e-commerce/product-card/yellow-frok.png";
import yellowJumper from "@/assets/images/e-commerce/product-card/yellow-jumper.png";

export const products = [
  {
    img: blackJumper,
    category: "men",
    name: "Classical Black T-Shirt Classical Black T-Shirt",
    subtitle: "The best cotton black branded shirt.",
    desc: "The best cotton black branded shirt. The best cotton black branded shirt. The best cotton black branded shirt. The best cotton black branded shirt. The best cotton black branded shirt.",
    rating: "4.8",
    price: 489,
    oldPrice: "$700",
    percent: "40%",
    brand: "apple",
  },
  {
    img: blackTshirt,
    category: "men",
    name: "Classical Black T-Shirt",
    subtitle: "The best cotton black branded shirt.",
    desc: "The best cotton black branded shirt",
    rating: "4.8",
    price: 20,
    oldPrice: "$700",
    percent: "40%",
    brand: "apex",
  },
  {
    img: checkShirt,
    category: "women",
    name: "Classical Black T-Shirt",
    subtitle: "The best cotton black branded shirt.",
    desc: "The best cotton black branded shirt",
    rating: "4.8",
    price: 120,
    oldPrice: "$700",
    percent: "40%",
    brand: "easy",
  },
  {
    img: grayJumper,
    category: "women",
    name: "Classical Black T-Shirt",
    subtitle: "The best cotton black branded shirt.",
    desc: "The best cotton black branded shirt",
    rating: "4.8",
    price: 70,
    oldPrice: "$700",
    percent: "40%",
    brand: "pixel",
  },
  {
    img: grayTshirt,
    category: "baby",
    name: "Classical Black T-Shirt",
    subtitle: "The best cotton black branded shirt.",
    desc: "The best cotton black branded shirt",
    rating: "4.8",
    price: 30,
    oldPrice: "$700",
    percent: "40%",
    brand: "apex",
  },
  {
    img: pinkBlazer,
    category: "women",
    name: "Classical Black T-Shirt",
    subtitle: "The best cotton black branded shirt.",
    desc: "The best cotton black branded shirt",
    rating: "4.8",
    price: 40,
    oldPrice: "$700",
    percent: "40%",
    brand: "apple",
  },
  {
    img: redTshirt,
    category: "women",
    name: "Classical Black T-Shirt",
    subtitle: "The best cotton black branded shirt.",
    desc: "The best cotton black branded shirt",
    rating: "4.8",
    price: 90,
    oldPrice: "$700",
    percent: "40%",
    brand: "easy",
  },
  {
    img: yellowFrok,
    category: "women",
    name: "Classical Black T-Shirt",
    subtitle: "The best cotton black branded shirt.",
    desc: "The best cotton black branded shirt",
    rating: "4.8",
    price: 80,
    oldPrice: "$700",
    percent: "40%",
    brand: "pixel",
  },
  {
    img: yellowJumper,
    category: "furniture",
    name: "Classical Black T-Shirt",
    subtitle: "The best cotton black branded shirt.",
    desc: "The best cotton black branded shirt",
    rating: "4.8",
    price: 20,
    oldPrice: "$700",
    percent: "40%",
    brand: "samsung",
  },
];

export const categories = [
  { label: "All", value: "all", count: "9724" },
  { label: "Men", value: "men", count: "1312" },
  { label: "Women", value: "women", count: "3752" },
  { label: "Child", value: "child", count: "985" },
  { label: "Baby", value: "baby", count: "745" },
  { label: "Footwear", value: "footwear", count: "1280" },
  { label: "Furniture", value: "furniture", count: "820" },
  { label: "Mobile", value: "mobile", count: "2460" },
];

export const brands = [
  { label: "Apple", value: "apple", count: "9724" },
  { label: "Apex", value: "apex", count: "1312" },
  { label: "Easy", value: "easy", count: "3752" },
  { label: "Pixel", value: "pixel", count: "985" },
  { label: "Samsung", value: "samsung", count: "2460" },
];

export const price = [
  {
    label: "$0 - $199",
    value: {
      min: 0,
      max: 199,
    },
    count: "9724",
  },
  {
    label: "$200 - $449",
    value: {
      min: 200,
      max: 499,
    },
    count: "1312",
  },
  {
    label: "$450 - $599",
    value: {
      min: 450,
      max: 599,
    },
    count: "3752",
  },
  {
    label: "$600 - $799",
    value: {
      min: 600,
      max: 799,
    },
    count: "985",
  },
  {
    label: "$800 & Above",
    value: {
      min: 800,
      max: 1000,
    },
    count: "745",
  },
];

export const ratings = [
  { name: 5, value: 5, count: "9724" },
  { name: 4, value: 4, count: "1312" },
  { name: 3, value: 3, count: "3752" },
  { name: 2, value: 2, count: "985" },
  { name: 1, value: 1, count: "2460" },
];

export const selectOptions = [
  {
    value: "option1",
    label: "Option 1",
  },
  {
    value: "option2",
    label: "Option 2",
  },
  {
    value: "option3",
    label: "Option 3",
  },
];
export const selectCategory = [
  {
    value: "option1",
    label: "Top Rated",
  },
  {
    value: "option2",
    label: "Option 2",
  },
  {
    value: "option3",
    label: "Option 3",
  },
];

import bkash from "@/assets/images/e-commerce/cart-icon/bkash.png";
import fatoorah from "@/assets/images/e-commerce/cart-icon/fatoorah.png";
import instamojo from "@/assets/images/e-commerce/cart-icon/instamojo.png";
import iyzco from "@/assets/images/e-commerce/cart-icon/iyzco.png";
import nagad from "@/assets/images/e-commerce/cart-icon/nagad.png";
import ngenious from "@/assets/images/e-commerce/cart-icon/ngenious.png";
import payfast from "@/assets/images/e-commerce/cart-icon/payfast.png";
import payku from "@/assets/images/e-commerce/cart-icon/payku.png";
import paypal from "@/assets/images/e-commerce/cart-icon/paypal.png";
import paytm from "@/assets/images/e-commerce/cart-icon/paytm.png";
import razorpay from "@/assets/images/e-commerce/cart-icon/razorpay.png";
import ssl from "@/assets/images/e-commerce/cart-icon/ssl.png";
import stripe from "@/assets/images/e-commerce/cart-icon/stripe.png";
import truck from "@/assets/images/e-commerce/cart-icon/truck.png";
import vougepay from "@/assets/images/e-commerce/cart-icon/vougepay.png";
import AuthorizationService from "@/services/AuthorizationService";

export const payments = [
  {
    img: bkash,
    value: "bkash",
  },
  {
    img: fatoorah,
    value: "fatoorah",
  },
  {
    img: instamojo,
    value: "instamojo",
  },
  {
    img: iyzco,
    value: "iyzco",
  },
  {
    img: nagad,
    value: "nagad",
  },
  {
    img: ngenious,
    value: "ngenious",
  },

  {
    img: payfast,
    value: "payfast",
  },
  {
    img: payku,
    value: "payku",
  },
  {
    img: paypal,
    value: "paypal",
  },
  {
    img: paytm,
    value: "paytm",
  },
  {
    img: razorpay,
    value: "razorpay",
  },
  {
    img: ssl,
    value: "ssl",
  },
  {
    img: stripe,
    value: "stripe",
  },
  {
    img: truck,
    value: "truck",
  },
  {
    img: vougepay,
    value: "vougepay",
  },
];