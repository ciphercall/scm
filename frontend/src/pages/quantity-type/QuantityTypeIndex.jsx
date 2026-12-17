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
  ScmWorkspacePanel,
  ScmWorkspaceShell,
} from "@/components/scm";

import { useSelector } from "react-redux";
// For custom dark theme
import initTheme from "@/components/ui/data-table-component/CustomTheme";
//  for CSV
import ExportCSV from "@/components/ui/data-table-component/ExportCSV";
// for custom styles
import { getCustomStyles } from "@/components/ui/data-table-component/CustomStyles";

// Services
import QuantityTypeService from "@/services/QuantityTypeService";

//specific
import DeleteQuantityTypeDialog from "@/components/encaps/quantity-types/DeleteQuantityTypeDialog";
import QuantityTypeDetails from "@/components/encaps/quantity-types/QuantityTypeDetails";
import UpdateQuantityTypeModal from "@/components/encaps/quantity-types/UpdateQuantityTypeModal";
import Renderer from "@/components/ui/authorization/Renderer";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";
import { getErrorMessage } from "@/lib/errorEnvelope";

const QuantityTypeIndex = () => {
  const user = useSelector((state) => state.auth.user);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canPrint = authorizationService.canRender([permissions.quantityType.print], user?.permissions || []);
  const printView = useDocumentPrintView("quantity_type_summary_report", { canPrint });

  // Columns for showing data
  const COLUMNS = [
    {
      name: "Quantity Code",
      selector: (row) => row?.codeName || row?.id,
      cell: (row) => printView.renderIdentifierButton({ ...row, code: row?.codeName }),
      sortable: true,
      width: "8rem",
    },
    {
      name: "Quantity Name",
      selector: (row) => row?.name,
      sortable: true,
    },
    {
      name: "Code Name",
      selector: (row) => row?.codeName,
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
    //     //  leaveType details
    //     const [details, setDetails] = useState(null);

    //     // Get details
    //     async function getOne(id) {
    //       try {
    //         const data = await new LeaveTypeService().getOne(id);
    //         setDetails(data);
    //       } catch (err) {
    //         console.log(err);
    //       }
    //     }

    //     return (
    //       <Renderer
    //         permissions={[permissions.leaveType.approved]}
    //         status={row?.status?.status}
    //       >
    //         <LeaveTypeStatusUpdate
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
      name: "Action",
      selector: (row) => row?.action, // Action is id
      cell: (row) => {
        const [details, setDetails] = useState(null);

        const { id } = row;

        async function getOne(id) {
          try {
            const data = await new QuantityTypeService().getOne(id);
            setDetails(data);
          } catch (err) {
            console.log(err);
          }
        }

        // EffectModal is for showing details
        return (
          <div className='flex space-x-3 rtl:space-x-reverse'>
            <Renderer permissions={[permissions.quantityType.read]}>
              <EffectModal
                title='Quantity Type Details'
                label='Details'
                labelClass='btn-success'
                onOpen={() => getOne(id)}
              >
                <QuantityTypeDetails details={details} />
              </EffectModal>
            </Renderer>
            <Renderer permissions={[permissions.quantityType.update]}>
              <UpdateQuantityTypeModal
                onOpen={() => getOne(id)}
                details={details}
                onSuccess={getAll}
              />
            </Renderer>
            <Renderer permissions={[permissions.quantityType.delete]}>
              <DeleteQuantityTypeDialog id={id} onSuccess={getAll} name={""} />
            </Renderer>
          </div>
        );
      },
    },
  ]?.map((item) => ({ ...item, center: true }));

  const columns = useMemo(() => COLUMNS, []);

  // QuantityType list
  const [qtypes, setQuantityType] = useState([]);

  const [getLoading, setGetLoading] = useState(false);
  const [tableSyncing, setTableSyncing] = useState(false);

  const { darkMode } = useSelector((state) => state.layout);

  //  Call init theme like this
  initTheme();

  async function getAll() {
    setGetLoading(true);
    try {
      const data = await new QuantityTypeService().getAll();
      setQuantityType(data);
    } catch (err) {
      console.log(err);
    }
    setGetLoading(false);
  }

  // Runs once, to get data
  useEffect(() => {
    getAll();
  }, []);

  const syncQuantityTypesTable = async () => {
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
      qtypes?.map((qt) => ({
        ...qt,
        action: qt?.id,
        // status: {
        //   id: qt?.id,
        //   status: qt?.status
        // }
      })),
    [qtypes]
  );

  // Form state
  const [name, setName] = useState("");
  const [codeName, setCodeName] = useState("");
  const [note, setNote] = useState("");

  // Modal states
  const [showCreateModal, setShowCreateModal] = useState(false);

  // UX state, for alerts and others
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [valMsgs, setValMsgs] = useState({});
  const [search, setSearch] = useState("");

  const filteredData = useMemo(() => {
    const query = search.trim().toLowerCase();

    return data.filter((quantityType) => {
      if (!query) {
        return true;
      }

      return [quantityType?.name, quantityType?.codeName, quantityType?.note]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
    });
  }, [data, search]);

  const codeNamedCount = filteredData.filter((quantityType) => String(quantityType?.codeName || "").trim()).length;
  const notedCount = filteredData.filter((quantityType) => String(quantityType?.note || "").trim()).length;
  const focusQuantityType = filteredData[0] || null;

  async function handleCreate(e) {
    e.preventDefault();

    setLoading(true);
    try {
      setSuccess("");
      setError("");
      setValMsgs({});

      const payload = new FormData();
      payload.append("name", name);
      payload.append("codeName", codeName);
      payload.append("note", note);

      const data = await new QuantityTypeService().create(payload);

      const msg = "Quantity Type Added!";
      setSuccess(msg);
      await getAll();
      setShowCreateModal(false);
      toast.success(msg);

      setName("");
      setCodeName("");
      setNote("");
    } catch (err) {
      console.log(err);
      setError(getErrorMessage(err, "Could not save your changes. Check the highlighted fields and try again."));
      setValMsgs(err?.response?.data?.errors);
    }
    setLoading(false);
  }

  const filterBar = (
    <ScmFilterBar
      title="Quantity type filters"
      description="Search quantity types by business label, code token, or note."
      search={search}
      onSearchChange={setSearch}
      placeholder="Search quantity name, code name, or note..."
      onReset={() => setSearch("")}
      onSync={syncQuantityTypesTable}
      syncing={getLoading || tableSyncing}
      syncDisabled={getLoading || tableSyncing}
      syncLabel="Sync quantity type filters"
      actionSlot={<ExportCSV data={filteredData} />}
    />
  );

  const pageActions = (
    <>
      <Renderer permissions={[permissions.quantityType.print]}>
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
      <Renderer permissions={[permissions.quantityType.create]}>
        <Modal
          title='Add QuantityType'
          label='Add'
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
              label='Quantity Name'
              placeholder='Enter Quantity Name'
              type='text'
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <Textinput
              label='Code Name'
              placeholder='Code Name here'
              type='text'
              value={codeName}
              onChange={(e) => setCodeName(e.target.value)}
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
        title="Code usage"
        description="Quick visibility into how many visible quantity rows already carry code aliases."
        onSync={syncQuantityTypesTable}
        syncing={getLoading || tableSyncing}
        syncDisabled={getLoading || tableSyncing}
        syncLabel="Sync quantity type pulse"
      >
        <div className="space-y-3">
          <div className="rounded-[18px] border border-violet-200/80 bg-violet-50/90 p-3 dark:border-violet-900/40 dark:bg-violet-950/20">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-violet-700 dark:text-violet-300">Code named</p>
            <p className="mt-1 text-2xl font-black text-violet-950 dark:text-violet-100">{codeNamedCount}</p>
            <p className="mt-1 text-xs text-violet-900/80 dark:text-violet-100/80">Rows with a machine-friendly code alias already present.</p>
          </div>
          <div className="rounded-[18px] border border-slate-200/80 bg-slate-50/90 p-3 dark:border-slate-700/70 dark:bg-slate-950/40">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Annotated</p>
            <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">{notedCount}</p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">Visible rows carrying note text for context.</p>
          </div>
        </div>
      </ScmWorkspacePanel>

      <ScmWorkspacePanel
        eyebrow="Spotlight"
        title="Lead quantity type"
        description="The first visible quantity type after the current search scope."
      >
        <div className="rounded-[18px] border border-amber-200/80 bg-amber-50/90 p-3 dark:border-amber-900/40 dark:bg-amber-950/20">
          <p className="text-sm font-bold text-amber-950 dark:text-amber-100">{focusQuantityType?.name || "No visible quantity type"}</p>
          <p className="mt-1 text-xs text-amber-900/80 dark:text-amber-100/80">{focusQuantityType?.codeName || "No code alias"}</p>
          <p className="mt-2 text-xs leading-5 text-amber-900/80 dark:text-amber-100/80">{focusQuantityType?.note || "No note is attached to this quantity type."}</p>
        </div>
      </ScmWorkspacePanel>
    </>
  );

  const tableContent = printView.showPrintView ? (
    <DocumentPdfViewerPanel
      documentType="quantity_type_summary_report"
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
      title='Quantity type registry'
      description='Compact quantity-type lookup with code alias visibility, export, print, and modal actions.'
      columns={columns}
      data={filteredData}
      loading={getLoading}
      onSync={syncQuantityTypesTable}
      syncing={tableSyncing}
      syncDisabled={getLoading || tableSyncing}
      syncLabel='Sync quantity types'
      pagination
    />
  );

  return (
      <>
        <ScmWorkspaceShell
          title="Quantity Type"
          subtitle="Compact quantity-type master focused on codes, notes, and quick maintenance actions."
          pageActions={pageActions}
          heroTitle="Quantity type registry"
          heroDescription="A denser lookup-first shell aligned to the current-stock page, with search, print, export, and modal maintenance kept above the fold."
          chips={[
            { label: `${filteredData.length} visible rows`, tone: "slate" },
            { label: `${codeNamedCount} coded`, tone: "violet" },
            { label: `${notedCount} with notes`, tone: "amber" },
          ]}
          stats={[
            { title: "Visible rows", value: filteredData.length, note: "Quantity-type rows in the current filter scope.", tone: "slate" },
            { title: "Code aliases", value: codeNamedCount, note: "Rows already carrying a code token.", tone: "violet" },
            { title: "Documented", value: notedCount, note: "Visible rows with supporting note text.", tone: "amber" },
            { title: "Base catalog", value: data.length, note: "Total quantity-type rows loaded from the service.", tone: "emerald" },
          ]}
          filterBar={filterBar}
          mainContent={tableContent}
          sideContent={sideContent}
          onSync={syncQuantityTypesTable}
          syncing={getLoading || tableSyncing}
          syncDisabled={getLoading || tableSyncing}
          syncLabel='Sync quantity type workspace'
        />

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="quantity_type_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
      </>
  );
};

export default QuantityTypeIndex;
