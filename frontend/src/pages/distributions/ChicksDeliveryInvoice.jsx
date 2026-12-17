import React, { useEffect, useMemo, useState } from "react";
import dayjs from "dayjs";
import ReactSelect from "react-select";
import Flatpickr from "react-flatpickr";
import "flatpickr/dist/themes/material_blue.css";

import Button from "@/components/ui/Button";

import ChicksDeliveryService from "@/services/ChicksDeliveryService";
import DealerService from "@/services/DealerService";
import RouteService from "@/services/RouteService";
import ProductService from "@/services/ProductService";
import SectorService, { sectorCodeOf, sectorLabel } from "@/services/SectorService";
import ChicksSaleService from "@/services/ChicksSaleService";
import { PDFViewer } from "@react-pdf/renderer";
import ChallanGroupPDF from "@/components/printing/ChallanGroupPDF.jsx";

/* ============================ helpers ============================ */

// simple visual barcode (no dependency)
const FakeBarcode = ({ value, w = 140, h = 38 }) => (
  <div className="inline-block text-right">
    <div
      style={{
        width: w,
        height: h,
        backgroundImage:
          "repeating-linear-gradient(90deg,#000 0,#000 2px,transparent 2px,transparent 4px)",
      }}
      className="rounded-[2px]"
      aria-label={`Barcode ${value}`}
    />
    <div className="mt-1 text-[10px] tabular-nums tracking-widest">{value}</div>
  </div>
);

