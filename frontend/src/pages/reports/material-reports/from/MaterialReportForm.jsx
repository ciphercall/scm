import React, { useState, useEffect, useMemo } from "react";
import {
  InputField,
  SelectField,
  SearchableSelect,
} from "@/components/ui/FromField";
import { useGlobalData } from "@/context/GlobalDataContext";
import MaterialMainPrint from "@/pages/reports/material-reports/print/MaterialMainPrint";
import MaterialReportCharts from "@/pages/reports/material-reports/print/MaterialReportCharts";
import MaterialAuditReportService from "@/services/MaterialAuditReportService";
import EmployeeService from "@/services/EmployeeService";
import FlockService from "@/services/FlockService";
import TransportService from "@/services/TransportService";
import ProductService from "@/services/ProductService";
import UserService from "@/services/UserService";
import { useSelector } from "react-redux";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";

const employeeService = new EmployeeService();
const flockService = new FlockService();
const transportService = new TransportService();
const productService = new ProductService();
const userService = new UserService();
const authorizationService = new AuthorizationService();

// Columns that show a price / amount: hidden without scm_report.price.
const PRICE_COLUMNS = new Set([
  "Unit Cost",
  "Issue Value",
  "Issued Value",
  "Returned Value",
  "Outstanding Value",
  "Return Value",
  "Net Consumption Value",
]);

// ================= TAB CONFIGURATION =================
const reportConfig = {
  overall_summary: {
    title: "Material Overall Summary Report",
    fields: [
      "Company",
      "Sector",
      "Department",
      "Project",
      "Employee",
      "Vehicle",
      "Flock",
      "Product",
      "Group By",
      "From Date",
      "To Date",
    ],
    columns: [
      "Group",
      "Issue Type",
      "Holder",
      "Lines",
      "Quantity Summary",
      "Return Rate",
      "Available Good Stock",
      "Issued Value",
      "Returned Value",
      "Net Consumption Value",
    ],
  },
  issue_authorization: {
    title: "Material Issue & Authorization Report",
    fields: [
      "Company",
      "Sector",
      "Issue Type",
      "Product",
      "Issue No",
      "Status",
      "Requested By",
      "Approved By",
      "Issued By",
      "From Date",
      "To Date",
    ],
    columns: [
      "Issue No",
      "Issue Date",
      "Issue Type",
      "Holder",
      "Product",
      "Qty / UOM",
      "Unit Cost",
      "Issue Value",
      "Purpose",
      "Status",
      "Auth By",
    ],
  },
  custody_reconciliation: {
    title: "Issue–Return & Custody Reconciliation",
    fields: [
      "Company",
      "Sector",
      "Custody Type",
      "Department",
      "Project",
      "Employee",
      "Vehicle",
      "Flock",
      "Product",
      "Issue No",
      "Outstanding Only",
      "Age Bucket",
      "Status",
      "From Date",
      "To Date",
    ],
    columns: [
      "Issue No",
      "Issue Date",
      "Custody Type",
      "Holder",
      "Product",
      "Qty / UOM",
      "Age Days",
      "Age Bucket",
      "Unit Cost",
      "Issued Value",
      "Returned Value",
      "Outstanding Value",
      "Status",
    ],
  },
  return_inspection: {
    title: "Material Return & Inspection Report",
    fields: [
      "Company",
      "Sector",
      "Employee",
      "Vehicle",
      "Flock",
      "Product",
      "Return No",
      "Return Type",
      "Condition",
      "Status",
      "Returned By",
      "Inspected By",
      "Accepted By",
      "From Date",
      "To Date",
    ],
    columns: [
      "Return No",
      "Return Date",
      "Original Issue No",
      "Holder",
      "Product",
      "Qty / UOM",
      "Condition",
      "Unit Cost",
      "Return Value",
      "Return Reason",
      "Inspection Remarks",
      "Auth By",
      "Status",
    ],
  },
  consumption_movement: {
    title: "Material Consumption & Movement Report",
    fields: [
      "Company",
      "Sector",
      "Department",
      "Project",
      "Employee",
      "Vehicle",
      "Flock",
      "Product",
      "Group By",
      "From Date",
      "To Date",
    ],
    // Columns for grouped rows are fixed regardless of which dimension was
    // chosen — the dimension's display name comes back as groupByLabel.
    columns: [
      "Group",
      "Quantity Summary",
      "Issued Value",
      "Returned Value",
      "Net Consumption Value",
      "Available Good Stock",
    ],
  },
  audit_exception: {
    title: "Material Audit Exception & Transaction History",
    fields: [
      "Company",
      "Sector",
      "Reference No",
      "Product",
      "Exception Type",
      "Risk Level",
      "Status",
      "Action User",
      "From Date",
      "To Date",
    ],
    columns: [
      "Risk",
      "Reference No",
      "Date",
      "Transaction",
      "Product",
      "Expected",
      "Actual",
      "Difference",
      "Exception",
      "Responsible User",
      "Status",
    ],
  },
};

