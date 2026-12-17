// General imports
import React, { useState, useMemo, useEffect } from "react";
import Card from "@/components/ui/Card";
import Icon from "@/components/ui/Icon";
import Tooltip from "@/components/ui/Tooltip";
import Modal from "@/components/ui/Modal";
import Select from "@/components/ui/Select";
import Textarea from "@/components/ui/Textarea";
import Textinput from "@/components/ui/Textinput";
import Fileinput from "@/components/ui/Fileinput";
import Checkbox from "@/components/ui/Checkbox";
import Loading from "@/components/Loading";
import Button from "@/components/ui/Button";
import Swal from "sweetalert2";
import Alert from "@/components/ui/Alert";
import ReactSelect from "react-select";
import { SCM_FILTER_REACT_SELECT_STYLES } from "@/components/scm/scmFilterStyles";
import Flatpickr from "react-flatpickr";
import { toast } from "react-toastify";
import Select2 from "react-select";
import EffectModal from "@/components/ui/EffectModal";
import { Link } from "react-router-dom";
// New data table
import {
  ScmAttributionCell,
  ScmDataTable as DataTable,
  ScmFilterBar,
  ScmSearchableSelect,
  ScmWorkspacePanel,
  ScmWorkspaceShell,
  SCM_FILTER_LABEL_CLASSNAME,
} from "@/components/scm";
import { useSelector } from "react-redux";
// For custom dark theme
import initTheme from "@/components/ui/data-table-component/CustomTheme";
//  for CSV
import ExportCSV from "@/components/ui/data-table-component/ExportCSV";
// for custom styles
import { getCustomStyles } from "@/components/ui/data-table-component/CustomStyles";

// Services
import ProductService from "@/services/ProductService";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";

// specific components
import DeleteProductDialog from "@/components/encaps/products/DeleteProductDialog";
import UpdateProductStatus from "@/components/encaps/products/UpdateProductStatus";
import Renderer from "@/components/ui/authorization/Renderer";
import permissions from "@/constant/permissions";
import dayjs from "dayjs";
import defaultVector from "../../assets/images/avatar/no-image.svg";
import CategoryService from "@/services/CategoryService";
import SubCategoryService from "@/services/SubCategoryService";
import ChildCategoryService from "@/services/ChildCategoryService";
import UnitService from "@/services/UnitService";
import CompanyService from "@/services/CompanyService";
import AuthorizationService from "@/services/AuthorizationService";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useScmSummaryPrint, {
  resolvePrintLoading,
  resolvePrintRows,
} from "@/hooks/useScmSummaryPrint";
// Redux...Auto Sidebar Collapsed
import { handleSidebarCollapsed } from "@/store/layout";
import { useDispatch } from "react-redux";
import { formatUomLabel } from "@/utils/uomUtils";
import { SearchableSelect } from "@/components/ui/FromField";
function ProductStatusCell({ row, onSuccess }) {
  const [details, setDetails] = useState(null);

  async function getOne(id) {
    try {
      const data = await new ProductService().getOne(id);
      setDetails(data);
    } catch (err) {
      console.log(err);
    }
  }

  return (
    <Renderer
      permissions={[permissions.product.approved]}
      status={row?.status?.status}
    >
      <UpdateProductStatus
        onOpen={() => getOne(row?.status?.id)}
        label={row?.status?.status}
        details={details}
        onSuccess={onSuccess}
      />
    </Renderer>
  );
}

function SecretCodeCell({ row, onSaved }) {
  const [isOpen, setIsOpen] = useState(false);
  const [value, setValue] = useState(row?.secretCode || "");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setValue(row?.secretCode || "");
  }, [row?.secretCode]);

  const openModal = () => {
    setValue(row?.secretCode || "");
    setIsOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setIsOpen(false);
    setValue(row?.secretCode || "");
  };

  const save = async () => {
    const trimmed = String(value || "").trim();
    if (!trimmed) {
      toast.error("Secret code cannot be empty");
      return;
    }
    setSaving(true);
    try {
      await new ProductService().updateSecretCode(row?.action, trimmed);
      toast.success("Secret code updated");
      onSaved?.();
      setIsOpen(false);
    } catch (err) {
      toast.error(
        err?.response?.data?.message || "Failed to update secret code",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="flex items-center gap-2">
        <span className="whitespace-nowrap text-xs">
          {row?.secretCode || <span className="text-gray-400">�</span>}
        </span>
        <Renderer permissions={[permissions.product.update]}>
          <Tooltip
            content="Update Secret Code"
            placement="top"
            arrow
            animation="shift-away"
            theme="warning"
          >
            <button
              type="button"
              className="action-btn bg-warning-600"
              onClick={openModal}
            >
              <Icon icon="heroicons:pencil-square" />
            </button>
          </Tooltip>
        </Renderer>
      </div>

      <Renderer permissions={[permissions.product.update]}>
        <Modal
          title="Update Secret Code"
          activeModal={isOpen}
          onClose={closeModal}
          labelClass={"hidden"}
          centered
          footerContent={
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="btn btn-outline-dark"
                onClick={closeModal}
                disabled={saving}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-warning"
                onClick={save}
                disabled={saving}
              >
                {saving ? "Saving..." : "Save"}
              </button>
            </div>
          }
        >
          <div className="mb-3 text-sm text-gray-500">
            {row?.productName
              ? `Product: ${row.productName}`
              : `Product ID: ${row?.productId || ""}`}
          </div>
          <Textinput
            label="Secret Code"
            placeholder="Enter secret code"
            value={value}
            disabled={saving}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") save();
            }}
          />
        </Modal>
      </Renderer>
    </>
  );
}

// function UomBulkUpdateCell({ row, unitsRef, selectionsRef, onSelectionChange }) {
//   const originalUnitId = String(row?.unitId || "");
//   const [checked, setChecked] = useState(false);
//   const [unitId, setUnitId] = useState(originalUnitId);

