import React, { useEffect, useMemo, useState } from "react";
import dayjs from "dayjs";
import ReactSelect from "react-select";
import Flatpickr from "react-flatpickr";
import "flatpickr/dist/themes/material_blue.css";

import Button from "@/components/ui/Button.jsx";
import ChicksDeliveryService from "@/services/ChicksDeliveryService.js";
import DealerService from "@/services/DealerService.js";
import RouteService from "@/services/RouteService.js";
import ProductService from "@/services/ProductService.js";
import SectorService, { sectorCodeOf, sectorLabel } from "@/services/SectorService.js";
import ChicksSaleService from "@/services/ChicksSaleService.js";

import ChallanGroupPDF from "./ChallanGroupPDF.jsx";
import { PDFViewer } from "@react-pdf/renderer";

const STATUS_OPTIONS = [
  { label: "Pending", value: "pending" },
  { label: "Delivered", value: "delivered" },
  { label: "Approved", value: "approved" },
  { label: "Declined", value: "declined" },
];

export default function DeliveryChallans() {
  // filters
  const [sale, setSale] = useState(null);
  const [sector, setSector] = useState(null);
  const [dealer, setDealer] = useState(null);
  const [route, setRoute] = useState(null);
  const [product, setProduct] = useState(null);
  const [saleId, setSaleId] = useState("");
  const [dateRange, setDateRange] = useState([null, null]);
  const [status, setStatus] = useState(null);

  // options
  const [sectorOptions, setSectorOptions] = useState([]);
  const [saleOptions, setSaleOptions] = useState([]);
  const [dealerOptions, setDealerOptions] = useState([]);
  const [routeOptions, setRouteOptions] = useState([]);
  const [productOptions, setProductOptions] = useState([]);

  // results
  const [loading, setLoading] = useState(false);
  const [groups, setGroups] = useState([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [showPDF, setShowPDF] = useState(false);

  // dropdowns
  useEffect(() => {
    (async () => {
      try {
        const [saleData, sectorTypeData, dealData, rdData, proData] =
          await Promise.all([
            new ChicksSaleService().getChicksOrderList(),
            new SectorService().getSectorTypeFilterList(),
            new DealerService().getFeedDealList(),
            new RouteService().getAll(),
            new ProductService().getApproveChicksAllProducts(),
          ]);
        // map sale list to {label, value}
        setSaleOptions(
          (saleData || []).map((s) => ({
            // try common fields; fallbacks included
            label: s?.chicksId || s?.saleId || `Sale #${s?.id ?? ""}`.trim(),
            value: s?.id ?? s?.saleId ?? s,
          })),
        );

        // sector from getSectorTypeFilterList
        setSectorOptions(
          (sectorTypeData || []).map((s) => ({
            // `Name (SectorCode)` — the code is HRM-assigned and read-only.
            label: sectorLabel(s, s?.name ?? s?.sectorName ?? String(s?.id ?? "")),
            value: s?.id ?? s?.sectorId ?? s,
            code: sectorCodeOf(s),
          })),
        );
        setDealerOptions(
          (dealData || []).map((del) => ({
            label: `${del?.tradeName} (${del?.dealerCode})`,
            value: del?.id,
          })),
        );
        setRouteOptions(
          (rdData || []).map((r) => ({ label: r?.name, value: r?.id })),
        );
        setProductOptions(
          (proData || []).map((p) => ({
            label: p?.productName,
            value: p?.id,
            sizeOrWeight: p?.sizeOrWeight,
          })),
        );
      } catch (e) {
        // fallback: keep whatever loaded
      }
    })();
  }, []);

  // client-side STATUS filter (fallback if backend ignores)
  const statusFiltered = useMemo(() => {
    if (!status?.value) return groups;
    const sv = String(status.value).toLowerCase();
    return (groups || []).filter((g) => {
      const all = [
        g?.mainDelivery,
        ...(Array.isArray(g?.subDeliveries) ? g.subDeliveries : []),
        ...(Array.isArray(g?.deliveries) ? g.deliveries : []),
      ].filter(Boolean);
      return all.some((d) => String(d?.status || "").toLowerCase() === sv);
    });
  }, [groups, status]);

  // then sector filter on top
  const sectorFiltered = useMemo(() => {
    if (!sector?.value) return statusFiltered;
    const sid = String(sector.value);
    return (statusFiltered || []).filter((g) => {
      const mainSec = g?.mainDelivery?.sector?.id;
      if (mainSec != null && String(mainSec) === sid) return true;
      const all = [
        g?.mainDelivery,
        ...(Array.isArray(g?.subDeliveries) ? g.subDeliveries : []),
        ...(Array.isArray(g?.deliveries) ? g.deliveries : []),
      ].filter(Boolean);
      return all.some(
        (d) => d?.sector?.id != null && String(d.sector.id) === sid,
      );
    });
  }, [statusFiltered, sector]);

  // derive sectors if results came but options empty
  useEffect(() => {
    if (sectorOptions.length || !groups?.length) return;
    const uniq = new Map();
    groups.forEach((g) => {
      const all = [
        g?.mainDelivery,
        ...(Array.isArray(g?.subDeliveries) ? g.subDeliveries : []),
      ].filter(Boolean);
      all.forEach((d) => {
        const id = d?.sector?.id;
        const name = d?.sector?.name;
        if (id && name && !uniq.has(id))
          // `Name (SectorCode)` when the delivery payload carries the code.
          uniq.set(id, { label: sectorLabel(d?.sector, name), value: id, code: sectorCodeOf(d?.sector) });
      });
    });
    if (uniq.size) setSectorOptions(Array.from(uniq.values()));
  }, [groups, sectorOptions.length]);

  const resetFilters = () => {
    setSector(null);
    setDealer(null);
    setRoute(null);
    setProduct(null);
    setSale(null);
    setDateRange([null, null]);
    setStatus(null);
    setGroups([]);
    setHasSearched(false);
    setShowPDF(false);
  };

  const search = async () => {
    setLoading(true);
    setHasSearched(true);
    try {
      const [start, end] = dateRange;
      const query = {
        dealerId: dealer?.value || "",
        saleId: sale?.value || "",
        pId: product?.value || "",
        routeId: route?.value || "",
        startDate: start ? dayjs(start).format("YYYY-MM-DD") : "",
        endDate: end ? dayjs(end).format("YYYY-MM-DD") : "",
        status: status?.value || "",
        limit: 100,
      };
      const res = await new ChicksDeliveryService().getAll(query);
      setGroups(res?.mergedData || res?.data || []); // support both shapes
    } catch {
      setGroups([]);
    } finally {
      setLoading(false);
    }
  };

  console.log(sectorFiltered);

  return (
    <div className="w-full">
      {/* Filters */}
      <div className="rounded-md border border-blue-600 bg-gray-200 p-4 shadow-md shadow-gray-400 dark:bg-slate-800 dark:shadow-gray-700">
        <div class="mb-4 grid grid-cols-1 gap-2 md:grid-cols-5 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-sm">Sale ID</label>
            <ReactSelect
              classNamePrefix="select"
              options={saleOptions}
              value={sale}
              onChange={setSale}
              isClearable
            />
          </div>
          <div>
            <label className="mb-1 block text-sm">Sector</label>
            <ReactSelect
              classNamePrefix="select"
              options={sectorOptions}
              value={sector}
              onChange={setSector}
              isClearable
            />
          </div>
          <div>
            <label className="mb-1 block text-sm">Dealer</label>
            <ReactSelect
              classNamePrefix="select"
              options={dealerOptions}
              value={dealer}
              onChange={setDealer}
              isClearable
            />
          </div>
          <div>
            <label className="mb-1 block text-sm">Route</label>
            <ReactSelect
              classNamePrefix="select"
              options={routeOptions}
              value={route}
              onChange={setRoute}
              isClearable
            />
          </div>
          <div>
            <label className="mb-1 block text-sm">Product</label>
            <ReactSelect
              classNamePrefix="select"
              options={productOptions}
              value={product}
              onChange={setProduct}
              isClearable
            />
          </div>
          <div>
            <label className="mb-1 block text-sm">Status</label>
            <ReactSelect
              classNamePrefix="select"
              options={STATUS_OPTIONS}
              value={status}
              onChange={setStatus}
              isClearable
            />
          </div>
          <div>
            <label className="mb-1 block text-sm">Invoice Date</label>
            <Flatpickr
              value={dateRange}
              options={{ mode: "range", dateFormat: "Y-m-d" }}
              placeholder="YYYY-MM-DD"
              className="flatpickr-input w-full rounded border px-2 py-1.5 hover:border-gray-400 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-300"
              onChange={(dates) => {
                if (!dates?.length) return setDateRange([null, null]);
                if (dates.length === 1) return setDateRange([dates[0], null]);
                setDateRange([dates[0], dates[1]]);
              }}
            />
          </div>
        </div>

        <div className="flex items-end gap-2">
          <Button
            onClick={search}
            isLoading={loading}
            disabled={loading}
            className="btn-sm bg-indigo-600 text-white"
          >
            Search
          </Button>
          <Button
            onClick={resetFilters}
            className="btn-sm bg-purple-800 text-white"
          >
            Reset
          </Button>
        </div>
      </div>

      {/* Results */}
      <div className="mt-2 p-4">
        {!hasSearched ? (
          <div className="p-4 text-center text-sm">
            Use the filters above and hit <b>Search</b> to load challans.
          </div>
        ) : loading ? (
          <div className="p-4 text-center text-sm">Loading…</div>
        ) : (sectorFiltered || []).length === 0 ? (
          <div className="p-4 text-center text-sm">
            No data found for your filters.
          </div>
        ) : sectorFiltered.length > 0 ? (
          <PDFViewer fileName="Challan-Group.pdf" width="100%" height="800px">
            <ChallanGroupPDF poweredBy="challan" groups={sectorFiltered} />
          </PDFViewer>
        ) : (
          <div className="p-4 text-center text-sm">
            Click "View Delivery Challan PDF" to see the generated challan.
          </div>
        )}
      </div>
    </div>
  );
}
