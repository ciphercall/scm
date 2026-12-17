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
import Renderer from "@/components/ui/authorization/Renderer";

// New data table
import {
  ScmAttributionCell,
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
import PaymentTypeService from "@/services/PaymentTypeService";

//specific
import DeletePaymentTypeDialog from "@/components/encaps/payment-types/DeletePaymentTypeDialog";
import PaymentTypeDetails from "@/components/encaps/payment-types/PaymentTypeDetails";
import UpdatePaymentTypeModal from "@/components/encaps/payment-types/UpdatePaymentTypeModal";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";
import { getErrorMessage } from "@/lib/errorEnvelope";

const PaymentTypeIndex = () => {
  const user = useSelector((state) => state.auth.user);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canPrint = authorizationService.canRender([permissions.paymentType.print], user?.permissions || []);
  const printView = useDocumentPrintView("payment_type_summary_report", { canPrint });

  // Columns for showing data
  const COLUMNS = [
    {
      name: "Payment Code",
      selector: (row) => row?.id,
      cell: (row) => printView.renderIdentifierButton(row),
      sortable: true,
      width: "8rem",
    },
    {
      name: "Payment Name",
      selector: (row) => row?.name,
      sortable: true,
    },
    {
      name: "Note",
      selector: (row) => row?.note,
      sortable: true,
      wrap: true,
    },
    {
      id: "attribution",
      name: "Attribution",
      sortable: false,
      grow: 1,
      minWidth: "150px",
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
            const data = await new PaymentTypeService().getOne(id);
            setDetails(data);
          } catch (err) {
            console.log(err);
          }
        }

        // EffectModal is for showing details
        return (
          <div className='flex space-x-3 rtl:space-x-reverse'>
            <Renderer permissions={[permissions.paymentType.read]}>
              <EffectModal
                title='Payment Type Details'
                label='Details'
                labelClass='btn-success'
                onOpen={() => getOne(id)}
              >
                <PaymentTypeDetails details={details} />
              </EffectModal>
            </Renderer>
            <Renderer permissions={[permissions.paymentType.update]}>
              <UpdatePaymentTypeModal
                onOpen={() => getOne(id)}
                details={details}
                onSuccess={getAll}
              />
            </Renderer>
            <Renderer permissions={[permissions.paymentType.delete]}>
              <DeletePaymentTypeDialog id={id} onSuccess={getAll} name={""} />
            </Renderer>
          </div>
        );
      },
    },
  ]?.map((item) => ({ ...item, center: true }));

  const columns = useMemo(() => COLUMNS, []);

  // PaymentType list
  const [ptypes, setPaymentType] = useState([]);

  console.log(
    "ptypes", ptypes
  );
  

  const [getLoading, setGetLoading] = useState(false);
  const [tableSyncing, setTableSyncing] = useState(false);

  const { darkMode } = useSelector((state) => state.layout);

  //  Call init theme like this
  initTheme();

  async function getAll() {
    setGetLoading(true);
    try {
      const data = await new PaymentTypeService().getAll();
      setPaymentType(data);
    } catch (err) {
      console.log(err);
    }
    setGetLoading(false);
  }

  // Runs once, to get data
  useEffect(() => {
    getAll();
  }, []);

  const syncPaymentTypesTable = async () => {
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
      ptypes?.map((pt) => ({
        ...pt,
        action: pt?.id,
      })),
    [ptypes]
  );

  // Form state
  const [name, setName] = useState("");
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

    return data.filter((paymentType) => {
      if (!query) {
        return true;
      }

      return [paymentType?.name, paymentType?.note, paymentType?.id]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
    });
  }, [data, search]);

  const notedCount = filteredData.filter((paymentType) => String(paymentType?.note || "").trim()).length;
  const focusPaymentType = filteredData[0] || null;

  async function handleCreate(e) {
    e.preventDefault();

    setLoading(true);
    try {
      setSuccess("");
      setError("");
      setValMsgs({});

      const payload = new FormData();
      payload.append("name", name);
      payload.append("note", note);

      const data = await new PaymentTypeService().create(payload);

      const msg = "Payment Type Added!";
      setSuccess(msg);
      await getAll();
      setShowCreateModal(false);
      toast.success(msg);

      setName("");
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
      title="Payment type filters"
      description="Search the payment-type catalog by code, label, or internal note."
      search={search}
      onSearchChange={setSearch}
      placeholder="Search payment type, code, or note..."
      onReset={() => setSearch("")}
      onSync={syncPaymentTypesTable}
      syncing={getLoading || tableSyncing}
      syncDisabled={getLoading || tableSyncing}
      syncLabel="Sync payment type filters"
      actionSlot={<ExportCSV data={filteredData} />}
    />
  );

  const pageActions = (
    <>
      <Renderer permissions={[permissions.paymentType.print]}>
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
      <Renderer permissions={[permissions.paymentType.create]}>
        <Modal
          title='Add PaymentType'
          label='Add Payment Type'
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
              label='Payment Name'
              placeholder='Enter Payment Name'
              type='text'
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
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

            <div className='flex justify-end my-2 gap-4'>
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
        title="Coverage snapshot"
        description="Fast counts for the payment-method master currently in scope."
        onSync={syncPaymentTypesTable}
        syncing={getLoading || tableSyncing}
        syncDisabled={getLoading || tableSyncing}
        syncLabel="Sync payment type pulse"
      >
        <div className="space-y-3">
          <div className="rounded-[18px] border border-cyan-200/80 bg-cyan-50/90 p-3 dark:border-cyan-900/40 dark:bg-cyan-950/20">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-cyan-700 dark:text-cyan-300">Visible rows</p>
            <p className="mt-1 text-2xl font-black text-cyan-950 dark:text-cyan-100">{filteredData.length}</p>
            <p className="mt-1 text-xs text-cyan-900/80 dark:text-cyan-100/80">Payment-type rows currently matching the active search.</p>
          </div>
          <div className="rounded-[18px] border border-slate-200/80 bg-slate-50/90 p-3 dark:border-slate-700/70 dark:bg-slate-950/40">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Annotated rows</p>
            <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">{notedCount}</p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">Rows carrying note text for operational context.</p>
          </div>
        </div>
      </ScmWorkspacePanel>

      <ScmWorkspacePanel
        eyebrow="Spotlight"
        title="Lead record"
        description="The first visible payment type after filtering for quick review."
      >
        <div className="rounded-[18px] border border-emerald-200/80 bg-emerald-50/90 p-3 dark:border-emerald-900/40 dark:bg-emerald-950/20">
          <p className="text-sm font-bold text-emerald-950 dark:text-emerald-100">{focusPaymentType?.name || "No visible payment type"}</p>
          <p className="mt-1 text-xs text-emerald-900/80 dark:text-emerald-100/80">Code {focusPaymentType?.id || "-"}</p>
          <p className="mt-2 text-xs leading-5 text-emerald-900/80 dark:text-emerald-100/80">{focusPaymentType?.note || "No note is attached to this payment type."}</p>
        </div>
      </ScmWorkspacePanel>
    </>
  );

  const tableContent = printView.showPrintView ? (
    <DocumentPdfViewerPanel
      documentType="payment_type_summary_report"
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
      tableKey="payment-type-index-v2"
      title='Payment type registry'
      description='Compact payment-type master with search, export, print, and quick actions kept above the fold.'
      columns={columns}
      data={filteredData}
      loading={getLoading}
      onSync={syncPaymentTypesTable}
      syncing={tableSyncing}
      syncDisabled={getLoading || tableSyncing}
      syncLabel='Sync payment types'
      pagination
    />
  );

  return (
      <div className="min-w-0 w-full">
        <ScmWorkspaceShell
          title="Payment Type"
          subtitle="Compact control for the payment-method master used across admin and product settings workflows."
          pageActions={pageActions}
          heroTitle="Payment type registry"
          heroDescription="A dense lookup-first layout that keeps create, print, export, and action handling close to the table surface."
          chips={[
            { label: `${filteredData.length} visible rows`, tone: "slate" },
            { label: `${notedCount} with notes`, tone: "cyan" },
          ]}
          stats={[
            { title: "Visible rows", value: filteredData.length, note: "Payment types in the current search scope.", tone: "slate" },
            { title: "Documented", value: notedCount, note: "Rows carrying internal note text.", tone: "cyan" },
            { title: "Blank notes", value: Math.max(filteredData.length - notedCount, 0), note: "Catalog entries still missing explanatory notes.", tone: "amber" },
            { title: "Base catalog", value: data.length, note: "Total payment-type rows loaded from the service.", tone: "emerald" },
          ]}
          filterBar={filterBar}
          mainContent={tableContent}
          sideContent={sideContent}
          onSync={syncPaymentTypesTable}
          syncing={getLoading || tableSyncing}
          syncDisabled={getLoading || tableSyncing}
          syncLabel='Sync payment type workspace'
        />

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="payment_type_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
      </div>
  );
};

export default PaymentTypeIndex;