//   useEffect(() => {
//     setUnitId(String(row?.unitId || ""));
//     setChecked(false);
//   }, [row?.unitId]);

//   const canEdit = true;

//   const commit = (nextChecked, nextUnitId) => {
//     const isRealChange =
//       nextChecked && nextUnitId && String(nextUnitId) !== originalUnitId;

//     if (isRealChange) {
//       selectionsRef.current[row.action] = {
//         productId: row.action,
//         productName: row?.productName,
//         unitId: nextUnitId,
//       };
//     } else {
//       delete selectionsRef.current[row.action];
//     }
//     onSelectionChange();
//   };

//   const handleCheck = (e) => {
//     const next = e.target.checked;
//     setChecked(next);
//     commit(next, unitId);
//   };

//   const handleUnitChange = (e) => {
//     const next = e.target.value;
//     setUnitId(next);
//     // Selecting a different unit is itself the intent to include this row �
//     // no need to also require the checkbox to be ticked first.
//     const autoChecked = String(next) !== originalUnitId;
//     setChecked(autoChecked);
//     commit(autoChecked, next);
//   };

//  // Safe fallback using row.unit:
// const allowed = row?.allowedUoms?.length ? row.allowedUoms : (row?.unit ? [row.unit] : []);

// const options = allowed.map(u => ({
//   value: String(u.id),
//   label: u.name
// }));
//   const content = (
//     <div className="flex items-center gap-2">
//       <input
//         type="checkbox"
//         className="h-4 w-4"
//         checked={checked}
//         disabled={!canEdit}
//         onChange={handleCheck}
//       />
//       <Select
//         className="whitespace-nowrap text-xs"
//         options={options}
//         value={unitId}
//         disabled={!canEdit}
//         onChange={handleUnitChange}
//         styles={{
//           container: (provided) => ({ ...provided, width: "9rem" }),
//         }}
//       />
//     </div>
//   );

//   if (canEdit) {
//     return content;
//   }

//   return (
//     <Tooltip
//       content="Locked � stock or open procurement exists for this product"
//       placement="top"
//       arrow
//       animation="shift-away"
//       theme="dark"
//     >
//       <div>{content}</div>
//     </Tooltip>
//   );
// }

function ProductActionCell({ row, onSuccess }) {
  return (
    <div className="flex space-x-3 rtl:space-x-reverse">
      <Renderer permissions={[permissions.product.read]}>
        <Link to={`/product-details/${row?.action}`}>
          <Tooltip
            content="View"
            placement="top"
            arrow
            animation="shift-away"
            theme="success"
          >
            <button type="button" className="action-btn bg-success-600">
              <Icon icon="heroicons:eye" />
            </button>
          </Tooltip>
        </Link>
      </Renderer>
      <Renderer permissions={[permissions.product.update]}>
        <Link to={`/update-product/${row?.action}`}>
          <Tooltip
            content="Update"
            placement="top"
            arrow
            animation="shift-away"
            theme="warning"
          >
            <button type="button" className="action-btn bg-warning-600">
              <Icon icon="heroicons:pencil-square" />
            </button>
          </Tooltip>
        </Link>
      </Renderer>
      <Renderer permissions={[permissions.product.delete]}>
        <DeleteProductDialog id={row?.action} onSuccess={onSuccess} name="" />
      </Renderer>
    </div>
  );
}

const ProductImage = ({ imageUrl }) => {
  const handleImageError = (e) => {
    // Set the src to the default vector image URL
    e.target.src = defaultVector;
  };

  return (
    <div className="inline-flex items-center">
      <img
        src={imageUrl || defaultVector}
        className="h-8 w-8 flex-none rounded bg-slate-600 ltr:mr-3 rtl:ml-3"
        alt="Product"
        onError={handleImageError}
      />
    </div>
  );
};

/** TEMP: bulk UOM dropdown lists all units. Set false to restore allowedUoms/group scoping. */
const BULK_UOM_DROPDOWN_SHOW_ALL_UNITS = true;

function normalizeUnitOptions(list) {
  return (list || [])
    .map((u) => ({
      value: String(u.id ?? u.value ?? ""),
      label: u.name ?? u.label ?? "",
    }))
    .filter((o) => o.value !== "");
}

/**
 * Reads live units from unitsRef (COLUMNS are frozen via useMemo([], []) �
 * closing over React state would stay empty after first paint).
 */
