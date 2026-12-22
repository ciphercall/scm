import React, { lazy, Suspense, useEffect, useMemo } from "react"; // Add useEffect here
import { Routes, Route, Navigate, useLocation, useNavigate } from "react-router-dom";
import "./i18n/i18n"; // ✅ must be imported before App
import { GlobalDataProvider } from "@/context/GlobalDataContext"; // ✅ must be imported before App
import RequireAuth from "@/components/auth/RequireAuth";
import RequireGuest from "@/components/auth/RequireGuest";


// const Dashboard = lazy(() => import("./pages/dashboard"));

const DashboardHubPage = lazy(() => import("./pages/dashboard"));


const Login = lazy(() => import("./pages/auth/login"));
const Login2 = lazy(() => import("./pages/auth/login2"));
const Login3 = lazy(() => import("./pages/auth/login3"));
const Register = lazy(() => import("./pages/auth/register"));
const Register2 = lazy(() => import("./pages/auth/register2"));
const Register3 = lazy(() => import("./pages/auth/register3"));
const ForgotPass = lazy(() => import("./pages/auth/forgot-password"));
const ForgotPass2 = lazy(() => import("./pages/auth/forgot-password2"));
const ForgotPass3 = lazy(() => import("./pages/auth/forgot-password3"));
const LockScreen = lazy(() => import("./pages/auth/lock-screen"));
const LockScreen2 = lazy(() => import("./pages/auth/lock-screen2"));
const LockScreen3 = lazy(() => import("./pages/auth/lock-screen3"));
const Error = lazy(() => import("./pages/404"));

// Employees page
const EmployeesIndex = lazy(() => import("./pages/employees/EmployeesIndex"));

import Layout from "./layout/Layout";
import AuthLayout from "./layout/AuthLayout";
import { NotificationProvider } from "@/hooks/useFrontendNotifications";

// components pages
const Button = lazy(() => import("./pages/components/button"));
const Dropdown = lazy(() => import("./pages/components/dropdown"));
const Badges = lazy(() => import("./pages/components/badges"));
const Colors = lazy(() => import("./pages/components/colors"));
const Typography = lazy(() => import("./pages/components/typography"));
const Alert = lazy(() => import("./pages/components/alert"));
const Progressbar = lazy(() => import("./pages/components/progress-bar"));
const Card = lazy(() => import("./pages/components/card"));
const Image = lazy(() => import("./pages/components/image"));
const Placeholder = lazy(() => import("./pages/components/placeholder"));
const Tooltip = lazy(() => import("./pages/components/tooltip-popover"));
const Modal = lazy(() => import("./pages/components/modal"));
const Carousel = lazy(() => import("./pages/components/carousel"));
const Pagination = lazy(() => import("./pages/components/pagination"));
const TabsAc = lazy(() => import("./pages/components/tab-accordion"));
const Video = lazy(() => import("./pages/components/video"));

// forms components
const InputPage = lazy(() => import("./pages/forms/input"));
const TextareaPage = lazy(() => import("./pages/forms/textarea"));
const CheckboxPage = lazy(() => import("./pages/forms/checkbox"));
const RadioPage = lazy(() => import("./pages/forms/radio-button"));
const SwitchPage = lazy(() => import("./pages/forms/switch"));
const InputGroupPage = lazy(() => import("./pages/forms/input-group"));
const InputlayoutPage = lazy(() => import("./pages/forms/input-layout"));
const InputMask = lazy(() => import("./pages/forms/input-mask"));
const FormValidation = lazy(() => import("./pages/forms/form-validation"));
const FileInput = lazy(() => import("./pages/forms/file-input"));
const FormRepeater = lazy(() => import("./pages/forms/form-repeater"));
const FormWizard = lazy(() => import("./pages/forms/form-wizard"));
const SelectPage = lazy(() => import("./pages/forms/select"));
const Flatpicker = lazy(() => import("./pages/forms/date-time-picker"));

// chart page
const AppexChartPage = lazy(() => import("./pages/chart/appex-chart"));
const ChartJs = lazy(() => import("./pages/chart/chartjs"));
const Recharts = lazy(() => import("./pages/chart/recharts"));

// map page
const MapPage = lazy(() => import("./pages/map"));

// table pages
const BasicTablePage = lazy(() => import("./pages/table/table-basic"));
const TanstackTable = lazy(() => import("./pages/table/react-table"));

// utility pages
const InvoicePage = lazy(() => import("./pages/utility/invoice"));
const InvoiceAddPage = lazy(() => import("./pages/utility/invoice-add"));
const InvoicePreviewPage = lazy(
  () => import("./pages/utility/invoice-preview"),
);
const InvoiceEditPage = lazy(() => import("./pages/utility/invoice-edit"));
const PricingPage = lazy(() => import("./pages/utility/pricing"));
const BlankPage = lazy(() => import("./pages/utility/blank-page"));
const ComingSoonPage = lazy(() => import("./pages/utility/coming-soon"));
const UnderConstructionPage = lazy(
  () => import("./pages/utility/under-construction"),
);
const BlogPage = lazy(() => import("./pages/utility/blog"));
const BlogDetailsPage = lazy(() => import("./pages/utility/blog/blog-details"));
const FaqPage = lazy(() => import("./pages/utility/faq"));
const Settings = lazy(() => import("./pages/utility/settings"));
const Profile = lazy(() => import("./pages/utility/profile"));
const IconPage = lazy(() => import("./pages/icons"));
const NotificationPage = lazy(() => import("./pages/utility/notifications"));
const PcnsRulesPage = lazy(() => import("./pcns/RulesPage"));
const ChangelogPage = lazy(() => import("./pages/changelog"));

// widget pages
const BasicWidget = lazy(() => import("./pages/widget/basic-widget"));
const StatisticWidget = lazy(() => import("./pages/widget/statistic-widget"));

// app page
const TodoPage = lazy(() => import("./pages/app/todo"));
const EmailPage = lazy(() => import("./pages/app/email"));
const ChatPage = lazy(() => import("./pages/app/chat"));
const ProjectPostPage = lazy(() => import("./pages/app/projects"));
const ProjectDetailsPage = lazy(
  () => import("./pages/app/projects/project-details"),
);

const KanbanPage = lazy(() => import("./pages/app/kanban"));
const CalenderPage = lazy(() => import("./pages/app/calendar"));

//Ecommerce-Pages

const EcommercePage = lazy(() => import("./pages/ecommerce"));
// Multi Dashboard
// const InventoryAccountDashboard = lazy(() => import("./pages/inventory-account-dashboard"));
const QuarantineDashboard = lazy(() => import("./pages/quarantine-dashboard/index.jsx"));
const InventoryStockDashboard = lazy(() => import("./pages/inventory-stock-dashboard/index.jsx"));
const ProcurementDashboard = lazy(() => import("./pages/procurement-dashboard/index.jsx"));
const ProductionDashboard = lazy(() => import("./pages/production-dashboard/index.jsx"));
// const ReceivingDashboard = lazy(() => import("./pages/qc-receiving-dashboard/index.jsx"));
const OverviewDashboard = lazy(
  () => import("./pages/overview-dashboard/index.jsx"),
);


import Loading from "@/components/Loading";
import createLazyRoute from "@/prefetch/createLazyRoute";
import { RoutePrefetchProvider } from "@/prefetch/RoutePrefetchContext";
import PrintLayout from "./layout/PrintLayout";
import AuthService from "./services/AuthService"; // Import AuthService
const ProductDetails = lazy(() =>
  import("./pages/ecommerce/productDetails").then((module) => ({
    default: module.ProductDetails,
  })),
);

import Vendorledgerindex from "./pages/vendor-ledger/Vendorledgerindex";
// import PrintVendorLedger  from "./pages/vendor-ledger/PrintVendorLedger ";
import InventorySerialForm from "./pages/inventory-serial/InventorySerialForm";


const Cart = lazy(() => import("./pages/ecommerce/cart"));
const Wishlist = lazy(() => import("./pages/ecommerce/wish-list"));
const Orders = lazy(() => import("./pages/ecommerce/orders"));
const OrderDetails = lazy(() => import("./pages/ecommerce/orderDetails"));
const Checkout = lazy(() => import("./pages/ecommerce/checkout"));
const EditProduct = lazy(() => import("./pages/ecommerce/edit-product"));
const Customers = lazy(() => import("./pages/ecommerce/customers"));
const Sellers = lazy(() => import("./pages/ecommerce/sellers"));
const AddProduct = lazy(() => import("./pages/ecommerce/add-product"));
const InvoiceEPage = lazy(() => import("./pages/ecommerce/invoice-ecompage"));
const CompanyIndex = lazy(() => import("./pages/companies/CompanyIndex"));
const SMSIndex = lazy(() => import("./pages/sms/SMSIndex"));
const SectorIndex = lazy(() => import("./pages/sectors/SectorIndex"));
const ShiftsIndex = lazy(() => import("./pages/shifts/ShiftsIndex"));
const DepartmentIndex = lazy(() => import("./pages/departments/DepartmentIndex"));
const DesignationIndex = lazy(() => import("./pages/designation/DesignationIndex"));
const QuantityTypeIndex = lazy(
  () => import("./pages/quantity-type/QuantityTypeIndex"),
);
const HrSettingIndex = lazy(() => import("./pages/hrsetting/HrSettingIndex"));
const EmployeeForm = lazy(() => import("./pages/employees/EmployeeForm"));
const EmployeeUpdate = lazy(() => import("./pages/employees/EmployeeUpdate"));
const PrintEmployees = lazy(() => import("./pages/employees/PrintEmployees"));
const PrintVendorLedger = lazy(() => import("./pages/vendor-ledger/PrintVendorLedger"));

