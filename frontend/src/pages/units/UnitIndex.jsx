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
import Button from "@/components/ui/Button";
import Loading from "@/components/Loading";
import Alert from "@/components/ui/Alert";
import Checkbox from "@/components/ui/Checkbox";
import { toast } from "react-toastify";
import EffectModal from "@/components/ui/EffectModal";


// New data table
import {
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
import UnitService from "@/services/UnitService";

//specific
import DeleteUnitDialog from "@/components/encaps/units/DeleteUnitDialog";
import UnitDetails from "@/components/encaps/units/UnitDetails";
import UpdateUnitModal from "@/components/encaps/units/UpdateUnitModal";
import UpdateUnitStatus from "@/components/encaps/units/UpdateUnitStatus";

import Renderer from "@/components/ui/authorization/Renderer";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";
import { getErrorMessage } from "@/lib/errorEnvelope";

const UnitIndex = () => {
  const user = useSelector((state) => state.auth.user);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canPrint = authorizationService.canRender([permissions.unit.print], user?.permissions || []);
  const printView = useDocumentPrintView("unit_summary_report", { canPrint });

  // Columns for showing data
  const COLUMNS = [
    {
      name: "Unit Code",
      selector: (row) => row?.id,
      cell: (row) => printView.renderIdentifierButton(row),
      sortable: true,
      width: "8rem",
    },
    {
      name: "Unit Name",
      selector: (row) => row?.name,
      sortable: true,
    },
    {
      name: "Quantity",
      selector: (row) => row?.qty,
      sortable: true,
    },
    {
      name: "Note",
      selector: (row) => row?.note,
      sortable: true,
      wrap: true,
    },
    {
      name: "Status",
      selector: (row) => row?.status,
      cell: (row) => {
        //  unit details
        const [details, setDetails] = useState(null);

        // Get details
        async function getOne(id) {
          try {
            const data = await new UnitService().getOne(id);
            setDetails(data);
          } catch (err) {
            console.log(err);
          }
        }

        return (
          <Renderer
            permissions={[permissions.unit.approved]}
            status={row?.status?.status}
          >
            <UpdateUnitStatus
              onOpen={() => getOne(row?.status?.id)}
              label={row?.status?.status}
              details={details}
              onSuccess={getAll}
            />
          </Renderer>
        );
      },
    },
    {
      name: "Action",
      selector: (row) => row?.action, // Action is id
      cell: (row) => {
        const [details, setDetails] = useState(null);

        const { id } = row;

        async function getOne(id) {
          try {
            const data = await new UnitService().getOne(id);
            setDetails(data);
          } catch (err) {
            console.log(err);
          }
        }

        // EffectModal is for showing details
        return (
          <div className='flex space-x-3 rtl:space-x-reverse'>
            <Renderer permissions={[permissions.unit.read]}>
              <EffectModal
                title='Unit Details'
                label='Details'
                labelClass='btn-success'
                onOpen={() => getOne(id)}
              >
                <UnitDetails details={details} />
              </EffectModal>
            </Renderer>
            <Renderer permissions={[permissions.unit.update]}>
              <UpdateUnitModal
                onOpen={() => getOne(id)}
                details={details}
                onSuccess={getAll}
              />
            </Renderer>
            <Renderer permissions={[permissions.unit.delete]}>
              <DeleteUnitDialog id={id} onSuccess={getAll} name={""} />
            </Renderer>
          </div>
        );
      },
    },
  ]?.map((item) => ({ ...item, center: true }));

  const columns = useMemo(() => COLUMNS, []);

  // unit list
  const [units, setUnit] = useState([]);

  const [getLoading, setGetLoading] = useState(false);
  const [tableSyncing, setTableSyncing] = useState(false);

  const { darkMode } = useSelector((state) => state.layout);

  //  Call init theme like this
  initTheme();

  async function getAll() {
    setGetLoading(true);
    try {
      const data = await new UnitService().getAll();
      setUnit(data);
    } catch (err) {
      console.log(err);
    }
    setGetLoading(false);
  }

  // Runs once, to get data
  useEffect(() => {
    getAll();
  }, []);

  const syncUnitsTable = async () => {
    setTableSyncing(true);
    try {
      await getAll();
    } finally {
      setTableSyncing(false);
    }
  };

  // Expensive calculation, runs only when employees state changes
  const data = useMemo(
    () =>
      units?.map((uni) => ({
        ...uni,
        action: uni?.id,
        status: {
          id: uni?.id,
          status: uni?.status,
        },
      })),
    [units]
  );

  // Form state
  const [name, setName] = useState("");
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");
  const [status, setStatus] = useState("");

  // Modal states
  const [showCreateModal, setShowCreateModal] = useState(false);

  // UX state, for alerts and others
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [valMsgs, setValMsgs] = useState({});
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const filteredData = useMemo(() => {
    const query = search.trim().toLowerCase();

    return data.filter((unit) => {
      const matchesSearch = !query || [unit?.name, unit?.qty, unit?.note]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
      const currentStatus = String(unit?.status?.status || unit?.status || "");
      const matchesStatus = !statusFilter || currentStatus === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [data, search, statusFilter]);

  const statusFilterOptions = useMemo(() => {
    const uniqueStatuses = Array.from(
      new Set(
        data
          .map((unit) => String(unit?.status?.status || unit?.status || "").trim())
          .filter(Boolean),
      ),
    );

    return uniqueStatuses.map((statusValue) => ({
      label: statusValue,
      value: statusValue,
    }));
  }, [data]);

  const approvedCount = filteredData.filter((unit) => String(unit?.status?.status || "").toLowerCase() === "approved").length;
  const withNotesCount = filteredData.filter((unit) => String(unit?.note || "").trim()).length;
  const quantifiedCount = filteredData.filter((unit) => String(unit?.qty || "").trim()).length;
  const focusUnit = filteredData[0] || null;

  async function handleCreate(e) {
    e.preventDefault();

    setLoading(true);
    try {
      setSuccess("");
      setError("");
      setValMsgs({});

      const payload = new FormData();
      payload.append("name", name);
      payload.append("qty", qty);
      payload.append("note", note);
      payload.append("status", status);

      const data = await new UnitService().create(payload);

      const msg = "Unit Added!";
      setSuccess(msg);
      await getAll();
      setShowCreateModal(false);
      toast.success(msg);

      setName("");
      setQty("");
      setNote("");
      setStatus("");
    } catch (err) {
      console.log(err);
      setError(getErrorMessage(err, "Could not save your changes. Check the highlighted fields and try again."));
      setValMsgs(err?.response?.data?.errors);
    }
    setLoading(false);
  }

  const filterBar = (
    <ScmFilterBar
      title="Unit filters"
      description="Search by unit name, quantity, or note, then narrow the visible rows by approval status."
      search={search}
      onSearchChange={setSearch}
      placeholder="Search unit, quantity, or note..."
      onReset={() => {
        setSearch("");
        setStatusFilter("");
      }}
      onSync={syncUnitsTable}
      syncing={getLoading || tableSyncing}
      syncDisabled={getLoading || tableSyncing}
      syncLabel="Sync unit filters"
      actionSlot={<ExportCSV data={filteredData} />}
    >
      <div className="min-w-0">
        <label htmlFor="unitStatusFilter" className={SCM_FILTER_LABEL_CLASSNAME}>Status</label>
        <ScmSearchableSelect
          inputId="unitStatusFilter"
          value={statusFilter}
          onChange={setStatusFilter}
          options={statusFilterOptions}
          placeholder="All statuses"
        />
      </div>
    </ScmFilterBar>
  );

  const pageActions = (
    <>
      <Renderer permissions={[permissions.unit.print]}>
        {printView.showPrintView ? (
          <PrintOrientationToggle
            value={printView.printOrientation}
            onChange={printView.setPrintOrientation}
          />
        ) : null}
        <Button
          text={printView.showPrintView ? "Back to Table" : "Print Report"}
          icon={printView.showPrintView ? "heroicons:table-cells" : "heroicons:printer"}
          className="btn-sm bg-slate-900 text-white dark:bg-slate-700"
          onClick={printView.toggleSummaryView}
        />
      </Renderer>
      <Renderer permissions={[permissions.unit.create]}>
        <Modal
          title='Add Unit'
          label='Add Unit'
          className='max-w-xl'
          themeClass='bg-primary-500'
          activeModal={showCreateModal}
          setActiveModal={() => setShowCreateModal(true)}
          onClose={() => setShowCreateModal(false)}
        >
          <form
            className='text-base text-slate-600 dark:text-slate-300'
            onSubmit={handleCreate}
          >
            <Textinput
              label='Unit Name'
              placeholder='Enter Unit Name'
              type='text'
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <Textinput
              label='Quantity'
              placeholder='Enter Quantity'
              type='text'
              value={qty}
              onChange={(e) => setQty(e.target.value)}
            />
            <Textarea
              label='Note'
              placeholder='Note Details here'
              type='text'
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            {success ? (
              <Alert label={success} className='alert-success my-2' />
            ) : null}
            {error ? (
              <Alert label={error} className='alert-danger my-2' />
            ) : null}

            <div className='flex justify-end'>
              <Button
                className='my-2 btn-primary'
                type='submit'
                isLoading={loading}
              >
                Create
              </Button>
            </div>
          </form>
        </Modal>
      </Renderer>
    </>
  );

  const sideContent = (
    <>
      <ScmWorkspacePanel
        eyebrow="Catalog pulse"
        title="Status coverage"
        description="Quick visibility into approved rows, quantity capture, and note coverage in the current scope."
        onSync={syncUnitsTable}
        syncing={getLoading || tableSyncing}
        syncDisabled={getLoading || tableSyncing}
        syncLabel="Sync unit pulse"
      >
        <div className="space-y-3">
          <div className="rounded-[18px] border border-emerald-200/80 bg-emerald-50/90 p-3 dark:border-emerald-900/40 dark:bg-emerald-950/20">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">Approved</p>
            <p className="mt-1 text-2xl font-black text-emerald-950 dark:text-emerald-100">{approvedCount}</p>
            <p className="mt-1 text-xs text-emerald-900/80 dark:text-emerald-100/80">Visible units already approved for operational use.</p>
          </div>
          <div className="rounded-[18px] border border-slate-200/80 bg-slate-50/90 p-3 dark:border-slate-700/70 dark:bg-slate-950/40">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">With quantity</p>
            <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">{quantifiedCount}</p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">Visible units with a quantity reference already captured.</p>
          </div>
        </div>
      </ScmWorkspacePanel>

      <ScmWorkspacePanel
        eyebrow="Spotlight"
        title="Lead unit"
        description="The first visible unit after the current filter scope is applied."
      >
        <div className="rounded-[18px] border border-cyan-200/80 bg-cyan-50/90 p-3 dark:border-cyan-900/40 dark:bg-cyan-950/20">
          <p className="text-sm font-bold text-cyan-950 dark:text-cyan-100">{focusUnit?.name || "No visible unit"}</p>
          <p className="mt-1 text-xs text-cyan-900/80 dark:text-cyan-100/80">Quantity {focusUnit?.qty || "-"}</p>
          <p className="mt-2 text-xs leading-5 text-cyan-900/80 dark:text-cyan-100/80">{focusUnit?.note || "No note is attached to this unit."}</p>
        </div>
        <div className="mt-3 rounded-[18px] border border-amber-200/80 bg-amber-50/90 p-3 dark:border-amber-900/40 dark:bg-amber-950/20">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-700 dark:text-amber-300">Rows with notes</p>
          <p className="mt-1 text-2xl font-black text-amber-950 dark:text-amber-100">{withNotesCount}</p>
          <p className="mt-1 text-xs text-amber-900/80 dark:text-amber-100/80">Visible units carrying operational note text.</p>
        </div>
      </ScmWorkspacePanel>
    </>
  );

  const tableContent = printView.showPrintView ? (
    <DocumentPdfViewerPanel
      documentType="unit_summary_report"
      rows={filteredData}
      printRecord={printView.generatedPrintRecord}
      loading={printView.printLoading}
      fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
      onGenerateBarcode={() =>
            printView.generateSummaryBarcode(filteredData, {
              orientation: printView.printOrientation,
            })
          }
    />
  ) : (
    <DataTable
      title='Unit registry'
      description='Compact unit master with status control, export, print, and quick maintenance actions.'
      columns={columns}
      data={filteredData}
      loading={getLoading}
      onSync={syncUnitsTable}
      syncing={tableSyncing}
      syncDisabled={getLoading || tableSyncing}
      syncLabel='Sync units table'
      pagination
    />
  );

  return (
    <>
      <ScmWorkspaceShell
        title="Unit"
        subtitle="Compact unit registry with restored search and status filters."
        pageActions={pageActions}
        heroTitle="Unit control room"
        heroDescription="The unit page now uses the same compact current-stock-inspired shell, with a visible filter bar and a denser table-first layout."
        chips={[
          { label: `${filteredData.length} visible units`, tone: "slate" },
          { label: `${approvedCount} approved`, tone: "emerald" },
          { label: `${quantifiedCount} with quantity`, tone: "cyan" },
        ]}
        stats={[
          { title: "Visible units", value: filteredData.length, note: "Rows matching the current filter scope.", tone: "slate" },
          { title: "Approved", value: approvedCount, note: "Visible units already approved for use.", tone: "emerald" },
          { title: "With quantity", value: quantifiedCount, note: "Visible rows carrying quantity values.", tone: "cyan" },
          { title: "With notes", value: withNotesCount, note: "Visible rows carrying note text.", tone: "amber" },
        ]}
        filterBar={filterBar}
        mainContent={tableContent}
        sideContent={sideContent}
        onSync={syncUnitsTable}
        syncing={getLoading || tableSyncing}
        syncDisabled={getLoading || tableSyncing}
        syncLabel='Sync unit workspace'
      />

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="unit_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </>
  );
};

export default UnitIndex;
