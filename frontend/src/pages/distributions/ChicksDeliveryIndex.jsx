import React, { useState, useMemo, useEffect, useCallback } from "react";
import Select from "@/components/ui/Select";
import Button from "@/components/ui/Button";
import ReactSelect from "react-select";
import Flatpickr from "react-flatpickr";
import { Link, useNavigate } from "react-router-dom";
// New data table
import { useSelector } from "react-redux";
//  for CSV
import ExportCSV from "@/components/ui/data-table-component/ExportCSV";
import ChicksDeliveryDetailsTable from "@/components/encaps/distributions/distribution/ChicksDeliveryDetailsTable";

// Services
import DealerService from "@/services/DealerService";
import ChicksSaleService from "@/services/ChicksSaleService";
import VehicleService from "@/services/VehicleService";

import Renderer from "@/components/ui/authorization/Renderer";
import permissions from "@/constant/permissions";
import dayjs from "dayjs";
import QSURL from "@/services/QSURL";
import useWidth from "@/hooks/useWidth";
// Redux
import { handleSidebarCollapsed } from "@/store/layout";
import { useDispatch } from "react-redux";
import ChildCategoryService from "@/services/ChildCategoryService";
import ProductService from "@/services/ProductService";
import { FiRotateCw } from "react-icons/fi";
import ChicksDeliveryService from "@/services/ChicksDeliveryService";
import RouteService from "@/services/RouteService";
import ChicksDistributionDataTable from "@/pages/distributions/ChicksDistributionDataTable.jsx";
import TodayTotal from "@/pages/distributions/TodayTotal.jsx";

const asBool = (v) => {
  if (v === true || v === false) return v;
  if (typeof v === "string") return v.toLowerCase() === "true";
  if (typeof v === "number") return v === 1;
  return null;
};