const EmployeeDetails = lazy(
  () => import("./pages/employees/EmployeeDetails"),
);
const PrintEmpDetails = lazy(
  () => import("./pages/employees/PrintEmpDetails"),
);
const UsersIndex = lazy(() => import("./pages/users/UsersIndex"));
const UserDetails = lazy(() => import("./pages/users/UserDetails"));
const PermissionsIndex = lazy(
  () => import("./pages/permissions/PermissionsIndex"),
);
const Roles = lazy(() => import("./pages/roles/RolesIndex"));
const RoleDetails = lazy(() => import("./pages/roles/RoleDetails"));
const RoleUpdate = lazy(() => import("./pages/roles/RoleUpdate"));
const CreateRole = lazy(() => import("./pages/roles/CreateRole"));
const CreateUser = lazy(() => import("./pages/users/CreateUser"));
const UpdateUser = lazy(() => import("./pages/users/UpdateUser"));
const PrintUser = lazy(() => import("./pages/users/PrintUser"));

const UserActivityIndex = lazy(
  () => import("./pages/user-activity/UserActivityIndex"),
);
const PrintUserActivity = lazy(
  () => import("./pages/user-activity/PrintUserActivity"),
);
const LogActivityIndex = lazy(
  () => import("./pages/log-activity/LogActivityIndex"),
);
const PrintLogActivity = lazy(
  () => import("./pages/log-activity/PrintLogActivity"),
);
const DealerIndex = lazy(() => import("./pages/dealers/DealerIndex"));
const PrintDealers = lazy(() => import("./pages/dealers/PrintDealers"));
const DealerForm = lazy(() => import("./pages/dealers/DealerForm"));
const DealerUpdate = lazy(() => import("./pages/dealers/DealerUpdate"));
const DealerDetails = lazy(() => import("./pages/dealers/DealerDetails"));
const PrintDealerDetails = lazy(
  () => import("./pages/dealers/PrintDealerDetails"),
);

const ScmGrid = lazy(() => import("./components/partials/QuickSetting/ScmGrid"));
const ProductIndex = lazy(() => import("./pages/products/ProductIndex"));
const InventorySerialIndex = lazy(() => import("./pages/inventory-serial/InventorySerialIndex"));
const InventorySerialAssign = lazy(() => import("./pages/inventory-serial/InventorySerialAssign"));
const InventoryTransactionIndex = lazy(() => import("./pages/inventory-serial/InventorySerialTransactions"));
const FlockIndex = lazy(() => import("./pages/flock/FlockIndex"));
const ProductForm = lazy(() => import("./pages/products/ProductForm"));
const ProductUpdate = lazy(() => import("./pages/products/ProductUpdate"));
const ProductDetail = lazy(() => import("./pages/products/ProductDetail"));
const PrintProducts = lazy(() => import("./pages/products/PrintProducts"));
// import PrintProductDetails from "./pages/products/PrintProductDetails";
const CategoryIndex = lazy(() => import("./pages/categories/CategoryIndex"));
const PrintCategory = lazy(() => import("./pages/categories/PrintCategory"));
const SubCategoryIndex = lazy(
  () => import("./pages/sub-categories/SubCategoryIndex"),
);
const ChildCategoryIndex = lazy(
  () => import("./pages/child-categories/ChildCategoryIndex"),
);
const UnitIndex = lazy(() => import("./pages/units/UnitIndex"));
const PrintUnit = lazy(() => import("./pages/units/PrintUnit"));
const UomGroupIndex = lazy(() => import("./pages/uom-groups/UomGroupIndex"));
const UomGroupForm = lazy(() => import("./pages/uom-groups/UomGroupForm"));
const BankListIndex = lazy(() => import("./pages/bank-list/BankListIndex"));
const PrintBankList = lazy(() => import("./pages/bank-list/PrintBankList"));
const PaymentTypeIndex = lazy(
  () => import("./pages/payment-type/PaymentTypeIndex"),
);
const ZoneIndex = lazy(() => import("./pages/zone/ZoneIndex"));
const PrintZone = lazy(() => import("./pages/zone/PrintZone"));
const AllChartHeadLedgerIndex = lazy(
  () => import("./pages/all-chart-ledger/AllChartHeadLedgerIndex"),
);
const PrintChartHeadLedger = lazy(
  () => import("./pages/all-chart-ledger/PrintChartHeadLedger"),
);
const BankLedgerIndex = lazy(
  () => import("./pages/bank-ledger/BankLedgerIndex"),
);
const PrintBankLedger = lazy(
  () => import("./pages/bank-ledger/PrintBankLedger"),
);
const BankTransferIndex = lazy(
  () => import("./pages/bank-transfer/BankTransferIndex"),
);
const BankTransferForm = lazy(
  () => import("./pages/bank-transfer/BankTransferForm"),
);
const BankTransferUpdate = lazy(
  () => import("./pages/bank-transfer/BankTransferUpdate"),
);
const PrintBankTransfer = lazy(
  () => import("./pages/bank-transfer/PrintBankTransfer"),
);
const JournalEntryIndex = lazy(
  () => import("./pages/journal-entry/JournalEntryIndex"),
);
const PrintJournalEntry = lazy(
  () => import("./pages/journal-entry/PrintJournalEntry"),
);
const JournalEntryForm = lazy(
  () => import("./pages/journal-entry/JournalEntryForm"),
);
const JournalEntryUpdate = lazy(
  () => import("./pages/journal-entry/JournalEntryUpdate"),
);
const JournalEntryDetails = lazy(
  () => import("./pages/journal-entry/JournalEntryDetails"),
);
const PrintJournalEntryDetails = lazy(
  () => import("./pages/journal-entry/PrintJournalEntryDetails"),
);
const PaymentReceiveIndex = lazy(
  () => import("./pages/pay-receive-info/PaymentReceiveIndex"),
);
const PaymentReceiveUpdate = lazy(
  () => import("./pages/pay-receive-info/PaymentReceiveUpdate"),
);
const PrintPaymentReceive = lazy(
  () => import("./pages/pay-receive-info/PrintPaymentReceive"),
);
const PaymentReceiveForm = lazy(
  () => import("./pages/pay-receive-info/PaymentReceiveForm"),
);
const PaymentReceiveDetails = lazy(
  () => import("./pages/pay-receive-info/PaymentReceiveDetails"),
);
const PrintPaymentReceiveDetails = lazy(
  () => import("./pages/pay-receive-info/PrintPaymentReceiveDetails"),
);
const AccountClassIndex = lazy(
  () => import("./pages/acc-class/AccountClassIndex"),
);
const AccountGroupIndex = lazy(
  () => import("./pages/acc-group/AccountGroupIndex"),
);
const AccountSubGroupIndex = lazy(
  () => import("./pages/acc-sub-group/AccountSubGroupIndex"),
);
const AccountLedgerNameIndex = lazy(
  () => import("./pages/acc-ledger/AccountLedgerNameIndex"),
);
const PrintAccountLedgerName = lazy(
  () => import("./pages/acc-ledger/PrintAccountLedgerName"),
);
const PaymentPayableIndex = lazy(
  () => import("./pages/pay-payable-info/PaymentPayableIndex"),
);
const PrintPayablePayment = lazy(
  () => import("./pages/pay-payable-info/PrintPayablePayment"),
);
const PaymentPayableForm = lazy(
  () => import("./pages/pay-payable-info/PaymentPayableForm"),
);
const PaymentPayableUpdate = lazy(
  () => import("./pages/pay-payable-info/PaymentPayableUpdate"),
);
const PaymentPayableDetails = lazy(
  () => import("./pages/pay-payable-info/PaymentPayableDetails"),
);
const PrintPaymentPayableDetails = lazy(
  () => import("./pages/pay-payable-info/PrintPaymentPayableDetails"),
);
const PaymentReceiveReport = lazy(
  () => import("./pages/pr-report/PaymentReceiveReport"),
);
const PrintPaymentReceiveReport = lazy(
  () => import("./pages/pr-report/PrintPaymentReceiveReport"),
);
const PrintRoleDetails = lazy(() => import("./pages/roles/PrintRoleDetails"));
const EmpSalesGroupIndex = lazy(
  () => import("./pages/emp-sales-group/EmpSalesGroupIndex"),
);
const VendorIndex = lazy(() => import("./pages/vendors/VendorIndex"));
const VendorDetails = lazy(() => import("./pages/vendors/VendorDetails"));
const ViewPrint = lazy(() => import("./pages/vendors/ViewPrint"));
const VendorPrint = lazy(() => import("./pages/vendors/VendorPrint"));
const CreateVendor = lazy(() => import("./pages/vendors/CreateVendor"));
// const UpdateVendor = lazy(() => import("./pages/vendors/UpdateVendor"));

