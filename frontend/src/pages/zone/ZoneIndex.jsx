// General imports
import React, { useState, useMemo, useEffect } from "react";
import Modal from "@/components/ui/Modal";
import Textarea from "@/components/ui/Textarea";
import Textinput from "@/components/ui/Textinput";
import Button from "@/components/ui/Button";
import Loading from "@/components/Loading";
import Alert from "@/components/ui/Alert";
import { toast } from "react-toastify";
import EffectModal from "@/components/ui/EffectModal";

// New data table
import {
  DistrictPicker,
  ScmAttributionCell,
  ScmDataTable as DataTable,
  ScmSearchableSelect,
  ScmSectionSyncButton,
} from "@/components/scm";

import { useSelector } from "react-redux";
//  for CSV
import ExportCSV from "@/components/ui/data-table-component/ExportCSV";

// Services
import ZoneService from "@/services/ZoneService";
import EmployeeService from "@/services/EmployeeService";

//specific
import DeleteZoneDialog from "@/components/encaps/zones/DeleteZoneDialog";
import ZoneDetails from "@/components/encaps/zones/ZoneDetails";
import UpdateZoneModal from "@/components/encaps/zones/UpdateZoneModal";
import Renderer from "@/components/ui/authorization/Renderer";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";

const ZoneIndex = () => {
  const user = useSelector((state) => state.auth.user);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canPrint = authorizationService.canRender([permissions.zone.print], user?.permissions || []);
  const printView = useDocumentPrintView("zone_summary_report", { canPrint });

  // Columns for showing data
  const COLUMNS = [
    {
      name: "Zone Code",
      selector: (row) => row?.id,
      cell: (row) => printView.renderIdentifierButton(row),
      sortable: true,
      width: "8rem",
    },
    {
      name: "District",
      selector: (row) => row?.districts,
      sortable: true,
      wrap: true,
    },
    {
      name: "Zone Name",
      selector: (row) => row?.zoneName,
      sortable: true,
    },
    {
      name: "Zonal InCharge",
      selector: (row) => row?.zonalInCharge,
      sortable: true,
    },
    {
      name: "Note",
      selector: (row) => row?.note,
      sortable: true,
      wrap: true,
    },

    // {
    //   name: 'Status',
    //   selector: row => row?.status,
    //   cell: row => {
    //     //  zone details
    //     const [details, setDetails] = useState(null);

    //     // Get details
    //     async function getOne(id) {
    //       try {
    //         const data = await new ZoneService().getOne(id);
    //         setDetails(data);
    //       } catch (err) {
    //         console.log(err);
    //       }
    //     }

    //     return (
    //       <Renderer
    //         permissions={[permissions.zone.approved]}
    //         status={row?.status?.status}
    //       >
    //         <ZoneStatusUpdate
    //           onOpen={() => getOne(row?.status?.id)}
    //           label={row?.status?.status}
    //           details={details}
    //           onSuccess={getAll}
    //         />
    //       </Renderer>
    //     );
    //   }
    // },
    {
      id: "attribution",
      name: "Attribution",
      sortable: false,
      grow: 0,
      minWidth: "160px",
      style: { overflow: "hidden" },
      cell: (row) => <ScmAttributionCell record={row} />,
    },
    {
      name: "Action",
      selector: (row) => row?.action, // Action is id
      cell: (row) => {
        const [details, setDetails] = useState(null);

        const { id } = row;

        async function getOne(id) {
          try {
            const data = await new ZoneService().getOne(id);
            setDetails(data);
          } catch (err) {
            console.log(err);
          }
        }

        // EffectModal is for showing details
        return (
          <div className="flex space-x-3 rtl:space-x-reverse">
            <Renderer permissions={[permissions.zone.read]}>
              <EffectModal
                title="Zone Details"
                label="Details"
                labelClass="btn-success"
                onOpen={() => getOne(id)}
              >
                <ZoneDetails details={details} />
              </EffectModal>
            </Renderer>
            <Renderer permissions={[permissions.zone.update]}>
              <UpdateZoneModal
                onOpen={() => getOne(id)}
                details={details}
                onSuccess={getAll}
              />
            </Renderer>
            <Renderer permissions={[permissions.zone.delete]}>
              <DeleteZoneDialog id={row?.action} onSuccess={getAll} name={""} />
            </Renderer>
          </div>
        );
      },
    },
  ]?.map((item) => ({ ...item, center: true }));

  const columns = useMemo(() => COLUMNS, []);

  // zone list
  const [zones, setZones] = useState([]);

  const [getLoading, setGetLoading] = useState(false);
  const [lookupSyncing, setLookupSyncing] = useState(false);
  const [tableSyncing, setTableSyncing] = useState(false);

  // Form state
  const [zoneName, setZoneName] = useState("");
  const [zonalInCharge, setZonalInCharge] = useState("");
  const [note, setNote] = useState("");

  // Create-form supplements
  const [selectedDistricts, setSelectedDistricts] = useState([]);
  const [employeeOptions, setEmployeeOptions] = useState([]);
  const [selectedEmployee, setSelectedEmployee] = useState(null);

  // Modal states
  const [showCreateModal, setShowCreateModal] = useState(false);

  // UX state, for alerts and others
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [valMsgs, setValMsgs] = useState({});

  // Filtering state
  const [filterZoneName, setFilterZoneName] = useState("");
  const [filterZonalInCharge, setFilterZonalInCharge] = useState("");

  async function getAll(filterZoneName, filterZonalInCharge) {
    setGetLoading(true);
    try {
      const data = await new ZoneService().getAll(
        filterZoneName,
        filterZonalInCharge,
      );
      setZones(data);
    } catch (err) {
      console.log(err);
    }
    setGetLoading(false);
  }

  function mapEmployeeOptions(list) {
    return (list || [])
      .map((emp) => {
        const employeeId = emp?.employeeId ?? emp?.id ?? emp?.value;
        const label =
          emp?.employeeName
          || emp?.label
          || emp?.name
          || [emp?.first_name, emp?.last_name].filter(Boolean).join(" ").trim()
          || (employeeId != null ? `Employee #${employeeId}` : "");
        if (employeeId == null || !label) {
          return null;
        }
        return {
          value: String(employeeId),
          label: String(label),
        };
      })
      .filter(Boolean);
  }

  async function getSupplements() {
    try {
      const empData = await new EmployeeService().getEmpList();
      setEmployeeOptions(mapEmployeeOptions(empData));
    } catch (err) {
      console.log(err);
      setEmployeeOptions([]);
    }
  }

  // Runs once, to get data
  useEffect(() => {
    getAll();
    getSupplements();
  }, []);

  const syncZoneLookups = async () => {
    setLookupSyncing(true);
    try {
      await getSupplements();
    } finally {
      setLookupSyncing(false);
    }
  };

  const syncZonesTable = async () => {
    setTableSyncing(true);
    try {
      await getAll(filterZoneName, filterZonalInCharge);
    } finally {
      setTableSyncing(false);
    }
  };

  // Expensive calculation, runs only when employees state changes
  const data = useMemo(
    () =>
      zones?.map((zn) => ({
        ...zn,
        action: zn?.id,
        districts: zn?.districts?.map((dis) => dis?.name)?.join(", "),

        // status: {
        //   id: zn?.id,
        //   status: zn?.status
        // }
      })),
    [zones],
  );

  async function handleCreate(e) {
    e.preventDefault();

    setLoading(true);
    try {
      setSuccess("");
      setError("");
      setValMsgs({});

      if (!selectedDistricts?.length) {
        throw new Error("Please select at least one district!");
      }

      const payload = new FormData();
      payload.append("zoneName", zoneName);

      selectedDistricts.forEach((dis) => {
        payload.append("districtIds[]", dis?.value);
      });

      payload.append("zonalInCharge", zonalInCharge || "");
      payload.append("note", note);

      await new ZoneService().create(payload);

      const msg = "Zone Added!";
      setSuccess(msg);
      await getAll();
      setShowCreateModal(false);
      toast.success(msg);

      setZoneName("");
      setSelectedDistricts([]);
      setSelectedEmployee(null);
      setZonalInCharge("");
      setNote("");
    } catch (err) {
      console.log(err);
      setError(err?.message || "Something went wrong");
      setValMsgs(err?.response?.data?.errors);
    }
    setLoading(false);
  }
  return (
    <div className="min-w-0 w-full">
      <h4>Search Zone</h4>
      <div className="my-4 grid grid-cols-1 items-end gap-2 rounded-xl border-[1px] border-primary-500 p-4 shadow-neutral-400 md:grid-cols-2">
        <div>
          <label
            htmlFor="zone-filter-name"
            className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
          >
            Zone Name
          </label>
          <input
            id="zone-filter-name"
            type="text"
            placeholder="Zone Name"
            value={filterZoneName}
            onChange={(e) => setFilterZoneName(e.target.value)}
            className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
          />
        </div>
        <div>
          <label
            htmlFor="zone-filter-incharge"
            className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
          >
            Zonal InCharge
          </label>
          <input
            id="zone-filter-incharge"
            type="text"
            placeholder="Zonal InCharge"
            value={filterZonalInCharge}
            onChange={(e) => setFilterZonalInCharge(e.target.value)}
            className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
          />
        </div>

        <div className="flex items-end">
          {printView.showPrintView ? (
          <PrintOrientationToggle
            value={printView.printOrientation}
            onChange={printView.setPrintOrientation}
          />
        ) : null}
        <Button
            className="btn btn-primary btn-sm"
            isLoading={getLoading}
            disabled={getLoading}
            onClick={() => getAll(filterZoneName, filterZonalInCharge)}
          >
            Search
          </Button>
        </div>
      </div>

      <div className="my-2 flex justify-end gap-4">
        <ScmSectionSyncButton
          onClick={syncZoneLookups}
          syncing={lookupSyncing}
          disabled={lookupSyncing}
          label="Sync zone lookups"
        />
        <Renderer permissions={[permissions.zone.print]}>
          <div>
            <Button
              text={printView.showPrintView ? "Back to Table" : "Print Report"}
              icon={printView.showPrintView ? "heroicons:table-cells" : "heroicons:printer"}
              className="btn-sm bg-success-600"
              textColor="text-black"
              onClick={printView.toggleSummaryView}
            />
          </div>
        </Renderer>

        <Renderer permissions={[permissions.zone.create]}>
          <Modal
            title="Add Zone"
            label="Add Zone"
            className="max-w-xl"
            themeClass="bg-primary-500"
            activeModal={showCreateModal}
            setActiveModal={() => setShowCreateModal(true)}
            onClose={() => setShowCreateModal(false)}
          >
            <form
              className="text-base text-slate-600 dark:text-slate-300"
              onSubmit={handleCreate}
            >
              <Textinput
                label="Zone"
                placeholder="Enter Zone Name"
                type="text"
                value={zoneName}
                onChange={(e) => setZoneName(e.target.value)}
                required
              />
              <div className="my-2">
                <label className="form-label">Districts</label>
                <DistrictPicker
                  isMulti
                  value={selectedDistricts}
                  onChange={setSelectedDistricts}
                  placeholder="Select one or more districts..."
                />
                {valMsgs?.districtIds ? (
                  <span className="text-danger-500 text-sm">
                    {Array.isArray(valMsgs.districtIds)
                      ? valMsgs.districtIds[0]
                      : String(valMsgs.districtIds)}
                  </span>
                ) : null}
              </div>
              <div className="my-2">
                <label className="form-label">Zonal InCharge</label>
                <ScmSearchableSelect
                  options={employeeOptions}
                  value={selectedEmployee}
                  onChange={(nextValue) => {
                    if (!nextValue) {
                      setSelectedEmployee(null);
                      setZonalInCharge("");
                      return;
                    }
                    const opt = employeeOptions.find(
                      (o) => String(o.value) === String(nextValue),
                    );
                    setSelectedEmployee(opt || null);
                    setZonalInCharge(opt?.label || "");
                  }}
                  placeholder="Select employee..."
                  isClearable
                />
              </div>
              <Textarea
                label="Note"
                placeholder="Note Details here"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              {success ? (
                <Alert label={success} className="alert-success my-2" />
              ) : null}
              {error ? (
                <Alert label={error} className="alert-danger my-2" />
              ) : null}

              <div className="flex justify-end">
                <Button
                  className="btn-primary my-2"
                  type="submit"
                  isLoading={loading}
                >
                  Create
                </Button>
              </div>
            </form>
          </Modal>
        </Renderer>
      </div>
      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="zone_summary_report"
          rows={data}
          printRecord={printView.generatedPrintRecord}
          loading={printView.printLoading}
          fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
          onGenerateBarcode={() =>
            printView.generateSummaryBarcode(data, {
              orientation: printView.printOrientation,
            })
          }
        />
      ) : getLoading ? (
        <Loading />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
          <ExportCSV data={zones} />

          <DataTable
            title="Manage Zone"
            columns={columns}
            fixedHeader
            fixedHeaderScrollHeight="800px"
            data={data}
            onSync={syncZonesTable}
            syncing={tableSyncing}
            syncDisabled={getLoading || tableSyncing}
            syncLabel="Sync zones"
            tableKey="zone-index-v2"
            pagination
            paginationRowsPerPageOptions={[25, 50, 75, 100]}
            paginationPerPage={25}
          />
        </div>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="zone_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
};

export default ZoneIndex;