function UomBulkUpdateCell({
  row,
  unitsRef,
  selectionsRef,
  onSelectionChange,
}) {
  const originalUnitId = String(row?.unitId || "");
  const [checked, setChecked] = useState(false);
  const [unitId, setUnitId] = useState(originalUnitId);
  // Bump when unitsRef gets populated so options recompute under frozen columns
  const [unitListVersion, setUnitListVersion] = useState(0);

  useEffect(() => {
    if ((unitsRef.current?.length || 0) > 0) {
      setUnitListVersion((v) => v + 1);
      return undefined;
    }
    const id = setInterval(() => {
      if ((unitsRef.current?.length || 0) > 0) {
        setUnitListVersion((v) => v + 1);
        clearInterval(id);
      }
    }, 200);
    return () => clearInterval(id);
  }, [unitsRef]);

  const options = useMemo(() => {
    const fromRef = unitsRef.current || [];
    const uomList = BULK_UOM_DROPDOWN_SHOW_ALL_UNITS
      ? fromRef
      : row?.allowedUoms?.length > 0
        ? row.allowedUoms
        : fromRef;
    return normalizeUnitOptions(uomList);
  }, [row?.allowedUoms, unitsRef, unitListVersion]);

  useEffect(() => {
    setUnitId(String(row?.unitId || ""));
    setChecked(false);
  }, [row?.unitId]);

  const canEdit = true;

  const commit = (nextChecked, nextUnitId) => {
    const isRealChange =
      nextChecked && nextUnitId && String(nextUnitId) !== originalUnitId;

    if (isRealChange) {
      selectionsRef.current[row.action] = {
        productId: row.action,
        productName: row?.productName,
        unitId: nextUnitId,
      };
    } else {
      delete selectionsRef.current[row.action];
    }
    onSelectionChange();
  };

  const handleCheck = (e) => {
    const next = e.target.checked;
    setChecked(next);
    commit(next, unitId);
  };

  const handleUnitChange = (e) => {
    // SearchableSelect sends { target: { name, value } }
    const next = e?.target?.value ?? e;
    setUnitId(next);

    const autoChecked = String(next) !== originalUnitId;
    setChecked(autoChecked);
    commit(autoChecked, next);
  };

  const content = (
    <div className="flex items-center gap-2">
      <input
        type="checkbox"
        className="h-4 w-4 rounded border-gray-300 text-green-600 focus:ring-green-500"
        checked={checked}
        disabled={!canEdit}
        onChange={handleCheck}
      />
      <div className="w-36">
        <SearchableSelect
          options={options}
          value={unitId}
          onChange={handleUnitChange}
          disabled={!canEdit}
          placeholder="Select Unit..."
          isSearchable={true}
          isClearable={false}
          menuPortalZIndex={99999}
        />
      </div>
    </div>
  );

  if (canEdit) {
    return content;
  }

  return (
    <Tooltip
      content="Locked � stock or open procurement exists for this product"
      placement="top"
      arrow
      animation="shift-away"
      theme="dark"
    >
      <div>{content}</div>
    </Tooltip>
  );
}