// // Tax Rules

const TaxIndex = lazy(() => import("./pages/tax-rules/TaxIndex"));
const TaxDetails = lazy(() => import("./pages/tax-rules/TaxDetails"));
const CreateTax = lazy(() => import("./pages/tax-rules/CreateTax"));
const UpdateTax = lazy(() => import("./pages/tax-rules/UpdateTax"));
const TaxViewPrints = lazy(() => import("./pages/tax-rules/TaxViewPrints"));
const TaxPrint = lazy(() => import("./pages/tax-rules/TaxPrint"));


// Fright Rules

const FrightIndex = lazy(() => import("./pages/fright-rules/FrightIndex"));
const FrightDetails = lazy(() => import("./pages/fright-rules/FrightDetails"));
const CreateFright = lazy(() => import("./pages/fright-rules/CreateFright"));
const UpdateFright = lazy(() => import("./pages/fright-rules/UpdateFright"));
const FrightViewPrints = lazy(
  () => import("./pages/fright-rules/FrightViewPrints"),
);
const FrightPrint = lazy(() => import("./pages/fright-rules/FrightPrint"));


// Fright Rules

const QcParaIndex = lazy(() => import("./pages/qc-para/QcParaIndex"));
const QcParaDetails = lazy(() => import("./pages/qc-para/QcParaDetails"));
const CreateQcPara = lazy(() => import("./pages/qc-para/CreateQcPara"));
const UpdateQcPara = lazy(() => import("./pages/qc-para/UpdateQcPara"));
const QcParaViewPrints = lazy(() => import("./pages/qc-para/QcParaViewPrints"));
const QcParaPrint = lazy(() => import("./pages/qc-para/QcParaPrint"));


// debit-notes

const DebitNotesIndex = lazy(() => import("./pages/debit-notes/DebitNotesIndex"));
const DebitNotesDetails = lazy(
  () => import("./pages/debit-notes/DebitNotesDetails"),
);
const CreateDebitNotes = lazy(
  () => import("./pages/debit-notes/CreateDebitNotes"),
);
const UpdateDebitNotes = lazy(
  () => import("./pages/debit-notes/UpdateDebitNotes"),
);
const DebitNotesViewPrints = lazy(
  () => import("./pages/debit-notes/DebitNotesViewPrints"),
);
const DebitNotesPrint = lazy(() => import("./pages/debit-notes/DebitNotesPrint"));


// credit-notes

const CreditNotesIndex = lazy(
  () => import("./pages/credit-notes/CreditNotesIndex"),
);
const CreditNotesDetails = lazy(
  () => import("./pages/credit-notes/CreditNotesDetails"),
);
const CreateCreditNotes = lazy(
  () => import("./pages/credit-notes/CreateCreditNotes"),
);
const UpdateCreditNotes = lazy(
  () => import("./pages/credit-notes/UpdateCreditNotes"),
);
const CreditNotesViewPrints = lazy(
  () => import("./pages/credit-notes/CreditNotesViewPrints"),
);
const CreditNotesPrint = lazy(
  () => import("./pages/credit-notes/CreditNotesPrint"),
);


// Inventory

const InventoryIndex = lazy(() => import("./pages/inventory/InventoryIndex"));
const InventoryDetails = lazy(
  () => import("./pages/inventory/InventoryDetails"),
);
const CreateInventory = lazy(
  () => import("./pages/inventory/CreateInventory"),
);
const UpdateInventory = lazy(
  () => import("./pages/inventory/UpdateInventory"),
);
const InventoryViewPrints = lazy(
  () => import("./pages/inventory/InventoryViewPrints"),
);
const InventoryPrint = lazy(() => import("./pages/inventory/InventoryPrint"));


//Brand
const BrandIndex = lazy(() => import("./pages/brand/BrandIndex"));
const AccountSettingsPage = lazy(
  () => import("./pages/settings/AccountSettingsPage"),
);
const SalesSettingsPage = lazy(
  () => import("./pages/settings/SalesSettingsPage"),
);
const StockAlertConfigurationIndex = lazy(
  () => import("./pages/stock-alert-configuration/StockAlertConfigurationIndex"),
);
const StockAlertConfigurationForm = lazy(
  () => import("./pages/stock-alert-configuration/StockAlertConfigurationForm"),
);

// ─── SCM Imports ─────────────────────────────────────────────────
// const DashboardHubPage = lazy(() => import("./features/dashboard-hub/DashboardHubPage"));




const ScmApprovalInbox = lazy(
  () => import("./pages/approvals/ScmApprovalInbox"),
);
const ProductRequestIndex = lazy(
  () => import("./pages/product-request/ProductRequestIndex"),
);
const ProductRequestDetails = lazy(
  () => import("./pages/product-request/ProductRequestDetails"),
);
const ProductRequestForm = lazy(
  () => import("./pages/product-request/ProductRequestForm"),
);
const PurchaseRequisitionIndex = lazy(
  () => import("./pages/purchase-requisition/PurchaseRequisitionIndex"),
);
const PurchaseRequisitionDetails = lazy(
  () => import("./pages/purchase-requisition/PurchaseRequisitionDetails"),
);
const PurchaseRequisitionCreate = lazy(
  () => import("./pages/purchase-requisition/PurchaseRequisitionCreate"),
);
const PurchaseRequisitionForm = lazy(
  () => import("./pages/purchase-requisition/PurchaseRequisitionForm"),
);
const PurchaseRequisitionUpdate = lazy(
  () => import("./pages/purchase-requisition/PurchaseRequisitionUpdate"),
);
const RfqIndex = lazy(() => import("./pages/rfq/RfqIndex"));
const RfqDetails = lazy(() => import("./pages/rfq/RfqDetails"));
const RfqForm = lazy(() => import("./pages/rfq/RfqForm"));
const QuotationIndex = lazy(() => import("./pages/quotation/QuotationIndex"));
const QuotationForm = lazy(() => import("./pages/quotation/QuotationForm"));
const VendorQuotationPortal = lazy(
  () => import("./pages/quotation/VendorQuotationPortal"),
);
const QuotationDetails = lazy(
  () => import("./pages/quotation/QuotationDetails"),
);
const QuotationCompare = lazy(
  () => import("./pages/quotation/QuotationCompare"),
);
const ManualQuotationIndex = lazy(() => import("./pages/quotation/ManualQuotationIndex"));
const ManualQuotationForm = lazy(() => import("./pages/quotation/ManualQuotationForm"));
const PurchaseOrderIndex = createLazyRoute(
  () => import("./pages/purchase-order/PurchaseOrderIndex"),
);
const PurchaseOrderDetails = createLazyRoute(
  () => import("./pages/purchase-order/PurchaseOrderDetails"),
);
const PurchaseOrderForm = lazy(
  () => import("./pages/purchase-order/PurchaseOrderForm"),
);
const GrnIndex = lazy(() => import("./pages/grn/GrnIndex"));
const GrnDetails = lazy(() => import("./pages/grn/GrnDetails"));
const GrnForm = lazy(() => import("./pages/grn/GrnForm"));
const SupplierInvoiceIndex = lazy(
  () => import("./pages/supplier-invoice/SupplierInvoiceIndex"),
);
const SupplierInvoiceDetails = lazy(
  () => import("./pages/supplier-invoice/SupplierInvoiceDetails"),
);
const SupplierInvoiceForm = lazy(
  () => import("./pages/supplier-invoice/SupplierInvoiceForm"),
);
const QcInspectionIndex = lazy(
  () => import("./pages/qc-inspection/QcInspectionIndex"),
);
const QcFailedItemsIndex = lazy(
  () => import("./pages/qc-failed-item/QcFailedItemsIndex"),
);
const QcInspectionDetails = lazy(
  () => import("./pages/qc-inspection/QcInspectionDetails"),
);
const QcInspectionForm = lazy(
  () => import("./pages/qc-inspection/QcInspectionForm"),
);
const QcDepartmentHub = lazy(
  () => import("./pages/qc-department/QcDepartmentHub"),
);
const QcDepartmentDetails = lazy(
  () => import("./pages/qc-department/QcDepartmentDetails"),
);
const QcDepartmentManage = lazy(
  () => import("./pages/qc-department/QcDepartmentManage"),
);
const CurrentStockIndex = lazy(
  () => import("./pages/stock/CurrentStockIndex"),
);
const StockAdjustmentPage = lazy(
  () => import("./pages/stock-adjustment/StockAdjustmentPage"),
);
const StockAdjustIndex = lazy(
  () => import("./pages/stock-adjustment/StockAdjustIndex"),
);
const SectorStockIndex = lazy(
  () => import("./pages/sector-stock/SectorStockIndex"),
);
const UserStockIndex = lazy(
  () => import("./pages/user-stock/UserStockIndex"),
);
const UserStockForm = lazy(
  () => import("./pages/user-stock/UserStockForm"),
);
const UserStockDetails = lazy(
  () => import("./pages/user-stock/UserStockDetails"),
);
const UsedStockDetailsIndex = lazy(
  () => import("./pages/used-stock-details/UsedStockDetailsIndex"),
);
const VehicleStockIndex = lazy(
  () => import("./pages/vehicle-stock/VehicleStockIndex"),
);
const VehicleStockForm = lazy(
  () => import("./pages/vehicle-stock/VehicleStockForm"),
);
const VehicleIndex = lazy(() => import("./pages/vehicles/VehicleIndex"));
const VehicleForm = lazy(() => import("./pages/vehicles/VehicleForm"));
const StockLedger = lazy(() => import("./pages/stock/StockLedger"));
const StockInsights = lazy(() => import("./pages/stock/StockInsights"));
const ProductSerialIndex = lazy(
  () => import("./pages/stock/ProductSerialIndex"),
);
const StockAlerts = lazy(() => import("./pages/stock/StockAlerts"));
const StockValuation = lazy(() => import("./pages/stock/StockValuation"));
const StockReservations = lazy(
  () => import("./pages/stock/StockReservations"),
);
const StockReservationsDetails = lazy(
  () => import("./pages/stock/StockReservationsDetails"),
);