const toNum = (v) => {
  const n = parseFloat(String(v ?? "").replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
};
const fmtDec = (n) => (Number.isInteger(n) ? String(n) : (n ?? 0).toFixed(2));
const safe = (v, fb = "—") => (v == null || String(v).trim() === "" ? fb : v);

// qty -> "123 Pcs (4.10 Box)" অথবা "123 Pcs"
const qtyWithBoxes = (qtyRaw, sizeOrWeight) => {
  const q = toNum(qtyRaw) ?? 0;
  const w = toNum(sizeOrWeight);
  return w && w > 0
    ? `${fmtDec(q)} Pcs (${fmtDec(q / w)} Box)`
    : `${fmtDec(q)} Pcs`;
};

const joinDealerLine = (dealer) =>
  [dealer?.dealerCode, dealer?.tradeName, dealer?.contactPerson, dealer?.phone]
    .filter((v) => v != null && String(v).trim() !== "")
    .join(" - ") || "—";

const STATUS_OPTIONS = [
  { label: "Pending", value: "pending" },
  { label: "Delivered", value: "delivered" },
  { label: "Approved", value: "approved" },
  { label: "Declined", value: "declined" },
];

/* ============================ header ============================ */

const CompanyHeader = ({ date, challanNo }) => {
  const d = date
    ? dayjs(date).format("DD-MM-YYYY")
    : dayjs().format("DD-MM-YYYY");

  const COMPANY = {
    title: "CHICKS DELIVERY INVOICE",
    name: "Supply Chain",
    officeLines: [
      "OFFICE: 3 Shahid Tajuddin Ahmed Sharani, 3rd Floor, Maghbazar, Dhaka-1217.",
      "Mobile : 01705463375, 01735-011700, 01763-542551 (Office) 02-9356947",
    ],
    farmLine:
      "FARM: Shanbandha, Sagardighi, Ghatail, Tangail, Mobile : 01705463354.",
  };

  return (
    <table className="w-full table-fixed bg-white text-[12px]">
      <colgroup>
        <col className="w-1/3" />
        <col className="w-1/3" />
        <col className="w-1/3" />
      </colgroup>
      <thead>
        <tr>
          {/* left: empty (no Office/Customer copy text) */}
          <th className="bg-white px-2 py-1 text-left font-normal"></th>
          {/* center: title */}
          <th className="bg-white px-2 py-1 text-center text-[15px] font-semibold tracking-wide">
            {COMPANY.title}
          </th>
          {/* right: barcode */}
          <th className="bg-white px-2 py-1 text-right">
            <FakeBarcode value={challanNo || "—"} />
          </th>
        </tr>
      </thead>

      <tbody>
        <tr>
          <td className="bg-white px-2 py-2 text-center" colSpan={3}>
            <div className="text-[18px] font-extrabold leading-6">
              {COMPANY.name}
            </div>
            <div className="mt-1 text-[11px] leading-4">
              {COMPANY.officeLines.map((l, i) => (
                <div key={i}>{l}</div>
              ))}
              <div>{COMPANY.farmLine}</div>
            </div>
          </td>
        </tr>

        <tr>
          <td className="bg-white px-3 py-2" colSpan={2}>
            <span className="font-semibold">Invoice No :</span>{" "}
            <span className="tabular-nums">{challanNo || "—"}</span>
          </td>
          <td className="bg-white px-3 py-2 text-right">
            <span className="font-semibold">Invoice Date :</span> {d}
          </td>
        </tr>
      </tbody>
    </table>
  );
};

/* ============================ items table ============================ */
/* MAIN হলে S QTY, SUB হলে D QTY; R QTY বাদ, Batch No দেখাবে */

const LineItems = ({ details, mode = "main" }) => {
  const rows = Array.isArray(details) ? details : [];
  const isMain = mode === "main";
  const qtyKey = isMain ? "sQty" : "dQty";

  const pcsHeader = isMain ? "S QTY (Pcs)" : "D QTY (Pcs)";
  const boxHeader = isMain ? "S QTY (Box)" : "D QTY (Box)";

  const totals = useMemo(() => {
    let pcs = 0,
      boxes = 0;
    rows.forEach((it) => {
      const q = toNum(it?.[qtyKey]) || 0;
      const w = toNum(it?.product?.sizeOrWeight ?? it?.sizeOrWeight);
      pcs += q;
      boxes += w && w > 0 ? q / w : 0;
    });
    return { pcs, boxes };
  }, [rows, qtyKey]);

  return (
    <table className="mt-2 w-full border border-t-0 bg-white text-[12px] print:text-[11px]">
      <colgroup>
        <col className="w-12" />
        <col className="w-[50%]" />
        <col className="w-28" />
        <col className="w-24" />
        <col className="w-32" />
      </colgroup>
      <thead>
        <tr className="uppercase tracking-wide">
          <th className="border-b px-2 py-2 text-left">SL</th>
          <th className="border-b px-2 py-2 text-left">Product</th>
          <th className="border-b px-2 py-2 text-left">{pcsHeader}</th>
          <th className="border-b px-2 py-2 text-left">{boxHeader}</th>
          <th className="border-b px-2 py-2 text-left">Batch No</th>
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 ? (
          <tr>
            <td className="px-2 py-3 text-center" colSpan={5}>
              No items
            </td>
          </tr>
        ) : (
          rows.map((it, idx) => {
            const q = toNum(it?.[qtyKey]) || 0;
            const w = toNum(it?.product?.sizeOrWeight ?? it?.sizeOrWeight);
            const boxes = w && w > 0 ? q / w : 0;
            const batchNo =
              it?.batchNo ?? it?.product?.batchNo ?? it?.invoiceBatchNo ?? "—";
            return (
              <tr key={it?.id ?? idx} className="align-top">
                <td className="border-t px-2 py-2">{idx + 1}</td>
                <td className="border-t px-2 py-2">
                  <div className="font-medium">
                    {it?.product?.productName ?? it?.invoiceName ?? "N/A"}
                  </div>
                </td>
                <td className="border-t px-2 py-2 tabular-nums">{fmtDec(q)}</td>
                <td className="border-t px-2 py-2 tabular-nums">
                  {fmtDec(boxes)}
                </td>
                <td className="border-t px-2 py-2">{batchNo}</td>
              </tr>
            );
          })
        )}
      </tbody>
      <tfoot>
        <tr className="font-semibold">
          <td className="border-t px-2 py-2" colSpan={2}>
            Total
          </td>
          <td className="border-t px-2 py-2 tabular-nums">
            {fmtDec(totals.pcs)}
          </td>
          <td className="border-t px-2 py-2 tabular-nums">
            {fmtDec(totals.boxes)}
          </td>
          <td className="border-t px-2 py-2">—</td>
        </tr>
      </tfoot>
    </table>
  );
};

/* ============================ challan body (single page body) ============================ */
/* helper field বাদ; SUB হলে Sub Dealer-এর পাশে (Main dealer name - phone) দেখানো */