const ChicksDeliveryIndex = () => {
  const [pagination, setPagination] = useState({
    first: 0, // Offset of first record
    rows: 50, // Number of rows per page
    page: 0, // 0-based page for UI
    totalRecords: 0, // Total number of records
    totalPages: 1, // Total number of pages
    sortField: null,
    sortOrder: null,
    multiSortMeta: [],
    filters: null,
  });

  // delivery list
  const [deliveries, setDeliveries] = useState([]);
  const [getLoading, setGetLoading] = useState(false);
  const [selectedRoutes, setSelectedRoutes] = useState([]); // multi-select

  const { darkMode } = useSelector((state) => state.layout);
  const { width } = useWidth();
  const dispatch = useDispatch();

  const switchTheme = (theme) => {
    const existingThemeLink = document.getElementById("theme-link");
    if (existingThemeLink) existingThemeLink.remove();

    const link = document.createElement("link");
    link.id = "theme-link";
    link.rel = "stylesheet";
    link.href = theme;
    document.head.appendChild(link);
  };

  useEffect(() => {
    if (darkMode) {
      switchTheme(
        "https://cdn.jsdelivr.net/npm/primereact/resources/themes/lara-dark-indigo/theme.css",
      );
    } else {
      switchTheme(
        "https://cdn.jsdelivr.net/npm/primereact/resources/themes/lara-light-indigo/theme.css",
      );
    }
  }, [darkMode]);

  // ===== Filters =====
  const [dealers, setDealers] = useState([]);
  const [roads, setRoads] = useState([]);
  const [chicksorders, setChicksOrders] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [products, setProducts] = useState([]);
  const [pId, setPId] = useState("");
  const [childCategories, setChildCategories] = useState([]);
  const [childCategoryId, setChildCategoryId] = useState("");

  const [details, setDetails] = useState(null);
  const [isDarkMode, setIsDarkMode] = useState(false);

  const [selectedItems, setSelectedItems] = useState([]);

  const [filterDealer, setFilterDealer] = useState(null);
  const [filterSaleOrder, setFilterSaleOrder] = useState(null);
  const [filterChildCategory, setFilterChildCategoryId] = useState(null);
  const [filterProduct, setFilterProductId] = useState(null);
  const [filterStatus, setFilterStatus] = useState("");
  const [start, setStart] = useState(null);
  const [end, setEnd] = useState(dayjs());

  // ===== API helpers =====
  async function getOne(id) {
    try {
      const data = await new ChicksDeliveryService().getOne(id);
      setDetails(data);
    } catch (err) {
      console.log(err);
    }
  }

  // QUERY Builder (always object!)
  const makeQuery = useCallback(
    (page = 1, limit = pagination.rows) => ({
      dealerId: filterDealer?.value || "",
      saleId: filterSaleOrder?.value || "",
      pId: filterProduct?.value || "",
      childCategoryId: filterChildCategory?.value || "",
      routeId: selectedRoutes?.length ? selectedRoutes.map((r) => r.value) : "",
      startDate: start ? dayjs(start).format("YYYY-MM-DD") : "",
      endDate: end ? dayjs(end).format("YYYY-MM-DD") : "",
      status: filterStatus || "",
      limit,
      page,
    }),
    [
      filterDealer,
      filterSaleOrder,
      filterProduct,
      filterChildCategory,
      selectedRoutes,
      start,
      end,
      filterStatus,
      pagination.rows,
    ],
  );

  // Main loader (uses object-based service.getAll)
  const loadDeliveries = useCallback(
    async (page = 1, limit = 50, overrides = {}) => {
      setGetLoading(true);
      try {
        const query = { ...makeQuery(page, limit), ...overrides };
        const response = await new ChicksDeliveryService().getAll(query);

        setDeliveries(response.mergedData);
        setPagination((prev) => ({
          ...prev,
          totalRecords: response.total,
          totalPages: Math.ceil(response.total / limit),
          first: (page - 1) * limit, // Calculate offset
          rows: limit,
          page: page - 1, // Convert to 0-based index
        }));
      } catch (err) {
        console.error("Error loading deliveries:", err);
        // Consider adding error state handling here
      } finally {
        setGetLoading(false);
      }
    },
    [makeQuery],
  );

  // // Add this useEffect to reload data when filters change
  // useEffect(() => {
  //   // Reset to first page when filters change
  //   setPagination((prev) => ({ ...prev, first: 0, page: 0 }));
  //   loadDeliveries(1, pagination.rows);
  // }, [
  //   filterDealer,
  //   filterSaleOrder,
  //   filterChildCategory,
  //   filterProduct,
  //   filterStatus,
  //   start,
  //   end,
  //   selectedRoutes,
  // ]);

  // Supplementary dropdown data
  async function getSupplements() {
    const results = await Promise.allSettled([
      new DealerService().getFeedDealList(),
      new ChicksSaleService().getChicksOrderList(),
      new ProductService().getChildCateProApproveList(),
      new ChildCategoryService().getChicksChildCateList(),
      new RouteService().getRouteActiveList(),
      new VehicleService().getAll(),
    ]);

    const [dealRes, orderRes, proRes, chiRes, rdRes, vhRes] = results;

    if (dealRes.status === "fulfilled") {
      setDealers((dealRes.value || []).map((del) => ({
        label: `${del?.tradeName} (${del?.dealerCode})`,
        value: del?.id,
      })));
    }

    if (orderRes.status === "fulfilled") {
      setChicksOrders((orderRes.value || []).map((sr) => ({
        label: `(${sr?.chicksId}) (${sr?.dealer?.dealerCode}) ${sr?.dealer?.tradeName}-${sr?.dealer?.phone}-${sr?.dealer?.zoneName}`,
        value: sr?.id,
      })));
    }

    if (proRes.status === "fulfilled") {
      setProducts((proRes.value || []).map((pro) => ({
        label: pro?.productName,
        value: pro?.id,
        childCateId: pro?.childCategoryId,
        childCateName: pro?.childCategoryName,
      })));
    }

    if (chiRes.status === "fulfilled") {
      setChildCategories((chiRes.value || []).map((chi) => ({
        label: `${chi?.childCategoryName}-(${chi?.subCategoryName})`,
        value: chi?.id,
      })));
    }

    if (rdRes.status === "fulfilled") {
      setRoads((rdRes.value || []).map((rut) => ({
        label: rut?.name,
        value: rut?.id,
      })));
    }

    if (vhRes.status === "fulfilled") {
      setVehicles((vhRes.value || []).map((vhc) => ({
        label: vhc?.vehicleNo,
        value: vhc?.id,
      })));
    }
  }

  // Initial load
  useEffect(() => {
    loadDeliveries(1, 50);
    getSupplements();
    dispatch(handleSidebarCollapsed(true));
    setIsDarkMode(
      window.matchMedia &&
        window.matchMedia("(prefers-color-scheme: dark)").matches,
    );
    return () => {
      dispatch(handleSidebarCollapsed(false));
    };
  }, []);

  const normalizeRow = (row) => {
    const first = row?.deliveries?.[0];
    const base = row?.mainDelivery || first || row;

    const dealer = row?.dealer || base?.dealer;
    const chicks = row?.chicks || base?.chicks;
    const road = row?.road || base?.road;
    const vehicle = row?.vehicle || base?.vehicle;
    const sector = row?.sector || base?.sector;

    return {
      ...row,

      // ids & dates
      id: row?.id ?? base?.id ?? row?.saleId,
      invoiceDate:
        row?.invoiceDate ?? row?.lastInvoiceDate ?? base?.invoiceDate ?? null,
      deliveryDate: row?.deliveryDate ?? base?.deliveryDate ?? null,

      // display fields
      dealer: {
        name: dealer
          ? `${dealer?.tradeName ?? ""} (${dealer?.dealerCode ?? ""})`
          : "",
      },
      chicks: chicks?.chicksId ?? chicks ?? "",
      sector: sector?.name ?? sector ?? "",
      road: road?.name ?? road ?? "",
      vehicle:
        typeof vehicle === "object"
          ? (vehicle?.vehicleNo ?? "")
          : (vehicle ?? ""),

      // ✅ the ones you said missing
      isOurEmployee: row?.isOurEmployee ?? base?.isOurEmployee ?? null,
      outDriverInfo: row?.outDriverInfo ?? base?.outDriverInfo ?? null,
      isOutDriver: row?.isOutDriver ?? base?.isOutDriver ?? null,
      receiverType: row?.receiverType ?? base?.receiverType ?? "",
      recName: row?.recName ?? base?.recName ?? "",
      recPhone: row?.recPhone ?? base?.recPhone ?? "",
      dAddress: row?.dAddress ?? base?.dAddress ?? "",
      note: row?.note ?? base?.note ?? "",
      crBy: row?.crBy ?? base?.crBy ?? "",
      appBy: row?.appBy ?? base?.appBy ?? "",
      deliveryBy: row?.deliveryBy ?? base?.deliveryBy ?? "",
      outSideVehicleInfo:
        row?.outSideVehicleInfo ?? base?.outSideVehicleInfo ?? "",

      // details & status
      delivery_details: row?.delivery_details ?? base?.delivery_details ?? [],
      status: {
        id: row?.id ?? base?.id ?? row?.saleId,
        status: row?.status ?? base?.status ?? "pending",
      },

      // for Action column
      action: row?.id ?? base?.id ?? row?.saleId,
    };
  };

  // Data massage for table
  const data = useMemo(
    () => (deliveries || []).map(normalizeRow),
    [deliveries],
  );

  // Product list filtered by child category
  const filteredProducts = useMemo(() => {
    const filtered = products.filter(
      (pro) =>
        pro.childCateId === (filterChildCategory?.value || childCategoryId),
    );
    return filtered;
  }, [products, filterChildCategory, childCategoryId]);

  useEffect(() => {
    if (filterChildCategory) {
      setFilterProductId(null);
    }
  }, [filterChildCategory]);

  const handleResetFilters = () => {
    setFilterDealer(null);
    setFilterSaleOrder(null);
    setFilterChildCategoryId(null);
    setFilterProductId(null);
    setFilterStatus("");
    setStart(null);
    setEnd(dayjs());

    setSelectedRoutes([]); // <-- route reset

    setPagination({
      first: 0,
      rows: 50,
      page: 0,
      totalRecords: 0,
    });

    // fresh load
    loadDeliveries(1, 50, { routeId: "" });
  };

  return (
    <div>
      <h5>Search Chicks Distribution</h5>
      {/* Filters */}
      <div className="my-4 grid grid-cols-1 gap-2 rounded-xl border-[1px] border-primary-500 p-4 shadow-neutral-400 md:grid-cols-4">
        <div className="z-20">
          <label className="form-label">Dealer</label>
          <ReactSelect
            className="react-select"
            classNamePrefix="select"
            options={dealers}
            value={filterDealer}
            onChange={setFilterDealer}
          />
        </div>

        <div className="z-10">
          <label className="form-label">Chicks Order</label>
          <ReactSelect
            className="react-select"
            classNamePrefix="select"
            options={chicksorders}
            value={filterSaleOrder}
            onChange={setFilterSaleOrder}
          />
        </div>

        <div className="z-10">
          <label className="form-label">Child Category</label>
          <ReactSelect
            className="react-select"
            classNamePrefix="select"
            options={childCategories}
            value={filterChildCategory}
            onChange={(selected) => {
              setFilterChildCategoryId(selected);
              setChildCategoryId(selected?.value || "");
              setFilterProductId(null);
            }}
          />
        </div>

        <div className="z-10">
          <label className="form-label">Product</label>
          <ReactSelect
            className="react-select"
            classNamePrefix="select"
            options={filteredProducts}
            value={filterProduct}
            onChange={setFilterProductId}
          />
        </div>
        <div className="z-10">
          <label className="form-label">Road</label>
          <ReactSelect
            isMulti
            className="react-select"
            classNamePrefix="select"
            options={roads}
            value={selectedRoutes}
            onChange={setSelectedRoutes}
          />
        </div>

        <Select
          label={"Status"}
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          options={[
            { label: "Pending", value: "pending" },
            { label: "Approved", value: "approved" },
            { label: "Delivered", value: "delivered" },
            { label: "Declined", value: "cancelled" },
          ]}
          className="my-2"
        />

        <div>
          <label className="form-label">Start date</label>
          <Flatpickr
            value={start}
            placeholder="YYYY-MM-DD"
            options={{
              dateFormat: "Y-m-d",
            }}
            className="flatpickr-input w-full rounded border border-gray-600 bg-transparent px-2 py-1.5 hover:border-gray-400"
            onChange={(date) => setStart(date)}
          />
        </div>

        <div>
          <label className="form-label">End date</label>
          <Flatpickr
            value={end}
            placeholder="YYYY-MM-DD"
            options={{
              dateFormat: "Y-m-d",
            }}
            className="flatpickr-input w-full rounded border border-gray-600 bg-transparent px-2 py-1.5 hover:border-gray-400"
            onChange={(date) => setEnd(date)}
          />
        </div>

        <div className="mt-2 flex flex-wrap items-end gap-2">
          <Button
            className="btn-sm flex items-center justify-center gap-2 rounded-lg bg-gradient-to-br from-purple-600 to-blue-500 px-5 py-2 text-sm font-medium text-white transition-all duration-150 hover:bg-gradient-to-bl focus:outline-none focus:ring-4 focus:ring-blue-300 dark:focus:ring-blue-800"
            isLoading={getLoading}
            disabled={getLoading}
            onClick={() => {
              setPagination((prev) => ({ ...prev, first: 0, page: 0 }));
              loadDeliveries(1, pagination.rows);
            }}
          >
            Search
          </Button>

          <Button
            className="btn-sm flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-purple-500 via-purple-600 to-purple-700 px-5 py-2 text-sm font-medium text-white transition-all duration-150 hover:bg-gradient-to-br focus:outline-none focus:ring-4 focus:ring-purple-300 dark:focus:ring-purple-800"
            onClick={handleResetFilters}
          >
            <FiRotateCw className="text-base" />
            Reset
          </Button>
        </div>
      </div>
      {/* Header actions */}
      <div className="my-2 flex justify-end gap-4">
        <Renderer permissions={[permissions.chicksDistribution.print]}>
          <Link
            to={new QSURL("/_print/c-delivery-print")
              .append("filterDealer", filterDealer?.value)
              .append("filterSaleOrder", filterSaleOrder?.value)
              .append("filterChildCategory", filterChildCategory?.value)
              .append("filterProduct", filterProduct?.value)
              .append("filterStatus", filterStatus)
              .append("start", start ? dayjs(start).format("YYYY-MM-DD") : "")
              .append("end", end ? dayjs(end).format("YYYY-MM-DD") : "")
              .append(
                "routeId",
                selectedRoutes?.length
                  ? selectedRoutes.map((r) => r.value).join(",")
                  : "",
              )
              .append("page", (pagination.page ?? 0) + 1) // 1-based
              .append("limit", pagination.rows) // rows per page
              .get()}
          >
            <Button
              text={"print Delivery"}
              icon={"heroicons:printer"}
              className="btn-sm bg-success-600 text-white"
            />
          </Link>
        </Renderer>
        <Renderer permissions={[permissions.chicksDistribution.print]}>
          <Link
            to={new QSURL("/_print/c-hatchery-print")
              .append("filterDealer", filterDealer?.value)
              .append("filterSaleOrder", filterSaleOrder?.value)
              .append("filterChildCategory", filterChildCategory?.value)
              .append("filterProduct", filterProduct?.value)
              .append("filterStatus", filterStatus)
              .append("start", start ? dayjs(start).format("YYYY-MM-DD") : "")
              .append("end", end ? dayjs(end).format("YYYY-MM-DD") : "")
              .append(
                "routeId",
                selectedRoutes?.length
                  ? selectedRoutes.map((r) => r.value).join(",")
                  : "",
              )
              .append("page", (pagination.page ?? 0) + 1) // 1-based
              .append("limit", pagination.rows) // rows per page
              .get()}
          >
            <Button
              text={"print Hatchery"}
              icon={"heroicons:printer"}
              className="btn-sm bg-purple-700 text-white"
            />
          </Link>
        </Renderer>

        <Renderer permissions={[permissions.chicksDistribution.create]}>
          <Link to="/cd-info">
            <Button
              text={"Update Driver Info"}
              icon={"heroicons:pencil-square"}
              className="btn-sm bg-warning-500 text-white"
            />
          </Link>
        </Renderer>
      </div>

      {/* Total Distribution for today */}
      <TodayTotal data={data} />

      {/*  Chicks Distribution Data Table */}
      <ChicksDistributionDataTable
        selectedItems={selectedItems}
        setSelectedItems={setSelectedItems}
        initialData={data}
        pagination={pagination}
        setPagination={setPagination}
        loadDeliveries={loadDeliveries}
      />
    </div>
  );
};

export default ChicksDeliveryIndex;