const StockTransferIndex = lazy(
  () => import("./pages/stock-transfer/StockTransferIndex"),
);
const StockTransferDetails = lazy(
  () => import("./pages/stock-transfer/StockTransferDetails"),
);
const StockTransferForm = lazy(
  () => import("./pages/stock-transfer/StockTransferForm"),
);

const StockReceiveIndex = lazy(
  () => import("./pages/stock-receive/StockReceiveIndex"),
);
const StockReceiveDetails = lazy(
  () => import("./pages/stock-receive/StockReceiveDetails"),
);
const StockReceiveForm = lazy(
  () => import("./pages/stock-receive/StockReceiveForm"),
);

const StockIssueIndex = lazy(
  () => import("./pages/stock-issue/StockIssueIndex"),
);
const StockIssueDetails = lazy(
  () => import("./pages/stock-issue/StockIssueDetails"),
);
const StockIssueForm = lazy(() => import("./pages/stock-issue/StockIssueForm"));
const MaterialReturnIndex = lazy(
  () => import("./pages/material-return/MaterialReturnIndex"),
);
const MaterialReturnDetails = lazy(
  () => import("./pages/material-return/MaterialReturnDetails"),
);
const MaterialReturnForm = lazy(
  () => import("./pages/material-return/MaterialReturnForm"),
);
const WastageIndex = lazy(() => import("./pages/wastage/WastageIndex"));
const WastageDetails = lazy(() => import("./pages/wastage/WastageDetails"));
const WastageForm = lazy(() => import("./pages/wastage/WastageForm"));
const QuarantineInfo = lazy(
  () => import("./pages/quarantine-info/QuarantineDisposition"),
);
const QuarantineJustificationReport = lazy(
  () => import("./pages/quarantine-info/QuarantineJustificationReport"),
);
const QuarantineIndex = lazy(
  () => import("./pages/quarantine/QuarantineIndex"),
);
const QuarantineDetails = lazy(
  () => import("./pages/quarantine/QuarantineDetails"),
);
const QuarantineForm = lazy(() => import("./pages/quarantine/QuarantineForm"));
const RepairOrderIndex = lazy(
  () => import("./pages/repair-order/RepairOrderIndex"),
);
const RepairOrderDetails = lazy(
  () => import("./pages/repair-order/RepairOrderDetails"),
);
const RepairOrderForm = lazy(
  () => import("./pages/repair-order/RepairOrderForm"),
);
const ScrapSaleIndex = lazy(
  () => import("./pages/scrap-sale/ScrapSaleIndex"),
);
const ScrapSaleDetails = lazy(
  () => import("./pages/scrap-sale/ScrapSaleDetails"),
);
const ScrapSaleForm = lazy(() => import("./pages/scrap-sale/ScrapSaleForm"));
const VendorReturnIndex = lazy(
  () => import("./pages/vendor-return/VendorReturnIndex"),
);
const VendorReturnDetails = lazy(
  () => import("./pages/vendor-return/VendorReturnDetails"),
);
const VendorReturnForm = lazy(
  () => import("./pages/vendor-return/VendorReturnForm"),
);
const WarrantyClaimIndex = lazy(
  () => import("./pages/warranty-claim/WarrantyClaimIndex"),
);
const WarrantyClaimDetails = lazy(
  () => import("./pages/warranty-claim/WarrantyClaimDetails"),
);
const WarrantyClaimForm = lazy(
  () => import("./pages/warranty-claim/WarrantyClaimForm"),
);
const WarrantyIndex = lazy(() => import("./pages/warranty/WarrantyIndex"));
const WarrantyDetails = lazy(() => import("./pages/warranty/WarrantyDetails"));
const WarrantyForm = lazy(() => import("./pages/warranty/WarrantyForm"));
const DisposalIndex = lazy(() => import("./pages/disposal/DisposalIndex"));
const DisposalDetails = lazy(() => import("./pages/disposal/DisposalDetails"));
const DisposalForm = lazy(() => import("./pages/disposal/DisposalForm"));
const BomIndex = lazy(() => import("./pages/bom/BomIndex"));
const BomDetails = lazy(() => import("./pages/bom/BomDetails"));
const BomForm = lazy(() => import("./pages/bom/BomForm"));
const BomFeedIndex = lazy(() => import("./pages/bom/FeedBomIndex"));
const BomFeedDetails = lazy(() => import("./pages/bom/FeedBomDetails"));
const BomFeedForm = lazy(() => import("./pages/bom/FeedBomForm"));
const WorkOrderIndex = lazy(() => import("./pages/work-order/WorkOrderIndex"));
const WorkOrderDetails = lazy(
  () => import("./pages/work-order/WorkOrderDetails"),
);
const WorkOrderForm = lazy(() => import("./pages/work-order/WorkOrderForm"));
const WorkOrderExecution = lazy(
  () => import("./pages/work-order/WorkOrderExecution"),
);
const ProductionOutputIndex = lazy(
  () => import("./pages/production-output/ProductionOutputIndex"),
);
const ProductionOutputForm = lazy(
  () => import("./pages/production-output/ProductionOutputForm"),
);
const ProductionOutputDetails = lazy(
  () => import("./pages/production-output/ProductionOutputDetails"),
);
const CycleCountIndex = lazy(
  () => import("./pages/cycle-count/CycleCountIndex"),
);
const CycleCountDetails = lazy(
  () => import("./pages/cycle-count/CycleCountDetails"),
);
const CycleCountPlanForm = lazy(
  () => import("./pages/cycle-count/CycleCountPlanForm"),
);
const CycleCountExecution = lazy(
  () => import("./pages/cycle-count/CycleCountExecution"),
);
const VarianceApproval = lazy(
  () => import("./pages/cycle-count/VarianceApproval"),
);
const PayableQueueIndex = lazy(
  () => import("./pages/payable-queue/PayableQueueIndex"),
);
const ScmOperationsGuide = lazy(
  () => import("./pages/scm-operations-guide/ScmOperationsGuide"),
);
const VendorScorecardIndex = lazy(
  () => import("./pages/vendor-scorecards/VendorScorecardIndex"),
);
const PrintPaymentType = lazy(
  () => import("./pages/payment-type/PrintPaymentType"),
);
const PrintQuantityType = lazy(
  () => import("./pages/quantity-type/PrintQuantityType"),
);

// // Multi Dashboard


// Reports
const Reports = lazy(() => import("./pages/reports/Index.jsx"));
const ProcurementReports = lazy(() => import("./pages/reports/procurement-reports/Index.jsx"));
const ProductCountReport = lazy(() => import("./pages/reports/product/ProductCountReport.jsx"));
const QcReceivingReports = lazy(() => import("./pages/reports/qc-receving-reports/Index.jsx"));
const VendorPerformanceReports = lazy(() => import("./pages/reports/vendor-performance-reports/Index.jsx"));
const ProductionReports = lazy(() => import("./pages/reports/production-reports/Index.jsx"));
const PurchaseReports = lazy(() => import("./pages/reports/purchase-reports/Index.jsx"));
const InvoicePayableReports = lazy(
  () => import("./pages/reports/invoice-payable-reports/Index.jsx"),
);
const ProcurementAuditReports = lazy(() => import("./pages/reports/audit-reports/procurement-audit/Index.jsx"));
const ProductionReportCharts = lazy(() => import("./pages/reports/production-reports-charts/Index.jsx"));
const FinancialAuditReports = lazy(() => import("./pages/reports/financial-audit-reports/Index.jsx"));
const InventoryAuditReports = lazy(() => import("./pages/reports/inventory-audit-reports/Index.jsx"));
const MaterialsReports = lazy(() => import("./pages/reports/material-reports/Index.jsx"));
const TransferReceiveReport = lazy(() => import("./pages/reports/transfer-receive/Index.jsx"));