const ProductIndex = () => {
  const user = useSelector((state) => state.auth.user);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canPrint = authorizationService.canRender(
    [permissions.product.print],
    user?.permissions || [],
  );
  const printView = useScmSummaryPrint("product_summary_report", {
    canPrint,
    tableKey: "product-index-v2",
    fetchListPage: ({ page, limit }) =>
      new ProductService().getAll(
        filterProductId,
        filterProductName,
        filterCategoryId,
        filterSubCategoryId,
        filterChildCategoryId,
        filterStatus,
        filterOldProductId,
        page,
        limit,
      ),
  });

  const canReadPrice = authorizationService.canRender(
    [permissions.product.price],
    user?.permissions || [],
  );

  // Columns for showing data
  const COLUMNS = [
    {
      name: "#",
      cell: (_, index) => index + 1,
      sortable: true,
      width: "3.5rem",
    },

    {
      name: "Status",
      selector: (row) => row?.status,
      cell: (row) => <ProductStatusCell row={row} onSuccess={getAll} />,
    },

    {
      name: "P Id & Name",
      cell: (row) => (
        <div>
          <br />
          {row?.isSecretCode ? (
            <>
              <span className="text-sm font-semibold text-rose-700 dark:text-rose-400">
                Secret Code:
              </span>
              <div className="mt-1">
                <SecretCodeCell row={row} onSaved={getAll} />
              </div>
              {/* The API only sends the real productName / shortName of a secret
              product to users holding product.view_secret_name (they are null
              for everyone else), so authorized users see the secret code AND
              the product name; unauthorized users still see only the code. */}
              {row?.productName ? (
                <div className="mt-1">
                  <span className="text-sm font-semibold text-purple-700 dark:text-purple-400">
                    P Name: {row.productName}
                  </span>
                  {row?.shortName ? (
                    <>
                      <br />
                      <span className="text-sm text-green-700 dark:text-green-400">
                        SName: {row.shortName}
                      </span>
                    </>
                  ) : null}
                </div>
              ) : null}
            </>
          ) : (
            <>
              <span className="text-sm font-semibold text-purple-700 dark:text-purple-400">
                P Name: {row?.productName || "N/A"}
              </span>
              <br />
              <span className="text-sm text-green-700 dark:text-green-400">
                SName: {row?.shortName || "N/A"}
              </span>
            </>
          )}
          <div className="text-emerald-700 dark:text-emerald-400">
            P Id:{" "}
            {printView.renderIdentifierButton(
              { ...row, code: row?.productId },
              "font-semibold text-emerald-700 hover:text-emerald-900 hover:underline",
            )}
          </div>
        </div>
      ),
      sortable: true,
      wrap: true,
      width: "13rem",
    },

    {
      name: "UOM Update",
      cell: (row) => (
        <Renderer permissions={[permissions.product.update]}>
          <UomBulkUpdateCell
            row={row}
            unitsRef={unitsRef}
            selectionsRef={uomSelectionsRef}
            onSelectionChange={recomputeSelectedUomCount}
          />
        </Renderer>
      ),
      sortable: false,
      wrap: true,
      width: "11rem",
    },
    {
      name: "All Category",
      cell: (row) => (
        <div>
          <span className="">Cat: {row?.category || "-"}</span>
          <br />
          <span className="text-green-700 dark:text-green-400">
            Sub: {row?.subCategory || "-"}
          </span>
          <br />
          <span className="text-indigo-700 dark:text-indigo-400">
            Child: {row?.childCategory || "-"}
          </span>
        </div>
      ),
      sortable: true,
      wrap: true,
      width: "12rem",
    },

    // {
    //   name: "Product Name",
    //   selector: (row) => row?.productName,
    //   sortable: true,
    //   wrap: true,
    //   width: "10.5rem",
    // },
    {
      name: "Image",
      cell: (row) => (
        <ProductImage
          imageUrl={
            (Array.isArray(row?.multiImage) && row.multiImage.find(Boolean)) ||
            row?.image
          }
        />
      ),
    },

    ...(canReadPrice
      ? [
          {
            name: "Price",
            selector: (row) => row?.basePrice,
            sortable: true,
            wrap: true,
          },
          {
            name: "Overhead Cost",
            selector: (row) => row?.overHeadCost,
            sortable: true,
            wrap: true,
          },
        ]
      : []),

    {
      name: "MinStock",
      selector: (row) => row?.minStock,
      sortable: true,
      wrap: true,
      width: "7rem",
    },
    {
      name: "Measurement",
      cell: (row) => (
        <div>
          <span className="">U: {formatUomLabel(row)}</span>
          <br />
          <span className="text-green-700 dark:text-green-400">
            S W: {row?.sizeOrWeight || "-"}
          </span>
        </div>
      ),
      sortable: true,
      wrap: true,
      width: "7rem",
    },

    {
      name: "Old P Id",
      selector: (row) => row?.oldProductId,
      sortable: true,
      wrap: true,
      width: "8rem",
    },

    {
      name: "BATCH & WR",
      cell: (row) => (
        <div>
          <span className="">B: {row?.batchNo || "-"}</span>
          <br />
          <span className="">W: {row?.warranty || "-"}</span>
        </div>
      ),
      sortable: true,
      wrap: true,
      width: "8rem",
    },
    {
      // Every boolean product flag consolidated into one column, laid out as
      // a 2-column grid � replaces four separate columns (Is Asset,
      // Is SaleAble, SN & QR Code, RM & Scale) that were each eating a full
      // column's width for a single Yes/No value.
      name: "Flags",
      cell: (row) => (
        <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-xs">
          <span>Asset: {row?.isAsset ? "Yes" : "No"}</span>
          <span>Sale: {row?.isSaleAble ? "Yes" : "No"}</span>
          <span>RawMtl: {row?.isRawMaterial ? "Yes" : "No"}</span>
          <span>Scale: {row?.isScaleable ? "Yes" : "No"}</span>
          <span>Personal: {row?.isPersonal ? "Yes" : "No"}</span>
          <span>SN: {row?.sn ? "Yes" : "No"}</span>
          <span>QR: {row?.qrCode ? "Yes" : "No"}</span>
        </div>
      ),
      sortable: false,
      wrap: true,
      width: "10rem",
    },

    {
      name: "Description",
      selector: (row) => row?.description,
      sortable: true,
      wrap: true,
      width: "9rem",
    },
    {
      id: "attribution",
      name: "Attribution",
      sortable: false,
      grow: 0,
      minWidth: "160px",
      style: { overflow: "hidden" },
      cell: (row) => (
        <ScmAttributionCell
          record={{
            ...row,
            creator: row.creator || row.crBy,
            approver: row.approver || row.appBy,
          }}
        />
      ),
    },
    {
      name: "Action",
      selector: (row) => row?.action, // Action is id
      cell: (row) => <ProductActionCell row={row} onSuccess={getAll} />,
    },
  ]?.map((item) => ({ ...item, center: true }));

  const columns = useMemo(() => COLUMNS, []);

  // Product list
  const [products, setProducts] = useState([]);

  const [getLoading, setGetLoading] = useState(false);

  // Server-side pagination state
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(100);
  const [totalRows, setTotalRows] = useState(0);

  const { darkMode } = useSelector((state) => state.layout);

  // Auto Sidebar Collapsed
  const [isDarkMode, setIsDarkMode] = useState(false);
  const dispatch = useDispatch();

  //  Call init theme like this
  initTheme();

  // Supplementary form states
  const [companies, setCompanies] = useState([]);
  const [categories, setCategories] = useState([]);
  const [subcategories, setSubCategories] = useState([]);
  const [childcategories, setChildCategories] = useState([]);
  const [units, setUnits] = useState([]);

  // Bulk UOM update: refs so the frozen COLUMNS closures (see `useMemo(() =>
  // COLUMNS, [])` above) always read live values instead of their
  // first-render snapshot.
  const unitsRef = React.useRef([]);
  useEffect(() => {
    unitsRef.current = units;
  }, [units]);

  // JWT-only selector � fills unitsRef for UOM UPDATE (getAll may need unit.read)
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const list = await new UnitService().getSelector();
        const rawUnits = Array.isArray(list?.data)
          ? list.data
          : Array.isArray(list)
            ? list
            : [];
        const formattedUnits = normalizeUnitOptions(rawUnits);
        if (!active || formattedUnits.length === 0) return;
        unitsRef.current = formattedUnits;
        setUnits(formattedUnits);
      } catch (error) {
        console.error("Failed to load unit options:", error);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const uomSelectionsRef = React.useRef({}); // productId -> { productId, productName, unitId }
  const [selectedUomCount, setSelectedUomCount] = useState(0);
  const [bulkUomSaving, setBulkUomSaving] = useState(false);

  function recomputeSelectedUomCount() {
    setSelectedUomCount(Object.keys(uomSelectionsRef.current).length);
  }

  async function handleApplyUomChanges() {
    const entries = Object.values(uomSelectionsRef.current);

    if (entries.length === 0) {
      toast.error("Select at least one product and choose a unit first");
      return;
    }

    const confirmation = await Swal.fire({
      title: `Update unit for ${entries.length} product${entries.length > 1 ? "s" : ""}?`,
      text: "This relabels the unit across every historical record (stock, GRN, purchase orders, etc.) for each selected product. This cannot be undone.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#3085d6",
      cancelButtonColor: "#d33",
      confirmButtonText: "Yes, update",
    });

    if (!confirmation.isConfirmed) return;

    setBulkUomSaving(true);
    const svc = new ProductService();

    const results = await Promise.allSettled(
      entries.map((entry) => svc.updateUnit(entry.productId, entry.unitId)),
    );

    const failed = results
      .map((res, idx) => ({ res, entry: entries[idx] }))
      .filter(({ res }) => res.status === "rejected");

    if (failed.length === 0) {
      toast.success(
        `Unit updated for ${entries.length} product${entries.length > 1 ? "s" : ""}`,
      );
    } else {
      failed.forEach(({ res, entry }) => {
        console.error(
          `Unit change failed for product ${entry.productId} (${entry.productName}):`,
          res.reason,
        );
      });
      toast.error(
        `${entries.length - failed.length} succeeded, ${failed.length} failed. See console for details.`,
      );
    }

    uomSelectionsRef.current = {};
    recomputeSelectedUomCount();
    setBulkUomSaving(false);

    getAll(
      filterProductId,
      filterProductName,
      filterCategoryId,
      filterSubCategoryId,
      filterChildCategoryId,
      filterStatus,
      filterOldProductId,
      page,
      perPage,
    );
  }

  // Filtering state
  const [filterProductId, setFilterProductId] = useState("");
  const [filterProductName, setFilterProductName] = useState("");
  const [filterCategoryId, setFilterCategoryId] = useState("");
  const [filterSubCategoryId, setFilterSubCategoryId] = useState("");
  const [filterChildCategoryId, setFilterChildCategoryId] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterSyncing, setFilterSyncing] = useState(false);
  const [filterOldProductId, setFilterOldProductId] = useState("");
  const [tableSyncing, setTableSyncing] = useState(false);

  async function getAll(
    filterProductId,
    filterProductName,
    filterCategoryId,
    filterSubCategoryId,
    filterChildCategoryId,
    filterStatus,
    filterOldProductId,
    pageNum = page,
    pageSize = perPage,
  ) {
    setGetLoading(true);
    try {
      const result = await new ProductService().getAll(
        filterProductId,
        filterProductName,
        filterCategoryId,
        filterSubCategoryId,
        filterChildCategoryId,
        filterStatus,
        filterOldProductId,
        pageNum,
        pageSize,
      );
      setProducts(result.data);
      setTotalRows(
        resolveServerPaginationTotal({
          meta: result.meta,
          summary: result.summary,
          items: result.items ?? result.data ?? [],
        }),
      );
    } catch (err) {
      console.log(err);
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to load products",
      );
    }
    setGetLoading(false);
  }

  function handlePageChange(newPage) {
    setPage(newPage);
    getAll(
      filterProductId,
      filterProductName,
      filterCategoryId,
      filterSubCategoryId,
      filterChildCategoryId,
      filterStatus,
      filterOldProductId,
      newPage,
      perPage,
    );
  }

  function handlePerRowsChange(newPerPage, newPage) {
    setPerPage(newPerPage);
    setPage(newPage);
    getAll(
      filterProductId,
      filterProductName,
      filterCategoryId,
      filterSubCategoryId,
      filterChildCategoryId,
      filterStatus,
      filterOldProductId,
      newPage,
      newPerPage,
    );
  }

  // Helper data
  async function getSupplements() {
    const results = await Promise.allSettled([
      new CompanyService().getAll(),
      new CategoryService().getCateList(),
      new UnitService().getSelector(),
    ]);

    const [comRes, cateRes, uniRes] = results;

    if (comRes.status === "fulfilled") {
      setCompanies(
        comRes.value?.map((com) => ({
          label: com?.nameEn,
          value: com?.id,
        })) || [],
      );
    }

    if (cateRes.status === "fulfilled") {
      setCategories(
        cateRes.value?.map((cat) => ({
          label: cat?.name,
          value: cat?.id,
        })) || [],
      );
    }

    if (uniRes.status === "fulfilled") {
      const raw = Array.isArray(uniRes.value?.data)
        ? uniRes.value.data
        : Array.isArray(uniRes.value)
          ? uniRes.value
          : [];
      const formatted = normalizeUnitOptions(raw);
      if (formatted.length > 0) {
        unitsRef.current = formatted;
        setUnits(formatted);
      }
    }
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const params = filterCategoryId
          ? { categoryId: filterCategoryId, status: "active" }
          : { status: "active" };
        const list = await new SubCategoryService().getSelector(params);
        if (!active) return;
        setSubCategories(
          list?.map((sub) => ({
            label: sub?.subCategoryName,
            value: sub?.id,
          })) || [],
        );
      } catch (err) {
        console.log(err);
      }
    })();
    return () => {
      active = false;
    };
  }, [filterCategoryId]);

  // Child Category depends on Category + Sub Category
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const params = { status: "active" };
        if (filterCategoryId) params.categoryId = filterCategoryId;
        if (filterSubCategoryId) params.subCategoryId = filterSubCategoryId;
        const list = await new ChildCategoryService().getSelector(params);
        if (!active) return;
        setChildCategories(
          list?.map((chi) => ({
            label: chi?.childCategoryName,
            value: chi?.id,
          })) || [],
        );
      } catch (err) {
        console.log(err);
      }
    })();
    return () => {
      active = false;
    };
  }, [filterCategoryId, filterSubCategoryId]);

  const [productSelectorOptions, setProductSelectorOptions] = useState([]);
  const [productSelectorLoading, setProductSelectorLoading] = useState(false);

  // useEffect(() => {
  //   let active = true;
  //   (async () => {
  //     setProductSelectorLoading(true);
  //     try {
  //       const params = { status: filterStatus || "" };
  //       if (filterCategoryId) params.categoryId = filterCategoryId;
  //       if (filterSubCategoryId) params.subCategoryId = filterSubCategoryId;
  //       if (filterChildCategoryId) params.childCategoryId = filterChildCategoryId;

  //       const result = await new ProductService().getSelector(params);
  //       if (!active) return;

  //       setProductSelectorOptions(
  //         (result?.data || []).map((p) => ({
  //           value: p?.productId,
  //           label: `${p?.productName || "Unnamed"} � ${p?.productId || ""}`,
  //         }))
  //       );
  //     } catch (err) {
  //       console.log(err);
  //     } finally {
  //       if (active) setProductSelectorLoading(false);
  //     }
  //   })();
  //   return () => { active = false; };
  // }, [filterCategoryId, filterSubCategoryId, filterChildCategoryId, filterStatus]);

  // Runs once, to get data

  const [productSearchTerm, setProductSearchTerm] = useState("");

  useEffect(() => {
    let active = true;
    setProductSelectorLoading(true);

    const handle = setTimeout(async () => {
      try {
        const params = {
          status: filterStatus || "",
          search: productSearchTerm,
        };
        if (filterCategoryId) params.categoryId = filterCategoryId;
        if (filterSubCategoryId) params.subCategoryId = filterSubCategoryId;
        if (filterChildCategoryId)
          params.childCategoryId = filterChildCategoryId;

        const result = await new ProductService().getSelector(params);
        if (!active) return;

        setProductSelectorOptions(
          (result?.data || []).map((p) => ({
            value: p?.productId,
            label: `${p?.productName || "Unnamed"} � ${p?.productId || ""}`,
          })),
        );
      } catch (err) {
        console.log(err);
      } finally {
        if (active) setProductSelectorLoading(false);
      }
    }, 300); // debounce keystrokes

    return () => {
      active = false;
      clearTimeout(handle);
    };
  }, [
    filterCategoryId,
    filterSubCategoryId,
    filterChildCategoryId,
    filterStatus,
    productSearchTerm,
  ]);

  useEffect(() => {
    getAll();
    getSupplements();
  }, []);

  const syncProductFilters = async () => {
    setFilterSyncing(true);
    try {
      await getSupplements();
    } finally {
      setFilterSyncing(false);
    }
  };

  const handleCategoryChange = (val) => {
    setFilterCategoryId(val);
    setFilterSubCategoryId("");
    setFilterChildCategoryId("");
    setFilterProductId(""); // add
  };

  const handleSubCategoryChange = (val) => {
    setFilterSubCategoryId(val);
    setFilterChildCategoryId("");
    setFilterProductId(""); // add
  };

  const handleChildCategoryChange = (val) => {
    setFilterChildCategoryId(val);
    setFilterProductId(""); // add
  };

  const syncProductTable = async () => {
    setTableSyncing(true);
    try {
      await getAll(
        filterProductId,
        filterProductName,
        filterCategoryId,
        filterSubCategoryId,
        filterChildCategoryId,
        filterStatus,
        filterOldProductId,
        page,
        perPage,
      );
    } finally {
      setTableSyncing(false);
    }
  };

  const data = useMemo(
    () =>
      products?.map((pro) => ({
        ...pro,
        company: pro?.company?.nameEn,
        category: pro?.category?.name,
        subCategory: pro?.subCategory?.subCategoryName,
        childCategory: pro?.childCategory?.childCategoryName,
        brand: pro?.brand?.name || pro?.brand || "-",
        unit: pro?.unit?.name,
        unitId: pro?.unitId ?? pro?.unit?.id ?? null,
        canEditUom: pro?.canEditUom === true,
        action: pro?.id,
        status: {
          id: pro?.id,
          status: pro?.status,
        },
      })),
    [products],
  );

  // Modal states
  const [showCreateModal, setShowCreateModal] = useState(false);

  // UX state, for alerts and others
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [valMsgs, setValMsgs] = useState({});

  const approvedCount = data.filter(
    (product) =>
      String(product?.status?.status || "").toLowerCase() === "approved",
  ).length;
  const saleableCount = data.filter((product) =>
    Boolean(product?.isSaleAble),
  ).length;
  const brandCoverageCount = data.filter(
    (product) => String(product?.brand || "").trim() && product?.brand !== "-",
  ).length;
  const imageCoverageCount = data.filter(
    (product) =>
      (Array.isArray(product?.multiImage) &&
        product.multiImage.some(Boolean)) ||
      String(product?.image || "").trim(),
  ).length;
  const focusProduct = data[0] || null;

  const handleSearch = () => {
    setPage(1);
    getAll(
      filterProductId,
      filterProductName,
      filterCategoryId,
      filterSubCategoryId,
      filterChildCategoryId,
      filterStatus,
      filterOldProductId,
      1,
      perPage,
    );
  };

  const handleReset = () => {
    setFilterProductId("");
    setFilterProductName("");
    setFilterCategoryId("");
    setFilterSubCategoryId("");
    setFilterChildCategoryId("");
    setFilterStatus("");
    setFilterOldProductId("");
    setPage(1);
    getAll("", "", "", "", "", "", "", 1, perPage);
  };

  const filterBar = (
    <ScmFilterBar
      title="Product filters"
      description="Filter products by name, product id, hierarchy, and approval state without leaving the table surface."
      search={filterProductName}
      onSearchChange={setFilterProductName}
      searchLabel="Product name"
      placeholder="Search product name or short name..."
      onSearch={handleSearch}
      onReset={handleReset}
      onSync={syncProductFilters}
      syncing={filterSyncing}
      syncDisabled={filterSyncing}
      syncLabel="Sync product filter lookups"
      actionSlot={<ExportCSV data={products} />}
    >
      {/* <div className="min-w-0">
        <label htmlFor="productFilterIdField" className={SCM_FILTER_LABEL_CLASSNAME}>Product ID</label>
        <input
          id="productFilterIdField"
          type="text"
          placeholder="Filter by product id"
          value={filterProductId}
          onChange={(event) => setFilterProductId(event.target.value)}
          className="h-[30px] w-full rounded border ..."
        />
      </div> */}
      <div className="min-w-0">
        <label
          htmlFor="productFilterOldProductIdField"
          className={SCM_FILTER_LABEL_CLASSNAME}
        >
          Old Product ID
        </label>
        <input
          id="productFilterOldProductIdField"
          type="text"
          placeholder="Filter by old product id"
          value={filterOldProductId}
          onChange={(event) => setFilterOldProductId(event.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleSearch();
            }
          }}
          className="h-[30px] w-full rounded border border-slate-300 px-2 text-sm dark:border-slate-600 dark:bg-slate-900"
        />
      </div>
      <div className="min-w-0">
        <label
          htmlFor="productFilterCategoryField"
          className={SCM_FILTER_LABEL_CLASSNAME}
        >
          Category
        </label>
        <ScmSearchableSelect
          inputId="productFilterCategoryField"
          value={filterCategoryId}
          onChange={handleCategoryChange}
          options={categories}
          placeholder="All categories"
        />
      </div>
      <div className="min-w-0">
        <label
          htmlFor="productFilterSubCategoryField"
          className={SCM_FILTER_LABEL_CLASSNAME}
        >
          Sub Category
        </label>
        <ScmSearchableSelect
          inputId="productFilterSubCategoryField"
          value={filterSubCategoryId}
          onChange={handleSubCategoryChange}
          options={subcategories}
          placeholder="All sub-categories"
        />
      </div>
      <div className="min-w-0">
        <label
          htmlFor="productFilterChildCategoryField"
          className={SCM_FILTER_LABEL_CLASSNAME}
        >
          Child Category
        </label>
        <ScmSearchableSelect
          inputId="productFilterChildCategoryField"
          value={filterChildCategoryId}
          onChange={handleChildCategoryChange}
          options={childcategories}
          placeholder="All child categories"
        />
      </div>
      <div className="min-w-0">
        <label
          htmlFor="productFilterProductField"
          className={SCM_FILTER_LABEL_CLASSNAME}
        >
          Product
        </label>
        <SearchableSelect
          inputId="productFilterProductField"
          value={filterProductId}
          onChange={(event) => setFilterProductId(event.target.value)}
          onInputChange={(input, actionMeta) => {
            if (actionMeta.action === "input-change") {
              setProductSearchTerm(input);
            }
          }}
          filterOption={() => true}
          options={productSelectorOptions}
          placeholder={
            productSelectorLoading
              ? "Loading products..."
              : "Search products..."
          }
          isLoading={productSelectorLoading}
        />
      </div>
      <div className="min-w-0">
        <label
          htmlFor="productFilterStatusField"
          className={SCM_FILTER_LABEL_CLASSNAME}
        >
          Status
        </label>
        <ScmSearchableSelect
          inputId="productFilterStatusField"
          value={filterStatus}
          onChange={setFilterStatus}
          options={[
            { value: "approved", label: "Approved" },
            { value: "declined", label: "Declined" },
            { value: "pending", label: "Pending" },
          ]}
          placeholder="All statuses"
        />
      </div>
    </ScmFilterBar>
  );

  const pageActions = (
    <>
      {selectedUomCount > 0 && (
        <Renderer permissions={[permissions.product.update]}>
          <Button
            text={
              bulkUomSaving
                ? "Updating..."
                : `Apply Unit Changes (${selectedUomCount})`
            }
            icon="heroicons:arrow-path"
            className="btn-sm bg-indigo-600 text-white"
            onClick={handleApplyUomChanges}
            disabled={bulkUomSaving}
          />
        </Renderer>
      )}
      {printView.showPrintView ? (
        <PrintOrientationToggle
          value={printView.printOrientation}
          onChange={printView.setPrintOrientation}
        />
      ) : null}
      <Renderer permissions={[permissions.product.print]}>
        <Button
          text={printView.showPrintView ? "Back to Table" : "Print Report"}
          icon={
            printView.showPrintView
              ? "heroicons:table-cells"
              : "heroicons:printer"
          }
          className="btn-sm bg-slate-900 text-white dark:bg-slate-700"
          onClick={printView.toggleSummaryView}
        />
      </Renderer>
      <Renderer permissions={[permissions.product.create]}>
        <Link to="/product-create-form">
          <Button
            text="Add Product"
            icon="heroicons:plus"
            className="btn-sm bg-primary-500"
          />
        </Link>
      </Renderer>
    </>
  );

  const sideContent = (
    <>
      <ScmWorkspacePanel
        eyebrow="Page scope"
        title="Current page pulse"
        description="These metrics describe the currently loaded page inside the server-side result set."
        onSync={syncProductTable}
        syncing={tableSyncing}
        syncDisabled={getLoading || tableSyncing}
        syncLabel="Sync product page"
      >
        <div className="space-y-3">
          <div className="rounded-[18px] border border-emerald-200/80 bg-emerald-50/90 p-3 dark:border-emerald-900/40 dark:bg-emerald-950/20">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">
              Approved on page
            </p>
            <p className="mt-1 text-2xl font-black text-emerald-950 dark:text-emerald-100">
              {approvedCount}
            </p>
            <p className="mt-1 text-xs text-emerald-900/80 dark:text-emerald-100/80">
              Approved products visible in the current page window.
            </p>
          </div>
          <div className="rounded-[18px] border border-cyan-200/80 bg-cyan-50/90 p-3 dark:border-cyan-900/40 dark:bg-cyan-950/20">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-cyan-700 dark:text-cyan-300">
              Saleable on page
            </p>
            <p className="mt-1 text-2xl font-black text-cyan-950 dark:text-cyan-100">
              {saleableCount}
            </p>
            <p className="mt-1 text-xs text-cyan-900/80 dark:text-cyan-100/80">
              Products flagged as saleable inside the visible page.
            </p>
          </div>
        </div>
      </ScmWorkspacePanel>

      <ScmWorkspacePanel
        eyebrow="Spotlight"
        title="Lead product"
        description="The first row currently loaded after applying the active server-side filters."
      >
        <div className="rounded-[18px] border border-slate-200/80 bg-slate-50/90 p-3 dark:border-slate-700/70 dark:bg-slate-950/40">
          <p className="text-sm font-bold text-slate-900 dark:text-white">
            {focusProduct?.productName || "No visible product"}
          </p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            {focusProduct?.productId || "-"} |{" "}
            {focusProduct?.brand || "No brand"}
          </p>
          <p className="mt-2 text-xs leading-5 text-slate-600 dark:text-slate-300">
            {focusProduct?.company || "Company not assigned"} |{" "}
            {focusProduct?.category || "No category"}
          </p>
        </div>
        <div className="mt-3 rounded-[18px] border border-amber-200/80 bg-amber-50/90 p-3 dark:border-amber-900/40 dark:bg-amber-950/20">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">
            Coverage on page
          </p>
          <p className="mt-1 text-sm font-semibold text-amber-950 dark:text-amber-100">
            {brandCoverageCount} with brands | {imageCoverageCount} with images
          </p>
          <p className="mt-1 text-xs text-amber-900/80 dark:text-amber-100/80">
            Lookup inventory: {categories.length} categories,{" "}
            {subcategories.length} sub-categories, {childcategories.length}{" "}
            child categories.
          </p>
        </div>
      </ScmWorkspacePanel>
    </>
  );

  const statusFilterOptions = {
    approved: "Approved",
    declined: "Declined",
    pending: "Pending",
  };

  const printSearchCriteria = useMemo(() => {
    const categoryLabel = categories.find(
      (c) => String(c.value) === String(filterCategoryId),
    )?.label;
    const subCategoryLabel = subcategories.find(
      (c) => String(c.value) === String(filterSubCategoryId),
    )?.label;
    const childCategoryLabel = childcategories.find(
      (c) => String(c.value) === String(filterChildCategoryId),
    )?.label;
    const productLabel = productSelectorOptions.find(
      (p) => String(p.value) === String(filterProductId),
    )?.label;

    return {
      "Product Name": filterProductName || "",
      Product: productLabel || filterProductId || "",
      Category: categoryLabel || "",
      "Sub Category": subCategoryLabel || "",
      "Child Category": childCategoryLabel || "",
      Status: statusFilterOptions[filterStatus] || filterStatus || "",
    };
  }, [
    filterProductName,
    filterProductId,
    filterCategoryId,
    filterSubCategoryId,
    filterChildCategoryId,
    filterStatus,
    categories,
    subcategories,
    childcategories,
    productSelectorOptions,
  ]);

  const tableContent = printView.showPrintView ? (
    <DocumentPdfViewerPanel
      documentType="product_summary_report"
      rows={resolvePrintRows(printView, data)}
      printRecord={printView.generatedPrintRecord}
      loading={resolvePrintLoading(printView)}
      fetchProgress={printView.printFetchProgress}
      orientation={printView.printOrientation}
      visibleColumnLabels={printView.visibleColumnLabels}
      onGenerateBarcode={() =>
        printView.generateSummaryBarcode(
          printView.printRows.length ? printView.printRows : data,
          {
            orientation: printView.printOrientation,
            searchCriteria: printSearchCriteria,
          },
        )
      }
    />
  ) : (
    <DataTable
      title="Product registry"
      description="Compact product master with server-side pagination, hierarchy filters, and direct access to detail and update actions."
      columns={columns}
      data={data}
      loading={getLoading}
      onSync={syncProductTable}
      syncing={tableSyncing}
      syncDisabled={getLoading || tableSyncing}
      syncLabel="Sync product table"
      tableKey="product-index-v2"
      pagination
      paginationServer
      paginationDefaultPage={page}
      paginationTotalRows={totalRows}
      onChangePage={handlePageChange}
      onChangeRowsPerPage={handlePerRowsChange}
      paginationRowsPerPageOptions={[100, 150, 200]}
      paginationPerPage={perPage}
      fixedHeader
      fixedHeaderScrollHeight="800px"
    />
  );

  // --------------------------------------Auto Sidebar Collapsed--------------------------------------------
  useEffect(() => {
    dispatch(handleSidebarCollapsed(true));
    setIsDarkMode(
      window.matchMedia &&
        window.matchMedia("(prefers-color-scheme: dark)").matches,
    );
    return () => {
      dispatch(handleSidebarCollapsed(false));
    };
  }, [dispatch]);

  return (
    <div className="w-full min-w-0">
      <ScmWorkspaceShell
        title="Product"
        subtitle="Compact product registry aligned to the current-stock page with server-side filters and denser first-viewport visibility."
        pageActions={pageActions}
        heroTitle="Product control room"
        heroDescription="The product page now keeps search, hierarchy filters, pagination-driven KPIs, print, export, and create access within a tighter current-stock-style workspace."
        chips={[
          { label: `${totalRows} total matches`, tone: "slate" },
          { label: `${data.length} rows on page ${page}`, tone: "cyan" },
          { label: `${approvedCount} approved on page`, tone: "emerald" },
        ]}
        stats={[
          {
            title: "Total matches",
            value: totalRows,
            note: "Server-side result count for the active filter scope.",
            tone: "slate",
          },
          {
            title: "Page rows",
            value: data.length,
            note: `Rows currently loaded at ${perPage} per page.`,
            tone: "cyan",
          },
          {
            title: "Approved on page",
            value: approvedCount,
            note: "Visible products already approved for use.",
            tone: "emerald",
          },
          {
            title: "Saleable on page",
            value: saleableCount,
            note: "Visible rows flagged as saleable.",
            tone: "amber",
          },
        ]}
        filterBar={printView.showPrintView ? null : filterBar}
        mainContent={tableContent}
        sideContent={printView.showPrintView ? null : sideContent}
        onSync={syncProductTable}
        syncing={tableSyncing}
        syncDisabled={getLoading || tableSyncing}
        syncLabel="Sync product workspace"
      />

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="product_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
        visibleColumnLabels={printView.visibleColumnLabels}
      />
    </div>
  );
};
export default ProductIndex;