// Fields rendered as free-text search inputs rather than dropdowns, because
// GlobalDataContext doesn't currently expose employee/vehicle/flock/user
// lists. Matched with ILIKE server-side. Swap to SelectField + real option
// lists once those context endpoints exist.
const DYNAMIC_FIELDS = {
  issue_authorization: {},

  custody_reconciliation: {
    product: "report",
    issue_no: "report",
  },

  return_inspection: {
    employee: "report",
    vehicle: "report",
    flock: "report",
    product: "report",
    return_no: "report",
    returned_by: "report",
    inspected_by: "report",
    accepted_by: "report",
  },

  overall_summary: {
    product: "report",
  },

  consumption_movement: {
    product: "report",
  },

  audit_exception: {
    reference_no: "report",
    product: "report",
    action_user: "report",
  },
};

const STATIC_OPTIONS = {
  issue_authorization: {
    issue_type: [
      { value: "sector", label: "Sector" },
      { value: "department", label: "Department" },
      { value: "project", label: "Project" },
      { value: "flock", label: "Flock" },
      { value: "employee", label: "Employee" },
      { value: "vehicle", label: "Vehicle" },
    ],

    status: [
      { value: "draft", label: "Draft" },
      { value: "pending", label: "Pending" },
      { value: "approved", label: "Approved" },
      { value: "completed", label: "Completed" },
      { value: "cancelled", label: "Cancelled" },
      { value: "reversed", label: "Reversed" },
    ],
  },
  custody_reconciliation: {
    custody_type: [
      { value: "department", label: "Department" },
      { value: "project", label: "Project" },
      { value: "employee", label: "Employee" },
      { value: "vehicle", label: "Vehicle" },
      { value: "flock", label: "Flock" },
    ],
    outstanding_only: [
      { value: "outstanding_only", label: "Outstanding Only" },
      { value: "fully_returned", label: "Fully Returned" },
    ],
    age_bucket: [
      { value: "0-30 Days", label: "0-30 Days" },
      { value: "31-60 Days", label: "31-60 Days" },
      { value: "61-90 Days", label: "61-90 Days" },
      { value: "91-180 Days", label: "91-180 Days" },
      { value: "180+ Days", label: "180+ Days" },
    ],
    status: [
      { value: "Outstanding", label: "Outstanding" },
      { value: "Partially Returned", label: "Partially Returned" },
      { value: "Fully Returned", label: "Fully Returned" },
    ],
  },
  return_inspection: {
    return_type: [
      { value: "project_completion", label: "Project Completion" },
      { value: "damaged", label: "Damaged" },
      { value: "excess", label: "Excess" },
      { value: "end_of_use", label: "End of Use" },
    ],
    condition: [
      { value: "good", label: "Good" },
      { value: "damaged", label: "Damaged" },
      { value: "expired", label: "Expired" },
    ],
    status: [
      { value: "pending_inspection", label: "Pending Inspection" },
      { value: "inspected", label: "Inspected" },
      { value: "completed", label: "Completed" },
    ],
  },
  overall_summary: {
    group_by: [
      { value: "product", label: "Product" },
      { value: "department", label: "Department" },
      { value: "project", label: "Project" },
      { value: "holder", label: "Holder" },
      { value: "sector", label: "Sector" },
      { value: "month", label: "Month" },
    ],
  },
  consumption_movement: {
    group_by: [
      { value: "product", label: "Product" },
      { value: "department", label: "Department" },
      { value: "project", label: "Project" },
      { value: "holder", label: "Holder" },
      { value: "sector", label: "Sector" },
      { value: "month", label: "Month" },
    ],
  },
  audit_exception: {
    exception_type: [
      { value: "Issued > Approved", label: "Issued > Approved" },
      { value: "Returned > Issued", label: "Returned > Issued" },
      {
        value: "Accepted + Rejected != Returned",
        label: "Accepted + Rejected != Returned",
      },
      { value: "Zero Unit Cost", label: "Zero Unit Cost" },
      { value: "Missing Approval", label: "Missing Approval" },
      { value: "Reversal", label: "Reversal" },
    ],
    risk_level: [
      { value: "Critical", label: "Critical" },
      { value: "High", label: "High" },
      { value: "Medium", label: "Medium" },
      { value: "Low", label: "Low" },
    ],
  },
};