const ChallanBody = ({ delivery, badge = "CHALLAN", mainDealer = null }) => {
  if (!delivery) return null;

  const d = delivery;
  const dealer = d?.dealer || {};
  const driverInfo = d?.driverInfo;
  const showOutDrv =
    d?.outDriverInfo && Object.values(d.outDriverInfo).some((v) => v);
  const isSub =
    d?.receiverType === "sub" || d?.role === "sub" || badge === "SUB";

  const mainDealerChunk =
    mainDealer && (mainDealer?.tradeName || mainDealer?.phone)
      ? ` ( ${[mainDealer?.tradeName, mainDealer?.phone]
          .filter((x) => x && String(x).trim() !== "")
          .join(" - ")} )`
      : "";

  return (
    <>
      {/* Badge (MAIN / SUB) */}
      <table className="w-full bg-white text-[11px]">
        <tbody>
          <tr>
            <td className="bg-white px-3 py-1 text-right">
              <span className="inline-block border px-3 py-1 font-semibold uppercase">
                {badge}
              </span>
            </td>
          </tr>
        </tbody>
      </table>

      {/* Meta: plain 2-col; right side = Delivery Date / Road / Sector */}
      <table className="w-full bg-white text-[12px]">
        <colgroup>
          <col className="w-2/3" />
          <col className="w-1/3" />
        </colgroup>
        <tbody>
          <tr>
            {/* LEFT */}
            <td className="px-3 py-2 align-top">
              <div>
                <strong>{isSub ? "Sub Dealer" : "Dealer"}</strong> :{" "}
                {isSub
                  ? ([d?.recName, d?.recPhone, d?.dAddress]
                      .filter((v) => v && String(v).trim() !== "")
                      .join(" - ") || "—") + mainDealerChunk
                  : joinDealerLine(dealer)}
              </div>

              <div>
                <strong>Vehicle No</strong> :{" "}
                {safe(d?.vehicle?.vehicleNo || d?.outSideVehicleInfo)}
              </div>

              {driverInfo?.name && (
                <div>
                  <strong>Driver</strong> :{" "}
                  {[
                    driverInfo?.name,
                    driverInfo?.phone,
                    driverInfo?.designation,
                  ]
                    .filter((v) => v && String(v).trim() !== "")
                    .join(" · ")}
                </div>
              )}

              {showOutDrv && (
                <div>
                  <strong>Out Driver</strong> :{" "}
                  {[
                    d?.outDriverInfo?.name,
                    d?.outDriverInfo?.phone,
                    d?.outDriverInfo?.address,
                  ]
                    .filter((v) => v && String(v).trim() !== "")
                    .join(" · ")}
                </div>
              )}
            </td>

            {/* RIGHT */}
            <td className="px-3 py-2 text-left align-top">
              <div>
                <strong>Delivery Date</strong> :{" "}
                {d?.deliveryDate
                  ? dayjs(d.deliveryDate).format("DD-MM-YYYY")
                  : "—"}
              </div>
              <div>
                <strong>Road</strong> : {safe(d?.road?.name)}
              </div>
              <div>
                {/* `Name (SectorCode)` — the code is HRM-assigned and read-only. */}
                <strong>Sector</strong> : {safe(sectorLabel(d?.sector, d?.sector?.name ?? ""))}
              </div>
            </td>
          </tr>
        </tbody>
      </table>

      {/* Items */}
      <LineItems details={d?.delivery_details} mode={isSub ? "sub" : "main"} />

      {/* Signatures */}
      <table className="mt-3 w-full border bg-white text-[11px]">
        <tbody>
          <tr>
            {["Prepared By", "Approved By", "Delivered By", "Received By"].map(
              (lbl) => (
                <td key={lbl} className="bg-white px-3 py-6 align-bottom">
                  <div className="h-8 border-b" />
                  <div className="mt-1 text-center">{lbl}</div>
                </td>
              ),
            )}
          </tr>
        </tbody>
      </table>
    </>
  );
};

/* ============================ single page per delivery (NO duplicate) ============================ */

