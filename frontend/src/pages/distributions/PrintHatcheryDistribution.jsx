import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import dayjs from "dayjs";
import Button from "@/components/ui/Button";
import LetterHead from "@/components/encaps/print/LetterHead";
import ChicksDeliveryService from "@/services/ChicksDeliveryService";
import SectorService, { sectorCodeOf, sectorLabel } from "@/services/SectorService";
import RouteService from "@/services/RouteService";
import ReactSelect from "react-select";
import ChallanGroupPDF from "@/components/printing/ChallanGroupPDF.jsx";
import { PDFViewer } from "@react-pdf/renderer";
import HatcheryGroupPDF from "@/components/printing/HatcheryGroupPDF.jsx";

// ========== helpers ==========
const asBool = (v) =>
  v === true || v === false
    ? v
    : typeof v === "string"
      ? v.toLowerCase() === "true"
      : null;

const formatDealer = (d) =>
  d ? `${d?.tradeName ?? ""} (${d?.dealerCode ?? ""})` : "—";

const formatDetails = (items) => {
  if (!Array.isArray(items) || !items.length) return "—";

  const toNum = (v) => {
    const n = parseFloat(String(v ?? "").replace(/,/g, ""));
    return Number.isFinite(n) ? n : null;
  };
  const fmt = (n) =>
    Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, "");

  return items
    .map((it) => {
      const name = it?.product?.shortName ?? "N/A";
      const sRaw = it?.sQty ?? "0";
      const r = it?.recQty ?? "0";
      const d = it?.dQty ?? "0";

      const w = toNum(it?.product?.sizeOrWeight ?? it?.sizeOrWeight);
      const s = toNum(sRaw);

      let sDisplay = `${sRaw}`;
      if (s != null && w != null && w > 0) {
        const boxes = s / w;
        sDisplay += ` (${fmt(boxes)} Box)`;
      }

      return `${name} [S:${sDisplay} R:${r} D:${d}]`;
    })
    .join(" • ");
};

const parseRouteIds = (sp) => {
  const all = sp.getAll("routeId");
  if (!all?.length) return [];
  return all
    .join(",")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
};