const materialAuditReportService = new MaterialAuditReportService();

export default function MaterialReportForm({ activeTab }) {
  const {
    fetchData,
    companiesData,
    sectorData,
    departmentsData,
    employeesData,
    loading: contextLoading,
  } = useGlobalData();

  const config = reportConfig[activeTab] || {
    title: "Material Report",
    fields: [],
    columns: ["Data Column"],
  };

  const { user } = useSelector((state) => state.auth);
  const canReadPrice = authorizationService.canRender(
    [permissions.scmReport.price],
    user?.permissions || [],
  );
  const columns = useMemo(
    () =>
      (config.columns || []).filter(
        (col) => canReadPrice || !PRICE_COLUMNS.has(col),
      ),
    [config, canReadPrice],
  );

  const [formState, setFormState] = useState({});
  const [selectedSectors, setSelectedSectors] = useState([]);
  const [showReport, setShowReport] = useState(false);
  const [reportData, setReportData] = useState([]);
  const [groupByLabel, setGroupByLabel] = useState("Group");
  const [reportSummary, setReportSummary] = useState(null);
  const [landscape, setLandscape] = useState(false);
  const [searching, setSearching] = useState(false);
  const [visibleColumns, setVisibleColumns] = useState({});
  const [viewMode, setViewMode] = useState("table"); // "table" | "chart"
  const [reportFieldOptions, setReportFieldOptions] = useState({});
  const [reportOptionsLoading, setReportOptionsLoading] = useState({});
  const [employeeOptions, setEmployeeOptions] = useState([]);
  const [vehicleOptions, setVehicleOptions] = useState([]);
  const [flockOptions, setFlockOptions] = useState([]);
  const [projectOptions, setProjectOptions] = useState([]);
  const [productOptions, setProductOptions] = useState([]);
  const [userOptions, setUserOptions] = useState([]);
  const [authorizationUsers, setAuthorizationUsers] = useState({
    requested_by: [],
    approved_by: [],
    issued_by: [],
  });

  // =================== LOAD COMMON OPTIONS =================
  useEffect(() => {
    let cancelled = false;

    const loadCommonOptions = async () => {
      try {
        const [productResponse, users] = await Promise.all([
          productService.getSelector({
            status: "approved",
            limit: 10000,
          }),
          userService.getSelector(),
        ]);

        if (cancelled) return;

        const products = productResponse?.data || productResponse || [];

        setProductOptions(
          (Array.isArray(products) ? products : []).map((p) => ({
            value: String(p.id),
            label:
              p.productName || p.secretCode || p.productId || `Product ${p.id}`,
          })),
        );

        const userRows = Array.isArray(users)
          ? users
          : (users?.data?.data ?? users?.data ?? users?.rows ?? []);
        setUserOptions(
          (Array.isArray(userRows) ? userRows : []).map((u) => ({
            value: String(u.id ?? u.value),
            label:
              u.name ||
              u.username ||
              u.employeeName ||
              u.label ||
              `User ${u.id}`,
          })),
        );
      } catch (error) {
        console.error("Failed loading report dropdown options", error);
      }
    };

    loadCommonOptions();

    return () => {
      cancelled = true;
    };
  }, []);

  // Authorization dropdowns use the actual name fields present in the report view.
  // This also includes issuing users that are missing from the general user selector.
  useEffect(() => {
    if (activeTab !== "issue_authorization") return;
    let cancelled = false;
    materialAuditReportService
      .getIssueAuthorization({})
      .then((rows) => {
        if (cancelled) return;
        const uniqueNames = (key) =>
          [
            ...new Set(
              (Array.isArray(rows) ? rows : [])
                .map((r) => String(r[key] ?? "").trim())
                .filter(Boolean),
            ),
          ]
            .sort((a, b) => a.localeCompare(b))
            .map((name) => ({ value: name, label: name }));
        setAuthorizationUsers({
          requested_by: uniqueNames("requestedByName"),
          approved_by: uniqueNames("approvedByName"),
          issued_by: uniqueNames("issuedByName"),
        });
      })
      .catch((err) =>
        console.error("Authorization user options could not be loaded", err),
      );
    return () => {
      cancelled = true;
    };
  }, [activeTab]);

  // ================== LOAD DYNAMIC OPTIONS =================

  useEffect(() => {
    const fields = Object.keys(DYNAMIC_FIELDS[activeTab] || {});

    if (!fields.length) return;

    let cancelled = false;

    const loadOptions = async () => {
      const loadingState = {};

      fields.forEach((field) => {
        loadingState[field] = true;
      });

      setReportOptionsLoading(loadingState);

      const results = await Promise.all(
        fields.map(async (field) => {
          try {
            const options = await materialAuditReportService.getFilterOptions(
              activeTab,
              field,
            );

            return [field, Array.isArray(options) ? options : []];
          } catch (error) {
            console.error(`Failed to load ${field} filter options`, error);

            return [field, []];
          }
        }),
      );

      if (cancelled) return;

      setReportFieldOptions((prev) => ({
        ...prev,
        [activeTab]: Object.fromEntries(results),
      }));

      setReportOptionsLoading({});
    };

    loadOptions();

    return () => {
      cancelled = true;
    };
  }, [activeTab]);

  // ================== FORM STATE & REPORT DATA =================

  useEffect(() => {
    fetchData("companies");
    fetchData("sectors");
    fetchData("department");

    setShowReport(false);
    setReportData([]);
    setReportSummary(null);
    setFormState({});
    setSelectedSectors([]);
    setViewMode("table");

    setVisibleColumns(Object.fromEntries(columns.map((col) => [col, true])));
  }, [activeTab, fetchData, canReadPrice]);

  const toggleColumn = (col) => {
    setVisibleColumns((prev) => ({
      ...prev,
      [col]: prev[col] === false ? true : false,
    }));
  };

  // ================== ISSUE TYPE DEPENDENT HOLDER OPTIONS =================

  useEffect(() => {
    const issueType = formState.issue_type;

    if (activeTab === "issue_authorization" && !issueType) return;

    let cancelled = false;

    const loadHolderOptions = async () => {
      try {
        if (issueType === "employee" || activeTab !== "issue_authorization") {
          const response = await employeeService.getSalesEmpList();

          if (cancelled) return;

          setEmployeeOptions(
            (Array.isArray(response) ? response : []).map((e) => ({
              value: String(e.employeeId ?? e.id),
              label:
                e.employeeName ||
                `${e.first_name || ""} ${e.last_name || ""}`.trim() ||
                `Employee ${e.employeeId ?? e.id}`,
              sectorId: e.sectorId,
            })),
          );
        }

        if (issueType === "vehicle" || activeTab !== "issue_authorization") {
          const options = await transportService.getVehicleActiveList();

          if (!cancelled) {
            setVehicleOptions(options || []);
          }
        }

        if (issueType === "flock" || activeTab !== "issue_authorization") {
          const options = await flockService.getFlockOptions(
            formState.sector
              ? {
                  sectorId: formState.sector,
                }
              : {},
          );

          if (!cancelled) {
            setFlockOptions(options || []);
          }
        }

        /*
         * Project:
         * plug in your actual Project service here.
         *
         * Example:
         *
         * if (issueType === "project") {
         *   const options =
         *     await projectService.getOptions();
         *
         *   if (!cancelled) {
         *     setProjectOptions(options || []);
         *   }
         * }
         */
      } catch (error) {
        console.error(`Failed loading ${issueType} options`, error);
      }
    };

    loadHolderOptions();

    return () => {
      cancelled = true;
    };
  }, [activeTab, formState.issue_type, selectedSectors]);

  // const getOptionsForField = (fieldName) => {
  //   const norm = fieldName.toLowerCase();
  //   if (norm.includes("company")) return companiesData || [];
  //   if (norm.includes("department")) return departmentsData || [];

  //   const fieldKey = fieldName.toLowerCase().replace(/\s+/g, "_");
  //   return STATIC_OPTIONS[activeTab]?.[fieldKey] || [];
  // };

  const ISSUE_TYPE_FIELD_MAP = {
    sector: "Sector Holder",
    department: "Department",
    project: "Project",
    flock: "Flock",
    employee: "Employee",
    vehicle: "Vehicle",
  };

  const getOptionsForField = (fieldName) => {
    const fieldKey = fieldName.toLowerCase().replace(/\s+/g, "_");

    switch (fieldName) {
      case "Company":
        return companiesData || [];

      case "Sector":
        return sectorData || [];

      case "Sector Holder":
        return sectorData || [];

      case "Department":
        return departmentsData || [];

      case "Employee":
        return employeeOptions;

      case "Vehicle":
        return vehicleOptions;

      case "Flock":
        return flockOptions;

      case "Project":
        return projectOptions;

      case "Product":
        return productOptions;

      case "Requested By":
      case "Approved By":
      case "Issued By": {
        const roleKey = fieldKey;
        const roleNames = authorizationUsers[roleKey] || [];
        const combined = [
          ...roleNames,
          ...userOptions.map((u) => ({ value: u.label, label: u.label })),
        ];
        return Array.from(
          new Map(
            combined
              .filter((o) => o.value)
              .map((o) => [o.value.toLowerCase(), o]),
          ).values(),
        );
      }

      default:
        return (
          STATIC_OPTIONS?.[activeTab]?.[fieldKey] ||
          reportFieldOptions?.[activeTab]?.[fieldKey] ||
          []
        );
    }
  };

  const getFieldKey = (field) => {
    if (field === "Sector Holder") {
      return "issue_type_value_id";
    }

    if (
      ["Department", "Project", "Employee", "Vehicle", "Flock"].includes(
        field,
      ) &&
      activeTab === "issue_authorization" &&
      formState.issue_type
    ) {
      return "issue_type_value_id";
    }

    return field.toLowerCase().replace(/\s+/g, "_");
  };

  const handleFieldChange = (fieldKey, value) => {
    setFormState((prev) => {
      if (fieldKey === "issue_type") {
        return {
          ...prev,

          issue_type: value,

          // clear all issue-type dependent holder values
          issue_type_value_id: "",
          sector_holder: "",
          department: "",
          project: "",
          flock: "",
          employee: "",
          vehicle: "",
        };
      }

      return {
        ...prev,
        [fieldKey]: value,
      };
    });
  };

  const fetchReportRows = async (params) => {
    switch (activeTab) {
      case "issue_authorization":
        return {
          rows: await materialAuditReportService.getIssueAuthorization(params),
          groupByLabel: null,
        };
      case "custody_reconciliation":
        return {
          rows: await materialAuditReportService.getCustodyReconciliation(
            params,
          ),
          groupByLabel: null,
        };
      case "return_inspection":
        return {
          rows: await materialAuditReportService.getReturnInspection(params),
          groupByLabel: null,
        };
      case "consumption_movement": {
        const result =
          await materialAuditReportService.getConsumptionMovement(params);
        return {
          rows: result.rows,
          groupByLabel: result.groupByLabel,
          summary: result.summary,
        };
      }
      case "overall_summary": {
        const result =
          await materialAuditReportService.getOverallSummary(params);
        return { rows: result.rows, groupByLabel: result.groupByLabel };
      }
      case "audit_exception":
        return {
          rows: await materialAuditReportService.getAuditException(params),
          groupByLabel: null,
        };
      default:
        return { rows: [], groupByLabel: null };
    }
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setSearching(true);
    try {
      const params = { ...formState };
      // Multi-sector filtering requires the report API to accept sector_ids[].
      if (selectedSectors.length) {
        params.sector_ids = selectedSectors;
        if (selectedSectors.length === 1) params.sector = selectedSectors[0];
      } else {
        delete params.sector;
      }
      // Dropdowns store IDs; report views often expect product names instead.
      if (activeTab !== "issue_authorization" && params.product) {
        const product = productOptions.find(
          (p) => String(p.value) === String(params.product),
        );
        params.product = product?.label || params.product;
      }
      // Return inspection stores a textual holder, not a master-record ID.
      if (
        activeTab === "return_inspection" ||
        activeTab === "custody_reconciliation"
      ) {
        for (const [key, options] of [
          ["employee", employeeOptions],
          ["vehicle", vehicleOptions],
          ["flock", flockOptions],
        ]) {
          if (!params[key]) continue;
          const selected = options.find(
            (o) => String(o.value ?? o.id) === String(params[key]),
          );
          if (selected) {
            let label = String(selected.label ?? selected.name ?? "").trim();
            if (key === "employee")
              label = label.replace(/\s*\(emp[-\s]*\d+\)\s*$/i, "").trim();
            params[key] = label;
          }
        }
      }
      // For consumption movement employeeId/vehicleId/flockId are already handled by backend.
      if (activeTab === "custody_reconciliation" && formState.custody_type) {
        for (const type of ["employee", "vehicle", "flock"]) {
          if (type !== formState.custody_type) delete params[type];
        }
      }
      if (activeTab === "issue_authorization") {
        if (formState.issue_type && formState.issue_type_value_id) {
          const holderField = ISSUE_TYPE_FIELD_MAP[formState.issue_type];
          const option = getOptionsForField(holderField).find(
            (item) =>
              String(item.value ?? item.id) ===
              String(formState.issue_type_value_id),
          );
          // The view has a `holder` string; do not compare a holder ID to issueTypeId.
          // Issue type ID describes the issue type, not necessarily the selected holder.
          if (option) {
            let holderName = String(option.label ?? option.name ?? "").trim();
            if (formState.issue_type === "employee") {
              holderName = holderName
                .replace(/\s*\(emp[-\s]*\d+\)\s*$/i, "")
                .trim();
            }
            params.holder_name = holderName;
          }
        }
        delete params.issue_type_value_id;
        delete params.issue_type_id;
        delete params.employee;
        delete params.vehicle;
        delete params.flock;
        delete params.department;
        if (params.product) {
          params.product_id = params.product;
          delete params.product;
        }
      }
      const {
        rows,
        groupByLabel: gbLabel,
        summary,
      } = await fetchReportRows(params);
      setReportSummary(summary ?? null);
      const displayRows = Array.isArray(rows) ? rows : [];
      if (
        (activeTab === "consumption_movement" ||
          activeTab === "overall_summary") &&
        params.group_by === "sector"
      ) {
        setReportData(
          displayRows.map((r) => ({
            ...r,
            group:
              (sectorData || []).find(
                (v) => String(v.value ?? v.id) === String(r.group),
              )?.label || r.group,
          })),
        );
      } else {
        setReportData(displayRows);
      }
      if (gbLabel) setGroupByLabel(gbLabel);
      setShowReport(true);
    } finally {
      setSearching(false);
    }
  };

  const handleReset = () => {
    setFormState({});
    setSelectedSectors([]);
    setReportData([]);
    setReportSummary(null);
    setShowReport(false);
    setViewMode("table");
  };

  const selectedCompObj = companiesData?.find(
    (c) => String(c.value) === String(formState.company),
  );

  const filtersSummary = useMemo(
    () =>
      config.fields
        .map((field) => {
          const fieldKey = getFieldKey(field);
          const rawValue =
            field === "Sector" ? selectedSectors : formState[fieldKey];
          if (field === "Sector") {
            if (!selectedSectors.length) return null;
            const names = selectedSectors.map(
              (id) =>
                (sectorData || []).find(
                  (s) => String(s.value ?? s.id) === String(id),
                )?.label || id,
            );
            return { label: "Sectors", value: names.join(", ") };
          }
          if (!rawValue) return null;
          if (field.toLowerCase().includes("date"))
            return { label: field, value: rawValue };
          const options = getOptionsForField(field);
          const match = options.find(
            (o) => String(o.value) === String(rawValue),
          );
          return { label: field, value: match?.label || rawValue };
        })
        .filter(Boolean),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      formState,
      selectedSectors,
      sectorData,
      config.fields,
      companiesData,
      departmentsData,
    ],
  );

  const barcodeValue = `MAT-${activeTab.toUpperCase().replace(/_/g, "")}-${(
    formState.from_date || new Date().toISOString().slice(0, 10)
  ).replace(/-/g, "")}`;

  // For consumption_movement, column labels adapt to whichever dimension was
  // grouped by (the "Group" header stays fixed; groupByLabel is shown in the
  // chart title and filter summary instead).
  const metaPrintInfo = {
    company: selectedCompObj
      ? selectedCompObj.label
      : "Supply Chain",
    sector: "Material Issue & Return Audit",
    date: formState.from_date || new Date().toISOString().split("T")[0],
    title: config.title,
    columns,
    canReadPrice,
    summary: reportSummary,
    activeTab,
    filtersSummary:
      activeTab === "consumption_movement" ? filtersSummary : filtersSummary,
    barcodeValue,
  };

  const visibleFilterFields = useMemo(() => {
    const fields = [...(config.fields || [])];
    if (activeTab !== "issue_authorization") return fields;

    const holderField = ISSUE_TYPE_FIELD_MAP[formState.issue_type];
    if (holderField) {
      const issueTypeIndex = fields.indexOf("Issue Type");
      fields.splice(issueTypeIndex + 1, 0, holderField);
    }
    return fields;
  }, [activeTab, config.fields, formState.issue_type]);

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900/60">
        <h4 className="mb-4 text-sm font-semibold text-slate-900 dark:text-white">
          {config.title}
        </h4>
        <form onSubmit={handleSearch} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {visibleFilterFields.map((field) => {
              const fieldKey = getFieldKey(field);
              if (field === "Sector") {
                return (
                  <div key={field} className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Sector (Multi Select)
                    </label>
                    <SearchableSelect
                      name="sector_ids"
                      options={(sectorData || []).map((item) => ({
                        value: String(item.value ?? item.id),
                        label:
                          item.label ??
                          item.name ??
                          item.sectorName ??
                          `Sector ${item.value ?? item.id}`,
                      }))}
                      value={selectedSectors}
                      isMultiple={true}
                      isSearchable={true}
                      isClearable={true}
                      closeMenuOnSelect={false}
                      placeholder="Search & Select Sectors"
                      onChange={(event) =>
                        setSelectedSectors(event.target.value || [])
                      }
                    />
                    {selectedSectors.length > 0 && (
                      <span className="text-[11px] text-emerald-700 dark:text-emerald-400">
                        {selectedSectors.length} sector(s) selected
                      </span>
                    )}
                  </div>
                );
              }
              if (field.toLowerCase().includes("date")) {
                return (
                  <div key={field} className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {field}
                    </label>
                    <InputField
                      type="date"
                      value={formState[fieldKey] || ""}
                      onChange={(e) =>
                        handleFieldChange(fieldKey, e.target.value)
                      }
                      className="focus:ring-orange-200"
                    />
                  </div>
                );
              }

              return (
                <div key={field} className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {field}
                  </label>
                  <SelectField
                    placeholder={`Select ${field}`}
                    options={getOptionsForField(field)}
                    value={formState[fieldKey] || ""}
                    onChange={(e) =>
                      handleFieldChange(
                        fieldKey,
                        e?.target ? e.target.value : e,
                      )
                    }
                    className="focus:ring-orange-200"
                  />
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={searching}
              className="rounded-md bg-orange-600 px-5 py-2 text-sm font-medium text-white transition hover:bg-orange-700 disabled:opacity-60"
            >
              {searching ? "Searching..." : "Search"}
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="rounded-md bg-slate-200 px-5 py-2 text-sm font-medium text-slate-800 transition hover:bg-slate-300 dark:bg-slate-700 dark:text-gray-200 dark:hover:bg-slate-600"
            >
              Reset
            </button>
          </div>
        </form>
      </div>

      {showReport && (
        <div className="space-y-4">
          {/* Table Report / Chart Report switch — both read `reportData`, so they can never go out of sync */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`rounded-md px-4 py-1.5 text-sm font-medium transition ${
                viewMode === "table"
                  ? "bg-orange-600 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              }`}
            >
              Table Report
            </button>
            <button
              type="button"
              onClick={() => setViewMode("chart")}
              className={`rounded-md px-4 py-1.5 text-sm font-medium transition ${
                viewMode === "chart"
                  ? "bg-orange-600 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              }`}
            >
              Chart Report
            </button>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-lg dark:border-slate-800 dark:bg-slate-900">
            {searching || contextLoading ? (
              <div className="py-10 text-center text-slate-500 dark:text-gray-400">
                Loading...
              </div>
            ) : viewMode === "table" ? (
              <MaterialMainPrint
                data={reportData}
                selectedSector={metaPrintInfo}
                poweredBy="material-report"
                landscape={landscape}
                setLandscape={setLandscape}
                visibleColumns={visibleColumns}
                onToggleColumn={toggleColumn}
              />
            ) : (
              <MaterialReportCharts
                activeTab={activeTab}
                rows={reportData}
                groupByLabel={groupByLabel}
                canReadPrice={canReadPrice}
                reportTitle={`${metaPrintInfo.company} - ${config.title}`}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
