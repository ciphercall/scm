// General imports
import React, { useState, useMemo, useEffect } from 'react';
import Card from '@/components/ui/Card';
import Icon from '@/components/ui/Icon';
import Tooltip from '@/components/ui/Tooltip';
import Modal from '@/components/ui/Modal';
import Select from '@/components/ui/Select';
import Textarea from '@/components/ui/Textarea';
import Textinput from '@/components/ui/Textinput';
import Fileinput from '@/components/ui/Fileinput';
import Button from '@/components/ui/Button';
import Loading from '@/components/Loading';
import Alert from '@/components/ui/Alert';
import Checkbox from '@/components/ui/Checkbox';
import { toast } from 'react-toastify';
import EffectModal from '@/components/ui/EffectModal';

// New data table
import { ScmAttributionCell, ScmDataTable as DataTable } from '@/components/scm';

import { useSelector } from 'react-redux';
// For custom dark theme
import initTheme from '@/components/ui/data-table-component/CustomTheme';
//  for CSV
import ExportCSV from '@/components/ui/data-table-component/ExportCSV';
// for custom styles
import customStyles from '@/components/ui/data-table-component/CustomStyles';

// Services
import AccountClassService from '@/services/AccountClassService';

//specific
import Renderer from '@/components/ui/authorization/Renderer';
import permissions from '@/constant/permissions';
import AuthorizationService from '@/services/AuthorizationService';
import DocumentPdfViewerPanel from '@/components/printing/DocumentPdfViewerPanel';
import PrintOrientationToggle from '@/components/printing/PrintOrientationToggle';
import DocumentSinglePreviewModal from '@/components/printing/DocumentSinglePreviewModal';
import useDocumentPrintView from '@/hooks/useDocumentPrintView';
import { getErrorMessage } from "@/lib/errorEnvelope";

const AccountClassIndex = () => {
  const user = useSelector((state) => state.auth.user);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canPrint = authorizationService.canRender([permissions.accClass.print], user?.permissions || []);
  const printView = useDocumentPrintView('account_class_summary_report', { canPrint });

  // Columns for showing data
  const COLUMNS = [
    {
      name: 'Class Code',
      selector: (row) => row?.id,
      cell: (row) => printView.renderIdentifierButton(row),
      sortable: true,
      width: '7rem',
    },
    {
      name: 'Class Name',
      selector: (row) => row?.name,
      sortable: true,
      width: '12rem',
    },
    {
      name: 'Description',
      selector: (row) => row?.description,
      sortable: true,
      wrap: true,
    },
    {
      id: 'attribution',
      name: 'Attribution',
      sortable: false,
      grow: 1,
      minWidth: '150px',
      style: { overflow: 'hidden' },
      cell: (row) => <ScmAttributionCell record={row} />,
    },
  ]?.map((item) => ({ ...item, center: true }));

  const columns = useMemo(() => COLUMNS, []);

  // accClass list
  const [aclass, setAccountClass] = useState([]);

  const [getLoading, setGetLoading] = useState(false);
  const [tableSyncing, setTableSyncing] = useState(false);

  const { darkMode } = useSelector((state) => state.layout);

  //  Call init theme like this
  initTheme();

  async function getAll() {
    setGetLoading(true);
    try {
      const data = await new AccountClassService().getAll();
      setAccountClass(data);
    } catch (err) {
      console.log(err);
    }
    setGetLoading(false);
  }

  // Runs once, to get data
  useEffect(() => {
    getAll();
  }, []);

  const syncAccountClassesTable = async () => {
    setTableSyncing(true);
    try {
      await getAll();
    } finally {
      setTableSyncing(false);
    }
  };

  const data = useMemo(
    () =>
      aclass?.map((ac) => ({
        ...ac,
        action: ac?.id,
      })),
    [aclass]
  );

  // Form state
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  // Modal states
  const [showCreateModal, setShowCreateModal] = useState(false);

  // UX state, for alerts and others
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [valMsgs, setValMsgs] = useState({});

  async function handleCreate(e) {
    e.preventDefault();

    setLoading(true);
    try {
      setSuccess('');
      setError('');
      setValMsgs({});

      const payload = new FormData();
      payload.append('name', name);
      payload.append('description', description);

      const data = await new AccountClassService().create(payload);

      const msg = 'Account Class Added!';
      setSuccess(msg);
      await getAll();
      setShowCreateModal(false);
      toast.success(msg);

      setName('');
      setDescription('');
    } catch (err) {
      console.log(err);
      setError(getErrorMessage(err, "Could not save your changes. Check the highlighted fields and try again."));
      setValMsgs(err?.response?.data?.errors);
    }
    setLoading(false);
  }
  return (
    <div className="min-w-0 w-full">
      <h4>Account Class</h4>
      <div className='my-2 flex justify-end gap-4 items-center'>
        {printView.showPrintView ? (
          <PrintOrientationToggle
            value={printView.printOrientation}
            onChange={printView.setPrintOrientation}
            className=""
          />
        ) : null}
        <Renderer permissions={[permissions.accClass.print]}>
          <div>
            <Button
              text={printView.showPrintView ? 'Back to Table' : 'Print Report'}
              icon={printView.showPrintView ? 'heroicons:table-cells' : 'heroicons:printer'}
              className='btn-sm bg-success-600'
              textColor='text-black'
              onClick={printView.toggleSummaryView}
            />
          </div>
        </Renderer>
        <Renderer permissions={[permissions.accClass.create]}>
          <Modal
            title='Add AccountClass'
            label='Add Account Class'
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
                label='Class Name'
                placeholder='Enter Class Name'
                type='text'
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
              <Textarea
                label='Description'
                placeholder='Description Details here'
                type='text'
                value={description}
                onChange={(e) => setDescription(e.target.value)}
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
      </div>
      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType='account_class_summary_report'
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
        <Card>
          <ExportCSV data={aclass} />

          <DataTable
            tableKey="account-class-index-v2"
            // Must use the name solarzied
            theme={darkMode ? 'solarized' : 'default'}
            title='Manage Account Class'
            columns={columns}
            // These two lines for fixed header and scroll size

            fixedHeader
            fixedHeaderScrollHeight='800px'
            data={data}
            // custom styles, imported above
            customStyles={customStyles}
            onSync={syncAccountClassesTable}
            syncing={tableSyncing}
            syncDisabled={getLoading || tableSyncing}
            syncLabel='Sync account classes'
            pagination
          />
        </Card>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType='account_class_summary_report'
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
};

export default AccountClassIndex;