export default function PrintChicksHatcheryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  // ---- dropdown data ----
  const [sectorOptions, setSectorOptions] = useState([]); // [{label,value}]
  const [roadOptions, setRoadOptions] = useState([]); // [{label,value}]

  // ---- UI state (bound to URL) ----
  const [selectedSector, setSelectedSector] = useState(null); // single
  const [selectedRoutes, setSelectedRoutes] = useState([]); // multi
  const [invDate, setInvDate] = useState(searchParams.get("invDate") || "");

  console.log("selectedSector", selectedSector);
  console.log("selectedRoutes", selectedRoutes);
  console.log("invDate", invDate);

  // load dropdown data once
  useEffect(() => {
    (async () => {
      try {
        const [sectorRes, roadRes] = await Promise.all([
          new SectorService().getSectorTypeFilterList(),
          new RouteService().getRouteActiveList(),
        ]);

        const sectors = (sectorRes || []).map((s) => ({
          // `Name (SectorCode)` — the code is HRM-assigned and read-only.
          label: sectorLabel(s, s?.name ?? s?.sectorName ?? "Unknown"),
          value: s?.id,
          code: sectorCodeOf(s),
        }));
        const roads = (roadRes || []).map((r) => ({
          label: r?.name ?? "—",
          value: r?.id,
        }));

        setSectorOptions(sectors);
        setRoadOptions(roads);

        // hydrate from URL
        const sectorIdFromUrl = Number(searchParams.get("sectorId") || 0);
        if (sectorIdFromUrl) {
          const m =
            sectors.find((x) => Number(x.value) === sectorIdFromUrl) || null;
          setSelectedSector(m);
        }

        const routeIdsFromUrl = parseRouteIds(searchParams);
        if (routeIdsFromUrl.length) {
          const ms = roads.filter((x) =>
            routeIdsFromUrl.includes(String(x.value)),
          );
          setSelectedRoutes(ms);
        }
      } catch (e) {
        console.error(e);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ===== normalize =====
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
      id: row?.id ?? base?.id ?? row?.saleId,
      invoiceDate:
        row?.invoiceDate ?? row?.lastInvoiceDate ?? base?.invoiceDate ?? null,
      deliveryDate: row?.deliveryDate ?? base?.deliveryDate ?? null,
      dealer: {
        name: dealer
          ? `${dealer?.tradeName ?? ""} (${dealer?.dealerCode ?? ""})`
          : "",
      },
      chicks: chicks?.chicksId ?? chicks ?? "",
      // `Name (SectorCode)` when the delivery payload carries the read-only code.
      sector: sectorLabel(sector, sector?.name ?? sector ?? ""),
      sectorId: sector?.id ?? null, // <-- keep id for client filter
      sectorCode: sectorCodeOf(sector),
      road: road?.name ?? road ?? "",
      roadId: road?.id ?? null,
      vehicle:
        typeof vehicle === "object"
          ? (vehicle?.vehicleNo ?? "")
          : (vehicle ?? ""),

      // isOurEmployee: row?.isOurEmployee ?? base?.isOurEmployee ?? null,
      outDriverInfo: row?.outDriverInfo ?? base?.outDriverInfo ?? null,
      // isOutDriver: row?.isOutDriver ?? base?.isOutDriver ?? null,
      receiverType: row?.receiverType ?? base?.receiverType ?? "",
      recName: row?.recName ?? base?.recName ?? "",
      recPhone: row?.recPhone ?? base?.recPhone ?? "",
      dAddress: row?.dAddress ?? base?.dAddress ?? "",
      note: row?.note ?? base?.note ?? "",
      status: row?.status ?? base?.status ?? "pending",
      outSideVehicleInfo:
        row?.outSideVehicleInfo ?? base?.outSideVehicleInfo ?? "",

      delivery_details: row?.delivery_details ?? base?.delivery_details ?? [],
      mainDelivery:
        row?.mainDelivery ||
        row?.deliveries?.find((d) => d?.role === "main") ||
        null,
      subDeliveries:
        row?.subDeliveries ??
        (Array.isArray(row?.deliveries)
          ? row.deliveries.filter((d) => d?.role === "sub")
          : []),
    };
  };

  // ===== fetch (server-side by route + date; sector handled client-side) =====
  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const query = {
          dealerId: searchParams.get("filterDealer") || "",
          saleId: searchParams.get("filterSaleOrder") || "",
          pId: searchParams.get("filterProduct") || "",
          childCategoryId: searchParams.get("filterChildCategory") || "",
          routeId: parseRouteIds(searchParams) || "",

          // invoiceDate exact-day: start=end=invDate (if given)
          startDate:
            searchParams.get("invDate") || searchParams.get("start") || "",
          endDate: searchParams.get("invDate") || searchParams.get("end") || "",

          status: searchParams.get("filterStatus") || "",
          page: Number(searchParams.get("page") || 1),
          limit: Number(searchParams.get("limit") || 1000),
        };

        const res = await new ChicksDeliveryService().getAll(query);
        const normalized = (res?.mergedData || []).map(normalizeRow);

        // sector client-side filter by id (if provided)
        const sectorIdParam = Number(searchParams.get("sectorId") || 0);
        const filtered = sectorIdParam
          ? normalized.filter((r) => Number(r.sectorId) === sectorIdParam)
          : normalized;

        setRows(filtered);
      } catch (e) {
        console.error(e);
        setRows([]);
      } finally {
        setLoading(false);
      }
    })();
  }, [searchParams]);

  const onSearch = () => {
    const next = new URLSearchParams(searchParams);

    // keep pagination stable for print
    next.set("page", String(Number(searchParams.get("page") || 1)));
    next.set("limit", String(Number(searchParams.get("limit") || 1000)));

    // sector id (client filter)
    if (selectedSector?.value)
      next.set("sectorId", String(selectedSector.value));
    else next.delete("sectorId");

    // route id(s) (server filter)
    const rids = (selectedRoutes || []).map((r) => r.value);
    if (rids.length) next.set("routeId", rids.join(","));
    else next.delete("routeId");

    // inv date (server filter)
    if (invDate) next.set("invDate", invDate);
    else next.delete("invDate");

    setSearchParams(next);
  };

  const onReset = () => {
    setSelectedSector(null);
    setSelectedRoutes([]);
    setInvDate("");
    const next = new URLSearchParams(searchParams);
    ["sectorId", "routeId", "invDate"].forEach((k) => next.delete(k));
    setSearchParams(next);
  };

  const onPrint = () => window.print();

  const DistBlock = ({ label, item }) => (
    <div className="mb-1">
      <div className="text-[12px]">
        <span className="mr-2">({label})</span>
        <span className="mr-3">{item?.road?.name ?? "—"}</span>
        <span>{formatDealer(item?.dealer)}</span>
      </div>
      <div className="text-[11px]">{formatDetails(item?.delivery_details)}</div>
    </div>
  );

  console.log(rows);

  return (
    <div className="mx-0 w-full max-w-none bg-transparent text-[12px]">
      <LetterHead />

      {/* Search (Dropdowns) */}
      <div class="flex justify-between">
        <h6 className="no-print mb-2 text-start text-lg font-bold">
          Distribution Filters
        </h6>
        {/* actions */}
        <div className="mb-3">
          <Link to="/c-deliveries">
            <Button
              text="Go Back"
              icon="heroicons:arrow-left"
              className="btn-sm bg-primary-600 text-white"
              textColor="text-black"
            />
          </Link>
        </div>
      </div>
      <div className="no-print mb-3 grid grid-cols-1 gap-2 rounded-md border border-blue-600 bg-gray-200 p-4 shadow-md shadow-gray-500 dark:border-gray-600 dark:bg-gray-800 dark:shadow-gray-800 md:grid-cols-3">
        {/* <div className="md:col-span-2"> */}
        <div className="">
          <label className="mb-1 block text-xs font-semibold">Sector</label>
          <ReactSelect
            classNamePrefix="select"
            options={sectorOptions}
            value={selectedSector}
            onChange={setSelectedSector}
            placeholder="Pick sector"
            isClearable
          />
        </div>

        <div className="">
          <label className="mb-1 block text-xs font-semibold">Road</label>
          <ReactSelect
            isMulti
            classNamePrefix="select"
            options={roadOptions}
            value={selectedRoutes}
            onChange={setSelectedRoutes}
            placeholder="Pick road(s)"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold">
            Invoice Date
          </label>
          <input
            type="date"
            value={invDate}
            onChange={(e) => setInvDate(e.target.value)}
            className="w-full rounded border bg-white px-2 py-2 text-sm dark:bg-gray-900"
          />
        </div>

        <div className="print-hide col-span-full flex items-end gap-2">
          <Button
            onClick={onSearch}
            text="Search"
            className="btn-sm bg-indigo-800 text-white"
          />
          <Button
            onClick={onReset}
            text="Reset"
            className="btn-sm bg-purple-900 text-white"
          />
        </div>
      </div>

      <PDFViewer
        fileName="Challan-Group.pdf"
        width="100%"
        height="800px"
        showToolbar={true}
        style={{ width: "100%", height: "800px", backgroundColor: "#2e2e2e" }} // dim grey workspace
      >
        <HatcheryGroupPDF
          rows={rows}
          selectedSector={selectedSector}
          selectedRoutes={selectedRoutes}
          invDate={invDate}
          companyLabel="CHICKS HATCHERY DISTRIBUTION" //add
        />
      </PDFViewer>
    </div>
  );
}
