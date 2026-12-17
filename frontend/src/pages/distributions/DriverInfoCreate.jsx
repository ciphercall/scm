import React, { useEffect, useState, useMemo } from "react";
import { useSelector } from "react-redux";
import { Link, useNavigate } from "react-router-dom";
import Textinput from "@/components/ui/Textinput";
import Button from "@/components/ui/Button";
import Textarea from "@/components/ui/Textarea";
import ReactSelect from "react-select";
import SectorService, { sectorCodeOf, sectorLabel } from "@/services/SectorService";
import RouteService from "@/services/RouteService";
import ChicksDeliveryService from "@/services/ChicksDeliveryService";
import initTheme from "@/components/ui/data-table-component/CustomTheme";
import EmployeeService from "@/services/EmployeeService";
import dayjs from "dayjs";
import { toast } from "react-toastify";
import VehicleService from "@/services/VehicleService";
import DataShowTostStructure from "@/pages/distributions/DataShowTostStructure.jsx";

export default function DriverInfoCreate() {
  const [sectorOptions, setSectorOptions] = useState([]);
  const [routeOptions, setRouteOptions] = useState([]);
  const [vehicleOptions, setVehicleOptions] = useState([]);
  const [selectedVehicle, setSelectedVehicle] = useState(null);
  const [outSideVehicleInfo, setOutSideVehicleInfo] = useState("");

  const [employeeOptions, setEmployeeOptions] = useState([]);

  const [selectedSector, setSelectedSector] = useState(null);
  const [selectedRoute, setSelectedRoute] = useState(null);
  const [invoiceDate, setInvoiceDate] = useState("");
  const [deliveryDate, setDeliveryDate] = useState(
    dayjs().format("YYYY-MM-DD"),
  );
  const [note, setNote] = useState("");

  const [isOurEmployee, setIsOurEmployee] = useState(false);
  const [isOutDriver, setIsOutDriver] = useState(false);
  const [isOurHelper, setIsOurHelper] = useState(false);
  const [isOutSideVehicle, setIsOutSideVehicle] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState(null);

  const [selectedDriver, setSelectedDriver] = useState(null);
  const [selectedHelper, setSelectedHelper] = useState(null);

  const [outDriverInfo, setOutDriverInfo] = useState({
    name: "",
    phone: "",
    address: "",
  });

  const [generateData, setGenerateData] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);

  const { darkMode } = useSelector((state) => state.layout);
  // const navigate = useNavigate();
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  const [supLoading, setSupLoading] = useState(false);
  initTheme();

  useEffect(() => {
    const fetchData = async () => {
      try {
        const sectors = await new SectorService().getSectorTypeFilterList();
        setSectorOptions(
          (sectors || []).map((s) => ({
            // `Name (SectorCode)` — the code is HRM-assigned and read-only.
            label: sectorLabel(s, s?.name ?? ""),
            value: s?.id,
            code: sectorCodeOf(s),
          })),
        );

        const routes = await new RouteService().getRouteActiveList();
        setRouteOptions(routes.map((r) => ({ label: r.name, value: r.id })));

        const vehicles = await new VehicleService().getAll();
        setVehicleOptions(
          vehicles.map((v) => ({ label: v.vehicleNo, value: v.id })),
        );

        // Fetch employees dynamically here
        const employees = await new EmployeeService().getSalesEmpList();
        console.log("Employees fetched:", employees);
        // ✅ only "Production Farm" employee
        const prodFarmEmployees = (employees || []).filter(
          (emp) =>
            String(emp?.departmentName || "")
              .trim()
              .toLowerCase() === "production farm",
        );
        // Assuming employees come as array of objects with id and name properties
        setEmployeeOptions(
          // employees.map((emp) => ({
          prodFarmEmployees.map((emp) => ({
            label: `${emp?.employeeName}`,
            // value: emp?.employeeId,
            value: emp.id,
          })),
        );
      } catch (error) {
        console.error("Failed to fetch data:", error);
      }
    };

    fetchData();
  }, []);

  useEffect(() => {
    console.log("Selected Employee changed:", selectedEmployee);
  }, [selectedEmployee]);

  const handleGenerate = async () => {
    setLoading(true);
    try {
      const deliveries =
        await new ChicksDeliveryService().getFilteredDeliveries({
          sectorId: selectedSector?.value,
          routeId: selectedRoute?.value,
          invoiceDate,
        });

      if (!deliveries.length) {
        toast.warn("No deliveries found for the given filter!");
        return;
      }

      const generatedPayload = deliveries.map((item) => ({
        deliveryId: item.deliveryId,
        receiverType: item.receiverType,
        dAddress: item.dAddress,
        dealer: `${item.dealerCode}, ${item.dealerName}, ${item.dealerContact}`,
        deliveryDetails: item.deliveryDetails.map((d) => ({
          productName: d.productName,
          sQty: d.sQty,
          recQty: d.recQty,
          dQty: d.dQty,
          batchNo: d.batchNo,
          sizeOrWeight: d.sizeOrWeight,
        })),
        sectorName: item.sectorName,
        chicksId: item.chicksId,
        invoiceDate: item.invoiceDate,
        route: item.routeName,
        saleNote: item.saleNote,

        driverId: item.driverId || null,
        helperId: item.helperId || null,
        vehicleId: item.vehicleId || null,
        outSideVehicleInfo: item.outSideVehicleInfo || "",
        deliveryNote: item.deliveryNote || "",
        //
        isOutDriver: item.isOutDriver || false, // <-- add this
        outDriverInfo: item.outDriverInfo || {
          name: "",
          phone: "",
          address: "",
        },
      }));

      setGenerateData(generatedPayload);
      setItems(generatedPayload);

      console.log("Generated Payload:", generatedPayload);

      // ===== AUTO SELECT PART =====
      const first = deliveries[0];

      if (first.driverId) {
        const driverOpt = employeeOptions.find(
          (e) => e.value === first.driverId,
        );
        setSelectedDriver(driverOpt || null);
        setIsOurEmployee(!!driverOpt);
      }

      if (first.helperId) {
        const helperOpt = employeeOptions.find(
          (e) => e.value === first.helperId,
        );
        setSelectedHelper(helperOpt || null);
        setIsOurHelper(!!helperOpt);
      }

      if (first.vehicleId) {
        const vehicleOpt = vehicleOptions.find(
          (v) => v.value === first.vehicleId,
        );
        setSelectedVehicle(vehicleOpt || null);
        setIsOutSideVehicle(false);
      } else if (first.outSideVehicleInfo) {
        setOutSideVehicleInfo(first.outSideVehicleInfo);
        setIsOutSideVehicle(true);
      }

      if (first.deliveryNote) {
        setNote(first.deliveryNote);
      }

      // ** AUTO SET isOutDriver and outDriverInfo **
      if (first.isOutDriver) {
        setIsOutDriver(true);
        setIsOurEmployee(false);
        setOutDriverInfo(
          first.outDriverInfo || { name: "", phone: "", address: "" },
        );
        setSelectedDriver(null); // since not our employee
      } else {
        setIsOutDriver(false);
      }
      // =============================
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateDriver = async () => {
    if (isOurEmployee && !selectedDriver) {
      toast.error("Please select an driver!");
      return;
    }

    setLoading(true);
    try {
      const employeeId = selectedEmployee?.value || null;

      const PayloadItems = items.map((delivery, index) => ({
        dOrderId: index + 1,
        deliveryId: delivery.deliveryId,
        deliveryDate,
        isOurEmployee: selectedDriver?.value ? true : false,
        isOutDriver,
        selectedEmployeeId: employeeId,
        outDriverInfo: isOutDriver ? outDriverInfo : null,
        note,
        driverId: selectedDriver?.value || null,
        helperId: selectedHelper?.value || null,

        vehicleId: !isOutSideVehicle ? selectedVehicle?.value || null : null,
        outSideVehicleInfo: isOutSideVehicle
          ? outSideVehicleInfo || null
          : null,
      }));

      // debug logs
      console.log(
        "Deliveries to update:",
        PayloadItems.map((i) => i.deliveryId),
      );
      PayloadItems.forEach((i) =>
        console.log("Payload for deliveryId:", i.deliveryId, i),
      );

      const resp = await new ChicksDeliveryService().updateDeliveryInfoBulk(
        PayloadItems,
      );
      if (resp?.success) {
        const failed = resp?.failed || [];
        if (failed.length) {
          toast.warn(`Updated: ${resp.updatedCount}, Failed: ${failed.length}`);
          console.warn("Failures:", failed);
        } else {
          toast.success(
            `All ${resp.updatedCount} deliveries updated successfully`,
          );
          resetForm();
        }
        // Navigate after successful update (regardless of failures or not)
        // navigate("/c-deliveries");
      } else {
        toast.error(resp?.message || "Bulk update failed");
      }
    } catch (err) {
      toast.error(
        err?.response?.data?.message || err?.message || "Something went wrong!",
      );
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleIsOutDriverChange = (checked) => {
    if (checked && isOurEmployee) {
      toast.error(
        "You cannot select both 'Is Our Driver' and 'Is Out Driver'!",
      );
      return;
    }
    setIsOutDriver(checked);
  };

  // Calculate totals grouped by productName
  const productTotals = generateData.reduce((acc, item) => {
    item.deliveryDetails.forEach((d) => {
      if (!acc[d.productName]) {
        acc[d.productName] = { totalSQty: 0, totalBox: 0 };
      }
      acc[d.productName].totalSQty += Number(d.sQty) || 0;

      // Calculate boxes safely if sizeOrWeight exists and not zero
      const boxes =
        d.sizeOrWeight && d.sizeOrWeight !== 0 ? d.sQty / d.sizeOrWeight : 0;
      acc[d.productName].totalBox += boxes || 0;
    });
    return acc;
  }, {});

  // Reset form
  const resetForm = () => {
    setItems([]);
    setGenerateData([]);
    setSelectedSector(null);
    setSelectedRoute(null);
    setInvoiceDate(dayjs().format("YYYY-MM-DD"));
    setNote("");
    setSelectedEmployee(null);
    setSelectedDriver(null);
    setSelectedHelper(null);
    setSelectedVehicle(null);
    setIsOutDriver(false);
    setIsOurEmployee(false);
    setIsOutSideVehicle(false);
    setOutSideVehicleInfo(null);
    setOutDriverInfo({ name: "", phone: "", address: "" });
  };

  return (
    <>
      {/* Back Button */}
      <div className="my-2 flex justify-end gap-4">
        <Link to="/c-deliveries">
          <Button
            text="Back"
            icon="heroicons:arrow-left"
            className="btn-sm bg-primary-500 text-white"
          />
        </Link>
      </div>

      {/* Main Content */}
      <div className="w-full space-y-4">
        <div className="gap-5 space-y-5 rounded-xl p-4 shadow-md md:grid md:grid-cols-5 md:space-y-0">
          {/* Left Section */}
          <div className="col-span-2 flex flex-col gap-4 rounded-lg border border-primary-500 p-4">
            <div>
              <label className="form-label">Sector</label>
              <ReactSelect
                className="react-select"
                classNamePrefix="select"
                options={sectorOptions}
                value={selectedSector}
                onChange={setSelectedSector}
              />
            </div>

            <div>
              <label className="form-label">Road</label>
              <ReactSelect
                className="react-select"
                classNamePrefix="select"
                options={routeOptions}
                value={selectedRoute}
                onChange={setSelectedRoute}
              />
            </div>

            <Textinput
              label="Invoice Date"
              type="date"
              value={invoiceDate}
              onChange={(e) => setInvoiceDate(e.target.value)}
            />

            <button
              onClick={handleGenerate}
              className="mt-4 rounded bg-primary-600 px-6 py-2 text-white"
              disabled={loading}
            >
              {loading ? "Generating..." : "Generate"}
            </button>
          </div>

          {/* Delivery Details */}
          <div className="col-span-3 rounded-lg border border-primary-500 px-4 pt-4">
            <div className="grid grid-cols-4 gap-4">
              {/* Delivery Date */}
              <div>
                <Textinput
                  label="Delivery Date"
                  type="date"
                  value={deliveryDate}
                  onChange={(e) => setDeliveryDate(e.target.value)}
                />
              </div>

              {/* Is Our Driver Info */}
              <div className="col-span-2 flex flex-col">
                <div>
                  <label
                    htmlFor="isOurEmployee"
                    className="text-sm font-medium"
                  >
                    Our Driver
                  </label>
                </div>
                {/* <ReactSelect
                  className="react-select mt-2"
                  classNamePrefix="select"
                  options={employeeOptions}
                  value={selectedDriver}
                  onChange={setSelectedDriver}
                /> */}

                <ReactSelect
                  className="react-select mt-2"
                  classNamePrefix="select"
                  options={employeeOptions}
                  value={selectedDriver}
                  onChange={(driver) => {
                    if (isOutDriver && driver) {
                      toast.error(
                        "You cannot select both 'Our Driver' and 'Is Out Driver'!",
                      );
                      return;
                    }
                    setSelectedDriver(driver);
                    setIsOurEmployee(!!driver);
                  }}
                />
              </div>

              {/* Is Out Driver Info */}
              <div className="mt-2 flex items-center space-x-2">
                <input
                  id="isOutDriver"
                  type="checkbox"
                  className="form-checkbox h-4 w-4 text-primary-500 accent-primary-500"
                  checked={isOutDriver}
                  //onChange={(e) => setIsOutDriver(e.target.checked)}
                  onChange={(e) => handleIsOutDriverChange(e.target.checked)}
                />
                <label htmlFor="isOutDriver" className="text-sm font-medium">
                  Is Out Driver
                </label>
              </div>
              {isOutDriver && (
                <>
                  <Textinput
                    label="Out Driver Name"
                    placeholder="name..."
                    value={outDriverInfo.name}
                    onChange={(e) =>
                      setOutDriverInfo({
                        ...outDriverInfo,
                        name: e.target.value,
                      })
                    }
                  />
                  <Textinput
                    label="Out Driver Phone"
                    placeholder="phone..."
                    value={outDriverInfo.phone}
                    onChange={(e) =>
                      setOutDriverInfo({
                        ...outDriverInfo,
                        phone: e.target.value,
                      })
                    }
                  />
                  <Textinput
                    label="Out Driver Address"
                    placeholder="address..."
                    value={outDriverInfo.address}
                    onChange={(e) =>
                      setOutDriverInfo({
                        ...outDriverInfo,
                        address: e.target.value,
                      })
                    }
                  />
                </>
              )}
            </div>

            <div className="mt-4 grid grid-cols-4 gap-4">
              {/* Is Our Helper Info */}
              <div className="col-span-3 flex flex-col">
                <label className="form-label">Select Helper</label>
                <ReactSelect
                  className="react-select"
                  classNamePrefix="select"
                  options={employeeOptions}
                  value={selectedHelper}
                  onChange={setSelectedHelper}
                />
              </div>

              {/* Is Out Side Vehicle Info */}
              <div className="mt-2 flex items-center space-x-2">
                <input
                  id="isOutSideVehicle"
                  type="checkbox"
                  className="form-checkbox h-4 w-4 text-primary-500 accent-primary-500"
                  checked={isOutSideVehicle}
                  onChange={(e) => setIsOutSideVehicle(e.target.checked)}
                />
                <label
                  htmlFor="isOutSideVehicle"
                  className="text-sm font-medium"
                >
                  IsOutSideVehicle
                </label>
              </div>
            </div>

            <div className="mt-4">
              {!isOutSideVehicle && (
                <div>
                  <label className="form-label">Vehicle</label>
                  <ReactSelect
                    className="react-select"
                    classNamePrefix="select"
                    options={vehicleOptions}
                    value={selectedVehicle}
                    onChange={setSelectedVehicle}
                  />
                </div>
              )}
              {isOutSideVehicle && (
                <Textinput
                  label="Out Side Vehicle No"
                  placeholder="Out Side Vehicle"
                  type="text"
                  value={outSideVehicleInfo}
                  onChange={(e) => setOutSideVehicleInfo(e.target.value)}
                />
              )}

              {/* note */}
              <div className="mt-4">
                <Textarea
                  label="Note"
                  value={note}
                  placeholder="Write a note"
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Total product*/}
        {items.length > 0 && (
          <div className="w-full rounded-md bg-pink-500/30 p-4">
            <div className="md:grid md:grid-cols-3">
              {Object.entries(productTotals).map(([productName, totals]) => (
                <div className="text-black mb-2 text-sm" key={productName}>
                  <strong>{productName}</strong> — SQty:{" "}
                  {Number(totals.totalSQty || 0).toLocaleString(undefined, {
                    minimumFractionDigits: 0,
                    maximumFractionDigits: 2,
                  })}{" "}
                  | Box:{" "}
                  {Number(totals.totalBox || 0).toLocaleString(undefined, {
                    minimumFractionDigits: 0,
                    maximumFractionDigits: 2,
                  })}
                </div>
              ))}
            </div>

            {/* 👉 Grand totals */}
            <div className="text-black mt-4 border-t border-pink-400 pt-2 text-sm font-semibold">
              Total SQty:{" "}
              {Object.values(productTotals)
                .reduce((sum, p) => sum + (p.totalSQty || 0), 0)
                .toLocaleString(undefined, {
                  minimumFractionDigits: 0,
                  maximumFractionDigits: 2,
                })}{" "}
              | Total Box:{" "}
              {Object.values(productTotals)
                .reduce((sum, p) => sum + (p.totalBox || 0), 0)
                .toLocaleString(undefined, {
                  minimumFractionDigits: 0,
                  maximumFractionDigits: 2,
                })}
            </div>
          </div>
        )}

        {/* Data Show Tost Structure */}
        <DataShowTostStructure items={items} setItems={setItems} />

        {/* SUBMIT BUTTON */}
        {items.length > 0 && (
          <button
            disabled={loading}
            onClick={handleCreateDriver}
            className="mx-auto mt-10 block rounded-md bg-blue-600 px-6 py-2.5 text-white"
          >
            Update Driver Info
          </button>
        )}
      </div>
    </>
  );
}