const SinglePage = ({
  delivery,
  badge = "CHALLAN",
  mainDealerForSub = null,
}) => {
  const headerProps = {
    date: delivery?.invoiceDate || delivery?.deliveryDate,
    challanNo: delivery?.chicks?.chicksId || `DLV-${delivery?.id}`,
  };

  return (
    // <div className="print-page mx-auto my-4 max-w-[980px] border border-gray-400 bg-white p-4 shadow-sm print:border print:shadow-none">
    <div className="print-page my-4 border border-gray-400 bg-white p-4 shadow-sm print:border print:shadow-none">
      {/* <style>{`
        @media print {
          .print-page { page-break-after: always; }
          thead { display: table-header-group; }
          tfoot { display: table-footer-group; }
        }
        .tabular-nums { font-variant-numeric: tabular-nums; }
        table { break-inside: avoid; page-break-inside: avoid; }
      `}</style> */}
      <style>{`
        @media print {
          .print-page { page-break-after: always; width: 100% !important; margin-left: 0 !important; margin-right: 0 !important; }
          thead { display: table-header-group; }
          tfoot { display: table-footer-group; }
        }
        .tabular-nums { font-variant-numeric: tabular-nums; }
        table { break-inside: avoid; page-break-inside: avoid; }
      `}</style>

      <CompanyHeader {...headerProps} />
      <ChallanBody
        delivery={delivery}
        badge={badge}
        mainDealer={mainDealerForSub}
      />

      {/* footer */}
      <div className="mt-2 flex items-center justify-between text-[11px]">
        <div>Generated on: {dayjs().format("DD MMM YYYY, HH:mm")}</div>
        <div>Powered by ERP • Invoice</div>
      </div>
    </div>
  );
};

/* ============================ group: main & sub render as SEPARATE pages (no duplicates) ============================ */

const ChallanGroup = ({ group }) => {
  const main =
    group?.mainDelivery ||
    (group?.deliveries || []).find((d) => d?.role === "main");
  const subs =
    group?.subDeliveries ||
    (group?.deliveries || []).filter((d) => d?.role === "sub");

  if (!main && (!subs || !subs.length)) return null;

  const mainDealer = main?.dealer || null;

  return (
    <>
      {main && (
        <SinglePage
          delivery={main}
          badge="MAIN"
          mainDealerForSub={mainDealer}
        />
      )}
      {Array.isArray(subs) &&
        subs.map((sd) => (
          <SinglePage
            key={sd?.id}
            delivery={sd}
            badge="SUB"
            mainDealerForSub={mainDealer}
          />
        ))}
    </>
  );
};

/* ============================ page ============================ */

export default function ChicksDeliveryInvoice() {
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
    //setSaleId("");
    setDateRange([null, null]);
    setStatus(null);
    setGroups([]);
    setHasSearched(false);
  };

  const search = async () => {
    setLoading(true);
    setHasSearched(true);
    try {
      const [start, end] = dateRange;
      const query = {
        dealerId: dealer?.value || "",
        //saleId: saleId || "",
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

  return (
    <div className="max-full mx-auto">
      {/* Filters */}
      <div className="no-print rounded-md border border-blue-600 bg-gray-200 p-4 shadow-md shadow-gray-400 dark:bg-gray-800 dark:shadow-gray-700">
        <div class="mb-4 grid grid-cols-1 gap-2 md:grid-cols-4">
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
              className="w-full rounded border border-white bg-white px-3 py-1.5 dark:border-gray-600 dark:bg-gray-900"
              placeholder="Select date range"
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
            Use the filters above and hit <b>Search</b> to load invoices.
          </div>
        ) : loading ? (
          <div className="p-4 text-center text-sm">Loading…</div>
        ) : (sectorFiltered || []).length === 0 ? (
          <div className="p-4 text-center text-sm">
            No data found for your filters.
          </div>
        ) : sectorFiltered.length > 0 ? (
          <PDFViewer fileName="Challan-Group.pdf" width="100%" height="800px">
            <ChallanGroupPDF poweredBy="invoice" groups={sectorFiltered} />
          </PDFViewer>
        ) : (
          <div className="p-4 text-center text-sm">
            Click "View Delivery Challan PDF" to see the generated invoice.
          </div>
        )}
      </div>
    </div>
  );
}