function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const authService = useMemo(() => new AuthService(), []);
  const publicAuthPaths = useMemo(() => new Set([
    "/",
    "/login2",
    "/login3",
    "/register",
    "/register/register2",
    "/register/register3",
    "/register2",
    "/register3",
    "/forgot-password",
    "/forgot-password2",
    "/forgot-password3",
    "/lock-screen",
    "/lock-screen2",
    "/lock-screen3",
  ]), []);
  const isPublicRoute = publicAuthPaths.has(location.pathname)
    || location.pathname.startsWith("/vendor-quotation-portal/");

  // Token expiration check on app load and on an expiry-aware schedule.
  useEffect(() => {
    if (isPublicRoute) {
      return undefined;
    }

    let timeoutId;

    const scheduleTokenCheck = () => {
      const monitorState = authService.getTokenMonitorState();

      if (!monitorState.isValid) {
        // Token is invalid or expired, redirect to login
        navigate("/");
        return;
      }

      timeoutId = window.setTimeout(scheduleTokenCheck, monitorState.nextCheckInMs);
    };

    const handleVisibilityRefresh = () => {
      if (document.hidden) {
        return;
      }

      window.clearTimeout(timeoutId);
      scheduleTokenCheck();
    };

    scheduleTokenCheck();

    window.addEventListener("focus", handleVisibilityRefresh);
    document.addEventListener("visibilitychange", handleVisibilityRefresh);

    return () => {
      window.clearTimeout(timeoutId);
      window.removeEventListener("focus", handleVisibilityRefresh);
      document.removeEventListener("visibilitychange", handleVisibilityRefresh);
    };
  }, [authService, isPublicRoute, navigate]);

  return (
    <main className="App hide-for-print relative">
      <RoutePrefetchProvider>
        <GlobalDataProvider>
          <Routes>
            <Route
              path="/"
              element={
                <Suspense fallback={<Loading />}>
                  <RequireGuest>
                    <AuthLayout />
                  </RequireGuest>
                </Suspense>
              }
            >
              <Route index element={<Login />} />
              <Route path="login2" element={<Login2 />} />
              <Route path="login3" element={<Login3 />} />
              <Route path="register" element={<Register />} />
              <Route path="register/register2" element={<Register2 />} />
              <Route path="register/register3" element={<Register3 />} />
              <Route path="register2" element={<Register2 />} />
              <Route path="register3" element={<Register3 />} />
              <Route path="forgot-password" element={<ForgotPass />} />
              <Route path="forgot-password2" element={<ForgotPass2 />} />
              <Route path="forgot-password3" element={<ForgotPass3 />} />
              <Route path="lock-screen" element={<LockScreen />} />
              <Route path="lock-screen2" element={<LockScreen2 />} />
              <Route path="lock-screen3" element={<LockScreen3 />} />
            </Route>
            <Route
              path="/vendor-quotation-portal/:token"
              element={
                <Suspense fallback={<Loading />}>
                  <VendorQuotationPortal />
                </Suspense>
              }
            />
            <Route
              path="/_print/*"
              element={
                <Suspense fallback={<Loading />}>
                  <PrintLayout />
                </Suspense>
              }
            >
              <Route path="employees" element={<PrintEmployees />} />
              <Route path="empd/:id" element={<PrintEmpDetails />} />
              <Route path="dealers-print" element={<PrintDealers />} />
              <Route
                path="dealer-d-print/:id"
                element={<PrintDealerDetails />}
              />
              <Route path="products-print" element={<PrintProducts />} />
              <Route path="category-print" element={<PrintCategory />} />
              <Route path="units-print" element={<PrintUnit />} />
              <Route path="p-types-print" element={<PrintPaymentType />} />
              <Route path="q-types-print" element={<PrintQuantityType />} />
              <Route path="banklp" element={<PrintBankList />} />
              <Route path="zone-print" element={<PrintZone />} />
              <Route path="userprint" element={<PrintUser />} />
              <Route
                path="chart-ledger-print"
                element={<PrintChartHeadLedger />}
              />
              <Route path="bank-ledger-print" element={<PrintBankLedger />} />
              <Route
                path="bank-transfer-print"
                element={<PrintBankTransfer />}
              />
              <Route path="j-entry-print" element={<PrintJournalEntry />} />
              <Route path="pr-info-print" element={<PrintPaymentReceive />} />
              <Route path="pp-info-print" element={<PrintPayablePayment />} />
              <Route
                path="acc-ledger-print"
                element={<PrintAccountLedgerName />}
              />
              <Route path="useraprint" element={<PrintUserActivity />} />
              <Route path="logaprint" element={<PrintLogActivity />} />
              <Route
                path="pay-rec-d-print/:id"
                element={<PrintPaymentReceiveDetails />}
              />
              <Route
                path="pay-payable-d-print/:id"
                element={<PrintPaymentPayableDetails />}
              />
              <Route
                path="j-entry-d-print/:id"
                element={<PrintJournalEntryDetails />}
              />
              <Route
                path="pr-report-print"
                element={<PrintPaymentReceiveReport />}
              />
              <Route
                path="roledetailsprint/:id"
                element={<PrintRoleDetails />}
              />
              <Route
                path="vendor-ledger-print"
                element={<PrintVendorLedger />}
              />
            </Route>

            <Route
              element={
                <Suspense fallback={<Loading />}>
                  <RequireAuth>
                    <NotificationProvider>
                      <Layout />
                    </NotificationProvider>
                  </RequireAuth>
                </Suspense>
              }
            >
              {/* <Route path="dashboard" element={<Dashboard />} /> */}
              {/* Multi Dashbord  */}
              {/* <Route path="accounts-dashboard" element={<InventoryAccountDashboard />} /> */}
              <Route
                path="quarantine-dashboard"
                element={<QuarantineDashboard />}
              />
              <Route
                path="overview-dashboard"
                element={<OverviewDashboard />}
              />
              <Route
                path="inventory-stock-dashboard"
                element={<InventoryStockDashboard />}
              />

              <Route
                path="procurement-dashboard"
                element={<ProcurementDashboard />}
              />
              <Route
                path="production-dashboard"
                element={<ProductionDashboard />}
              />
              {/* <Route path="qc-receiving-dashboard" element={<ReceivingDashboard />} /> */}

              {/* <Route path="dashboard" element={<Navigate to="/dashboard-hub" replace />} /> */}
              <Route path="dashboard-hub" element={<DashboardHubPage />} />
              <Route
                path="account-dashboard"
                element={<Navigate to="/dashboard-hub?tab=accounts" replace />}
              />
              {/* App pages */}
              <Route path="todo" element={<TodoPage />} />
              <Route path="email" element={<EmailPage />} />
              <Route path="chat" element={<ChatPage />} />
              <Route path="projects" element={<ProjectPostPage />} />
              <Route path={"projects/:id"} element={<ProjectDetailsPage />} />
              <Route path="project-details" element={<ProjectDetailsPage />} />
              <Route path="kanban" element={<KanbanPage />} />
              <Route path="calender" element={<CalenderPage />} />
              {/* Components pages */}
              <Route path="button" element={<Button />} />
              <Route path="dropdown" element={<Dropdown />} />
              <Route path="badges" element={<Badges />} />
              <Route path="colors" element={<Colors />} />
              <Route path="typography" element={<Typography />} />
              <Route path="alert" element={<Alert />} />
              <Route path="progress-bar" element={<Progressbar />} />
              <Route path="card" element={<Card />} />
              <Route path="image" element={<Image />} />
              <Route path="Placeholder" element={<Placeholder />} />
              <Route path="tooltip-popover" element={<Tooltip />} />
              <Route path="modal" element={<Modal />} />
              <Route path="carousel" element={<Carousel />} />
              <Route path="Paginations" element={<Pagination />} />
              <Route path="tab-accordion" element={<TabsAc />} />
              <Route path="video" element={<Video />} />
              <Route path="input" element={<InputPage />} />
              <Route path="textarea" element={<TextareaPage />} />
              <Route path="checkbox" element={<CheckboxPage />} />
              <Route path="radio-button" element={<RadioPage />} />
              <Route path="switch" element={<SwitchPage />} />
              <Route path="input-group" element={<InputGroupPage />} />
              <Route path="input-layout" element={<InputlayoutPage />} />
              <Route path="input-mask" element={<InputMask />} />
              <Route path="form-validation" element={<FormValidation />} />
              <Route path="file-input" element={<FileInput />} />
              <Route path="form-repeater" element={<FormRepeater />} />
              <Route path="form-wizard" element={<FormWizard />} />
              <Route path="select" element={<SelectPage />} />
              <Route path="date-time-picker" element={<Flatpicker />} />
              <Route path="appex-chart" element={<AppexChartPage />} />
              <Route path="chartjs" element={<ChartJs />} />
              <Route path="recharts" element={<Recharts />} />
              <Route path="map" element={<MapPage />} />
              <Route path="table-basic" element={<BasicTablePage />} />
              <Route path="react-table" element={<TanstackTable />} />
              <Route path="table-advanced" element={<TanstackTable />} />
              <Route path="invoice" element={<InvoicePage />} />
              <Route path="invoice-add" element={<InvoiceAddPage />} />
              <Route path="invoice-preview" element={<InvoicePreviewPage />} />
              <Route path="invoice-edit" element={<InvoiceEditPage />} />
              <Route path="pricing" element={<PricingPage />} />
              <Route path="blank-page" element={<BlankPage />} />
              <Route path="blog" element={<BlogPage />} />
              <Route path="blog-details" element={<BlogDetailsPage />} />
              <Route path="faq" element={<FaqPage />} />
              <Route path="settings" element={<Settings />} />
              <Route path="profile" element={<Profile />} />
              <Route path="basic" element={<BasicWidget />} />
              <Route path="statistic" element={<StatisticWidget />} />
              <Route path="icons" element={<IconPage />} />
              <Route path="notifications" element={<NotificationPage />} />
              <Route path="notifications/rules" element={<PcnsRulesPage />} />
              <Route path="changelog" element={<ChangelogPage />} />
              <Route path="products" element={<EcommercePage />} />
              <Route path="products/:id" element={<ProductDetails />} />
              <Route path="cart" element={<Cart />} />
              <Route path="wishlist" element={<Wishlist />} />
              <Route path="orders" element={<Orders />} />
              <Route path="order-details" element={<OrderDetails />} />
              <Route path="checkout" element={<Checkout />} />
              <Route path="add-product" element={<AddProduct />} />
              <Route path="edit-product" element={<EditProduct />} />
              <Route path="customers" element={<Customers />} />
              <Route path="sellers" element={<Sellers />} />
              <Route path="invoice-ecommerce" element={<InvoiceEPage />} />
              {/* SCM Acounts pages */}
              <Route path="companies" element={<CompanyIndex />} />
              <Route path="sms" element={<SMSIndex />} />
              <Route path="sectors" element={<SectorIndex />} />
              <Route path="shifts" element={<ShiftsIndex />} />
              <Route path="departments" element={<DepartmentIndex />} />
              <Route path="designations" element={<DesignationIndex />} />
              <Route path="q-types" element={<QuantityTypeIndex />} />
              <Route path="employees" element={<EmployeesIndex />} />
              <Route path="employee-create" element={<EmployeeForm />} />
              <Route path="update-employee/:id" element={<EmployeeUpdate />} />
              <Route
                path="employee-details/:id"
                element={<EmployeeDetails />}
              />
              <Route path="dealers" element={<DealerIndex />} />
              <Route path="dealer-create" element={<DealerForm />} />
              <Route path="update-dealer/:id" element={<DealerUpdate />} />
              <Route path="dealer-details/:id" element={<DealerDetails />} />
              <Route path="products-search" element={<ScmGrid />} />
              <Route path="products-index" element={<ProductIndex />} />
              <Route path="product-create-form" element={<ProductForm />} />
              <Route path="update-product/:id" element={<ProductUpdate />} />
              <Route path="product-details/:id" element={<ProductDetail />} />
              <Route
                path="inventory-serials"
                element={<InventorySerialIndex />}
              />
              <Route
                path="inventory-serial-transactions"
                element={<InventoryTransactionIndex />}
              />
              <Route
                path="inventory-serial-create"
                element={<InventorySerialAssign />}
              />
              <Route
                path="inventory-serial-update/:id"
                element={<InventorySerialForm />}
              />
              {/* <Route path="update-inventory-serial/:id" element={<ProductUpdate />} />
            <Route path="inventory-serial-details/:id" element={<ProductDetail />} /> */}
              <Route path="categories" element={<CategoryIndex />} />
              <Route path="sub-categories" element={<SubCategoryIndex />} />
              <Route path="child-categories" element={<ChildCategoryIndex />} />
              <Route path="brands" element={<BrandIndex />} />
              <Route path="units" element={<UnitIndex />} />
              <Route path="uom-groups" element={<UomGroupIndex />} />
              <Route path="uom-group-create" element={<UomGroupForm />} />
              <Route path="uom-group-update/:id" element={<UomGroupForm />} />
              <Route path="permissions" element={<PermissionsIndex />} />
              <Route path="roles" element={<Roles />} />
              <Route path="roles/:id" element={<RoleDetails />} />
              <Route path="update-role/:id" element={<RoleUpdate />} />
              <Route path="create-role" element={<CreateRole />} />
              <Route path="users" element={<UsersIndex />} />
              <Route path="user-details/:id" element={<UserDetails />} />
              <Route path="create-user" element={<CreateUser />} />
              <Route path="update-user/:id" element={<UpdateUser />} />
              <Route path="user-activity" element={<UserActivityIndex />} />
              <Route path="log-activity" element={<LogActivityIndex />} />
              <Route path="bank-lists" element={<BankListIndex />} />
              <Route path="p-types" element={<PaymentTypeIndex />} />
              <Route
                path="payment-receive-reports"
                element={<PaymentReceiveReport />}
              />

              {/* Vendors route */}
              <Route path="vendors" element={<VendorIndex />} />
              <Route path="vendor-details/:id" element={<VendorDetails />} />
              <Route path="vendor-prints/:id" element={<ViewPrint />} />
              <Route path="vendors-print" element={<VendorPrint />} />
              <Route path="create-vendors" element={<CreateVendor />} />
              <Route path="update-vendor/:id" element={<CreateVendor />} />
              {/* <Route path="vendor-update/:id" element={<UpdateVendor />} /> */}

              {/* Vendor Ledger */}

              <Route path="vendor-ledgers" element={<Vendorledgerindex />} />

              {/* Legacy masters retired after the sector-centric migration. */}
              <Route
                path="cost-centers"
                element={<Navigate to="/sectors" replace />}
              />
              <Route
                path="create-costs"
                element={<Navigate to="/sectors" replace />}
              />
              <Route
                path="update-costs"
                element={<Navigate to="/sectors" replace />}
              />
              <Route
                path="cost-details/:id"
                element={<Navigate to="/sectors" replace />}
              />
              <Route
                path="cost-prints/:id"
                element={<Navigate to="/sectors" replace />}
              />
              <Route
                path="cost-print"
                element={<Navigate to="/sectors" replace />}
              />
              <Route path="sbus" element={<Navigate to="/sectors" replace />} />
              <Route
                path="create-Sbus"
                element={<Navigate to="/sectors" replace />}
              />
              <Route
                path="update-Sbus"
                element={<Navigate to="/sectors" replace />}
              />
              <Route
                path="sbu-details/:id"
                element={<Navigate to="/sectors" replace />}
              />
              <Route
                path="sbu-prints/:id"
                element={<Navigate to="/sectors" replace />}
              />
              <Route
                path="sbu-print"
                element={<Navigate to="/sectors" replace />}
              />

              {/* Tax Rules */}
              <Route path="tax-rules" element={<TaxIndex />} />
              <Route
                path="tax"
                element={<Navigate to="/tax-rules" replace />}
              />
              <Route path="create-tax" element={<CreateTax />} />
              <Route path="update-tax" element={<UpdateTax />} />
              <Route path="tax-details/:id" element={<TaxDetails />} />
              <Route path="tax-prints/:id" element={<TaxViewPrints />} />
              <Route path="tax-print" element={<TaxPrint />} />

              {/* Fright Rules */}
              <Route path="fright-rules" element={<FrightIndex />} />
              <Route path="create-fright" element={<CreateFright />} />
              <Route path="update-fright" element={<UpdateFright />} />
              <Route path="fright-details/:id" element={<FrightDetails />} />
              <Route path="fright-prints/:id" element={<FrightViewPrints />} />
              <Route path="fright-print" element={<FrightPrint />} />

              {/* QC Parameters */}
              <Route path="qc-para" element={<QcParaIndex />} />
              <Route path="create-qcpara" element={<CreateQcPara />} />
              <Route path="update-qcpara" element={<UpdateQcPara />} />
              <Route path="qcpara-details/:id" element={<QcParaDetails />} />
              <Route path="qcpara-prints/:id" element={<QcParaViewPrints />} />
              <Route path="qcpara-print" element={<QcParaPrint />} />

              {/* Debit Notes*/}
              <Route path="debit-notes" element={<DebitNotesIndex />} />
              <Route path="create-debit" element={<CreateDebitNotes />} />
              <Route path="update-debit" element={<UpdateDebitNotes />} />
              <Route path="debit-details/:id" element={<DebitNotesDetails />} />
              <Route
                path="debit-prints/:id"
                element={<DebitNotesViewPrints />}
              />
              <Route path="debit-print" element={<DebitNotesPrint />} />

              {/* Credit Notes */}
              <Route path="credit-notes" element={<CreditNotesIndex />} />
              <Route path="create-credit" element={<CreateCreditNotes />} />
              <Route path="update-credit" element={<UpdateCreditNotes />} />
              <Route
                path="credit-details/:id"
                element={<CreditNotesDetails />}
              />
              <Route
                path="credit-prints/:id"
                element={<CreditNotesViewPrints />}
              />
              <Route path="credit-print" element={<CreditNotesPrint />} />

              {/* Inventory */}
              <Route path="inventories" element={<InventoryIndex />} />
              <Route path="create-inventories" element={<CreateInventory />} />
              <Route path="update-inventories" element={<UpdateInventory />} />
              <Route
                path="inventory-details/:id"
                element={<InventoryDetails />}
              />
              <Route
                path="inventory-prints/:id"
                element={<InventoryViewPrints />}
              />
              <Route path="inventory-print" element={<InventoryPrint />} />

              {/* zone route end here  */}
              <Route path="zones" element={<ZoneIndex />} />
              <Route
                path="all-chart-ledgers"
                element={<AllChartHeadLedgerIndex />}
              />
              <Route path="b-ledgers" element={<BankLedgerIndex />} />
              <Route path="bt-infos" element={<BankTransferIndex />} />
              <Route path="bt-info-create" element={<BankTransferForm />} />
              <Route
                path="update-bt-info/:id"
                element={<BankTransferUpdate />}
              />

              <Route path="j-entries" element={<JournalEntryIndex />} />
              <Route path="j-entries-create" element={<JournalEntryForm />} />
              <Route
                path="update-jr-entries/:id"
                element={<JournalEntryUpdate />}
              />
              <Route
                path="details-jr-entries/:id"
                element={<JournalEntryDetails />}
              />

              <Route path="pr-infos" element={<PaymentReceiveIndex />} />
              <Route path="pr-info-create" element={<PaymentReceiveForm />} />
              <Route
                path="update-pr-info/:id"
                element={<PaymentReceiveUpdate />}
              />
              <Route
                path="details-pr-info/:id"
                element={<PaymentReceiveDetails />}
              />

              <Route path="pp-infos" element={<PaymentPayableIndex />} />
              <Route path="pp-info-create" element={<PaymentPayableForm />} />
              <Route
                path="update-pp-info/:id"
                element={<PaymentPayableUpdate />}
              />
              <Route
                path="details-pp-info/:id"
                element={<PaymentPayableDetails />}
              />
              <Route path="acc-class" element={<AccountClassIndex />} />
              <Route path="acc-groups" element={<AccountGroupIndex />} />
              <Route path="acc-sub-groups" element={<AccountSubGroupIndex />} />
              <Route
                path="acc-ledger-names"
                element={<AccountLedgerNameIndex />}
              />
              <Route path="emp-sales-groups" element={<EmpSalesGroupIndex />} />

              {/*-------------------------------------------------------------- Reports ---------------------------------*/}
              <Route path="reports" element={<Reports />} />
              <Route
                path="procurement-reports"
                element={<ProcurementReports />}
              />
              <Route path="product-reports" element={<ProductCountReport />} />
              <Route
                path="qc-receiving-reports"
                element={<QcReceivingReports />}
              />
              <Route
                path="vendor-performance-reports"
                element={<VendorPerformanceReports />}
              />
              <Route
                path="production-reports"
                element={<ProductionReports />}
              />
              <Route path="purchase-reports" element={<PurchaseReports />} />
              <Route
                path="invoice-payable-reports"
                element={<InvoicePayableReports />}
              />
              <Route
                path="procurement-audit-reports"
                element={<ProcurementAuditReports />}
              />
              <Route
                path="production-reports-charts"
                element={<ProductionReportCharts />}
              />
              <Route
                path="financial-audit-reports"
                element={<FinancialAuditReports />}
              />
              <Route
                path="inventory-audit-reports"
                element={<InventoryAuditReports />}
              />
              <Route path="materials-reports" element={<MaterialsReports />} />
              <Route
                path="transfer-receive-reports"
                element={<TransferReceiveReport />}
              />

              {/*───────────────────── SCM Routes ─────────────────────*/}
              <Route
                path="scm-operations-guide"
                element={<ScmOperationsGuide />}
              />

              {/* SCM Dashboard */}
              <Route
                path="scm-dashboard"
                element={<Navigate to="/dashboard-hub?tab=overview" replace />}
              />
              <Route path="scm-approvals" element={<ScmApprovalInbox />} />
              <Route
                path="scm-reports"
                element={<Navigate to="/dashboard-hub?tab=reports" replace />}
              />

              {/* Product Requests */}
              <Route
                path="product-requests"
                element={<ProductRequestIndex />}
              />
              <Route
                path="product-request-create"
                element={<ProductRequestForm />}
              />
              <Route
                path="product-request-update/:id"
                element={<ProductRequestForm />}
              />
              <Route
                path="product-request-details/:id"
                element={<ProductRequestDetails />}
              />

              {/* Purchase Requisitions */}
              <Route
                path="purchase-requisitions"
                element={<PurchaseRequisitionIndex />}
              />
              <Route
                path="purchase-requisition-create"
                element={<PurchaseRequisitionCreate />}
              />
              <Route
                path="purchase-requisition-update/:id"
                element={<PurchaseRequisitionUpdate />}
              />
              <Route
                path="purchase-requisition-details/:id"
                element={<PurchaseRequisitionDetails />}
              />

              {/* RFQ */}
              <Route path="rfqs" element={<RfqIndex />} />
              <Route path="rfq-create" element={<RfqForm />} />
              <Route path="rfq-update/:id" element={<RfqForm />} />
              <Route path="rfq-details/:id" element={<RfqDetails />} />

              {/* Quotations */}
              <Route path="quotations" element={<QuotationIndex />} />
              <Route path="quotation-create" element={<QuotationForm />} />
              <Route path="quotation-update/:id" element={<QuotationForm />} />
              <Route
                path="quotation-details/:id"
                element={<QuotationDetails />}
              />
              <Route
                path="quotation-compare/:rfqId"
                element={<QuotationCompare />}
              />
              <Route
                path="manual-quotations"
                element={<ManualQuotationIndex />}
              />
              <Route
                path="manual-quotations-create"
                element={<ManualQuotationForm />}
              />
              <Route
                path="manual-quotations-update/:id"
                element={<ManualQuotationForm />}
              />
              <Route
                path="phone-quotations"
                element={<Navigate to="/manual-quotations" replace />}
              />
              <Route
                path="phone-quotations-create"
                element={<Navigate to="/manual-quotations-create" replace />}
              />
              <Route
                path="phone-quotations-update/:id"
                element={
                  <Navigate to="/manual-quotations-update/:id" replace />
                }
              />
              <Route
                path="vendor-scorecards"
                element={<VendorScorecardIndex />}
              />

              {/* Purchase Orders */}
              <Route path="purchase-orders" element={<PurchaseOrderIndex />} />
              <Route
                path="purchase-order-create"
                element={<PurchaseOrderForm />}
              />
              <Route
                path="purchase-order-update/:id"
                element={<PurchaseOrderForm />}
              />
              <Route
                path="purchase-order-details/:id"
                element={<PurchaseOrderDetails />}
              />

              {/* GRN */}
              <Route path="grn" element={<GrnIndex />} />
              <Route path="grn-create" element={<GrnForm />} />
              <Route path="grn-update/:id" element={<GrnForm />} />
              <Route path="grn-details/:id" element={<GrnDetails />} />

              {/* Supplier Invoices */}
              <Route
                path="supplier-invoices"
                element={<SupplierInvoiceIndex />}
              />
              <Route
                path="supplier-invoice-create"
                element={<SupplierInvoiceForm />}
              />
              <Route
                path="supplier-invoice-update/:id"
                element={<SupplierInvoiceForm />}
              />
              <Route
                path="supplier-invoice-details/:id"
                element={<SupplierInvoiceDetails />}
              />

              {/* QC Departments */}
              <Route path="qc-departments" element={<QcDepartmentHub />} />
              <Route
                path="qc-department-details/:id"
                element={<QcDepartmentDetails />}
              />
              <Route
                path="qc-department-manage"
                element={<QcDepartmentManage />}
              />
              <Route
                path="qc-department-manage/:id"
                element={<QcDepartmentManage />}
              />

              {/* QC Inspections */}
              <Route path="qc-inspections" element={<QcInspectionIndex />} />
              <Route path="qc-failed-items" element={<QcFailedItemsIndex />} />
              <Route
                path="qc-inspection-create"
                element={<QcInspectionForm />}
              />
              <Route
                path="qc-inspection-update/:id"
                element={<QcInspectionForm />}
              />
              <Route
                path="qc-inspection-details/:id"
                element={<QcInspectionDetails />}
              />

              {/* Stock Management */}
              <Route
                path="stock-dashboard"
                element={<Navigate to="/dashboard-hub?tab=inventory" replace />}
              />
              <Route path="stock-current" element={<CurrentStockIndex />} />
              <Route
                path="stock-adjustments"
                element={<StockAdjustmentPage />}
              />
              <Route
                path="stock-adjustments-history"
                element={<StockAdjustIndex />}
              />
              <Route path="sector-stock" element={<SectorStockIndex />} />
              <Route path="user-stock" element={<UserStockIndex />} />
              <Route path="user-stock-create" element={<UserStockForm />} />
              <Route
                path="user-stock-details/:id"
                element={<UserStockDetails />}
              />
              <Route
                path="used-stock-details"
                element={<UsedStockDetailsIndex />}
              />
              <Route path="vehicle-stock" element={<VehicleStockIndex />} />
              <Route
                path="vehicle-stock-create"
                element={<VehicleStockForm />}
              />
              <Route path="vehicles" element={<VehicleIndex />} />
              <Route path="vehicle-create" element={<VehicleForm />} />
              <Route path="vehicle-update/:id" element={<VehicleForm />} />
              <Route path="stock-ledger" element={<StockLedger />} />
              <Route path="stock-insights" element={<StockInsights />} />
              <Route path="product-serials" element={<ProductSerialIndex />} />
              <Route path="stock-alerts" element={<StockAlerts />} />
              <Route path="stock-valuations" element={<StockValuation />} />
              <Route
                path="stock-reservations"
                element={<StockReservations />}
              />
              <Route
                path="stock-reservation-details/:id"
                element={<StockReservationsDetails />}
              />

              {/* Stock Transfers */}
              <Route path="stock-transfers" element={<StockTransferIndex />} />
              <Route
                path="stock-transfer-create"
                element={<StockTransferForm />}
              />
              <Route
                path="stock-transfer-update/:id"
                element={<StockTransferForm />}
              />
              <Route
                path="stock-transfer-details/:id"
                element={<StockTransferDetails />}
              />

              {/* Stock Receives */}
              <Route path="stock-receives" element={<StockReceiveIndex />} />
              <Route
                path="stock-receive-create"
                element={<StockReceiveForm />}
              />
              <Route
                path="stock-receive-update/:id"
                element={<StockReceiveForm />}
              />
              <Route
                path="stock-receive-details/:id"
                element={<StockReceiveDetails />}
              />

              {/* Stock Issues */}
              <Route path="stock-issues" element={<StockIssueIndex />} />
              <Route path="stock-issue-create" element={<StockIssueForm />} />
              <Route
                path="stock-issue-update/:id"
                element={<StockIssueForm />}
              />
              <Route
                path="stock-issue-details/:id"
                element={<StockIssueDetails />}
              />

              {/* Material Returns */}
              <Route
                path="material-returns"
                element={<MaterialReturnIndex />}
              />
              <Route
                path="material-return-create"
                element={<MaterialReturnForm />}
              />
              <Route
                path="material-return-update/:id"
                element={<MaterialReturnForm />}
              />
              <Route
                path="material-return-details/:id"
                element={<MaterialReturnDetails />}
              />

              {/* Recheck Info */}
              <Route path="quarantine-info" element={<QuarantineInfo />} />
              <Route
                path="rcheck-details-info"
                element={<QuarantineJustificationReport />}
              />

              {/* Recheck */}
              <Route path="quarantine" element={<QuarantineIndex />} />
              <Route path="quarantine-create" element={<QuarantineForm />} />
              <Route
                path="quarantine-update/:id"
                element={<QuarantineForm />}
              />
              <Route
                path="quarantine-details/:id"
                element={<QuarantineDetails />}
              />

              {/* Repair Orders */}
              <Route path="repair-orders" element={<RepairOrderIndex />} />
              <Route path="repair-order-create" element={<RepairOrderForm />} />
              <Route
                path="repair-order-update/:id"
                element={<RepairOrderForm />}
              />
              <Route
                path="repair-order-details/:id"
                element={<RepairOrderDetails />}
              />

              {/* Scrap Sales */}
              <Route path="scrap-sales" element={<ScrapSaleIndex />} />
              <Route path="scrap-sale-create" element={<ScrapSaleForm />} />
              <Route path="scrap-sale-update/:id" element={<ScrapSaleForm />} />
              <Route
                path="scrap-sale-details/:id"
                element={<ScrapSaleDetails />}
              />

              {/* Wastage */}
              <Route path="wastage" element={<WastageIndex />} />
              <Route path="wastage-create" element={<WastageForm />} />
              <Route path="wastage-update/:id" element={<WastageForm />} />
              <Route path="wastage-details/:id" element={<WastageDetails />} />

              {/* Vendor Returns */}
              <Route path="vendor-returns" element={<VendorReturnIndex />} />
              <Route
                path="vendor-return-create"
                element={<VendorReturnForm />}
              />
              <Route
                path="vendor-return-update/:id"
                element={<VendorReturnForm />}
              />
              <Route
                path="vendor-return-details/:id"
                element={<VendorReturnDetails />}
              />

              {/* Warranty */}
              <Route path="warranties" element={<WarrantyIndex />} />
              <Route path="warranty-create" element={<WarrantyForm />} />
              <Route path="warranty-update/:id" element={<WarrantyForm />} />
              <Route
                path="warranty-details/:id"
                element={<WarrantyDetails />}
              />

              {/* Warranty Claims */}
              <Route path="warranty-claims" element={<WarrantyClaimIndex />} />
              <Route
                path="warranty-claim-create"
                element={<WarrantyClaimForm />}
              />
              <Route
                path="warranty-claim-update/:id"
                element={<WarrantyClaimForm />}
              />
              <Route
                path="warranty-claim-details/:id"
                element={<WarrantyClaimDetails />}
              />

              {/* Disposal */}
              <Route path="disposal" element={<DisposalIndex />} />
              <Route path="disposal-create" element={<DisposalForm />} />
              <Route path="disposal-update/:id" element={<DisposalForm />} />
              <Route
                path="disposal-details/:id"
                element={<DisposalDetails />}
              />

              {/* BOM */}
              <Route path="bom" element={<BomIndex />} />
              <Route path="bom-create" element={<BomForm />} />
              <Route path="bom-update/:id" element={<BomForm />} />
              <Route path="bom-details/:id" element={<BomDetails />} />

              <Route path="feed-bom" element={<BomFeedIndex />} />
              <Route path="feed-bom-create" element={<BomFeedForm />} />
              <Route path="feed-bom-update/:id" element={<BomFeedForm />} />
              <Route path="feed-bom-details/:id" element={<BomFeedDetails />} />

              {/* Work Orders */}
              <Route path="work-orders" element={<WorkOrderIndex />} />
              <Route path="work-order-create" element={<WorkOrderForm />} />
              <Route path="work-order-update/:id" element={<WorkOrderForm />} />
              <Route
                path="work-order-execution/:id"
                element={<WorkOrderExecution />}
              />
              <Route
                path="work-order-details/:id"
                element={<WorkOrderDetails />}
              />

              {/* Production Output */}
              <Route
                path="production-output"
                element={<ProductionOutputIndex />}
              />
              <Route
                path="production-output-create"
                element={<ProductionOutputForm />}
              />
              <Route
                path="production-output-update/:id"
                element={<ProductionOutputForm />}
              />
              <Route
                path="production-output-details/:id"
                element={<ProductionOutputDetails />}
              />

              {/* Cycle Count */}
              <Route path="cycle-count" element={<CycleCountIndex />} />
              <Route
                path="cycle-count-create"
                element={<CycleCountPlanForm />}
              />
              <Route
                path="cycle-count-execution/:id"
                element={<CycleCountExecution />}
              />
              <Route
                path="cycle-count-variance/:id"
                element={<VarianceApproval />}
              />
              <Route
                path="cycle-count-details/:id"
                element={<CycleCountDetails />}
              />

              {/* QC Parameters */}
              <Route path="flocks" element={<FlockIndex />} />
              {/* <Route path="create-qcpara" element={<CreateQcPara />} />
            <Route path="update-qcpara" element={<UpdateQcPara />} />
            <Route path="qcpara-details/:id" element={<QcParaDetails />} />
            <Route path="qcpara-prints/:id" element={<QcParaViewPrints />} />
            <Route path="qcpara-print" element={<QcParaPrint />} /> */}

              {/* Payable Queue */}
              <Route path="payable-queue" element={<PayableQueueIndex />} />

              {/*----------------------------------------------------------- Hr Setting ---------------------------------*/}
              <Route path="hrsetting" element={<HrSettingIndex />} />
              <Route path="accsetting" element={<AccountSettingsPage />} />
              <Route path="salesetting" element={<SalesSettingsPage />} />
              <Route
                path="stock-alert-configuration"
                element={<StockAlertConfigurationIndex />}
              />
              <Route
                path="stock-alert-configuration-create"
                element={<StockAlertConfigurationForm mode="create" />}
              />
              <Route
                path="stock-alert-configuration-edit/:id"
                element={<StockAlertConfigurationForm mode="edit" />}
              />
              <Route
                path="stock-alert-configuration-details/:id"
                element={<StockAlertConfigurationForm mode="view" />}
              />
              <Route path="*" element={<Navigate to="/404" />} />
            </Route>
            <Route
              path="/404"
              element={
                <Suspense fallback={<Loading />}>
                  <Error />
                </Suspense>
              }
            />
            <Route
              path="/coming-soon"
              element={
                <Suspense fallback={<Loading />}>
                  <ComingSoonPage />
                </Suspense>
              }
            />
            <Route
              path="/under-construction"
              element={
                <Suspense fallback={<Loading />}>
                  <UnderConstructionPage />
                </Suspense>
              }
            />
          </Routes>
        </GlobalDataProvider>
      </RoutePrefetchProvider>
    </main>
  );
}

export default App;
