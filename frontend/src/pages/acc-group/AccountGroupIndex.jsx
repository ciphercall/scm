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
import Checkbox from '@/components/ui/Checkbox';
import Button from '@/components/ui/Button';
import Loading from '@/components/Loading';
import Alert from '@/components/ui/Alert';
import { toast } from 'react-toastify';
import ReactSelect from 'react-select';
import EffectModal from '@/components/ui/EffectModal';
// New data table
import { ScmAttributionCell, ScmDataTable as DataTable, ScmSectionSyncButton } from '@/components/scm';
import { useSelector } from 'react-redux';
// For custom dark theme
import initTheme from '@/components/ui/data-table-component/CustomTheme';
//  for CSV
import ExportCSV from '@/components/ui/data-table-component/ExportCSV';
// for custom styles
import customStyles from '@/components/ui/data-table-component/CustomStyles';

// Services
import AccountGroupService from '@/services/AccountGroupService';
import AccountClassService from '@/services/AccountClassService';

// specific components
import UpdateAccountGroupModal from '@/components/encaps/acc-group/UpdateAccountGroupModal';
import Renderer from '@/components/ui/authorization/Renderer';
import permissions from '@/constant/permissions';
import AuthorizationService from '@/services/AuthorizationService';
import DocumentPdfViewerPanel from '@/components/printing/DocumentPdfViewerPanel';
import PrintOrientationToggle from '@/components/printing/PrintOrientationToggle';
import DocumentSinglePreviewModal from '@/components/printing/DocumentSinglePreviewModal';
import useDocumentPrintView from '@/hooks/useDocumentPrintView';
import { getErrorMessage } from "@/lib/errorEnvelope";

const AccountGroupIndex = () => {
  const user = useSelector((state) => state.auth.user);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canPrint = authorizationService.canRender([permissions.accGroup.print], user?.permissions || []);
  const printView = useDocumentPrintView('account_group_summary_report', { canPrint });

  // Columns for showing data
  const COLUMNS = [
    {
      name: 'Group Code',
      selector: (row) => row?.id,
      cell: (row) => printView.renderIdentifierButton(row),
      sortable: true,
      width: '7rem',
    },
    {
      name: 'Group Name',
      selector: (row) => row?.name,
      sortable: true,
      wrap: true,
    },
    {
      name: 'Class',
      selector: (row) => row?.class,
      sortable: true,
      wrap: true,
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
    {
      name: 'Action',
      width: '4.5rem',
      selector: (row) => row?.action, // Action is id
      cell: (row) => {
        const [details, setDetails] = useState(null);

        const { id } = row;

        async function getOne(id) {
          try {
            const data = await new AccountGroupService().getOne(id);
            setDetails(data);
          } catch (err) {
            console.log(err);
          }
        }

        // EffectModal is for showing details

        return (
          <div className='flex space-x-3 rtl:space-x-reverse'>
            <Renderer permissions={[permissions.accGroup.update]}>
              <UpdateAccountGroupModal
                onOpen={() => getOne(id)}
                details={details}
                onSuccess={getAll}
              />
            </Renderer>
          </div>
        );
      },
    },
  ]?.map((item) => ({ ...item, center: true }));

  const columns = useMemo(() => COLUMNS, []);

  // account group list
  const [agroups, setAccountGroups] = useState([]);

  const [getLoading, setGetLoading] = useState(false);
  const [lookupSyncing, setLookupSyncing] = useState(false);
  const [tableSyncing, setTableSyncing] = useState(false);
  const { darkMode } = useSelector((state) => state.layout);

  //  Call init theme like this
  initTheme();

  // Supplementary form states
  const [aclass, setAccountClass] = useState([]);

  async function getAll() {
    setGetLoading(true);
    try {
      const data = await new AccountGroupService().getAll();
      setAccountGroups(data);
    } catch (err) {
      console.log(err);
    }
    setGetLoading(false);
  }
  // Helper data
  async function getSupplements() {
    try {
      const classData = await new AccountClassService().getAll();

      const cls = classData?.map((acl) => ({
        label: acl?.name,
        value: acl?.id,
      }));

      setAccountClass(cls);
    } catch (err) {
      console.log(err);
    }
  }

  // Runs once, to get data
  useEffect(() => {
    getAll();
    getSupplements();
  }, []);

  const syncAccountGroupLookups = async () => {
    setLookupSyncing(true);
    try {
      await getSupplements();
    } finally {
      setLookupSyncing(false);
    }
  };

  const syncAccountGroupsTable = async () => {
    setTableSyncing(true);
    try {
      await getAll();
    } finally {
      setTableSyncing(false);
    }
  };

  const data = useMemo(
    () =>
      agroups?.map((gru) => ({
        ...gru,
        class: gru?.accountClass?.name,
        action: gru?.id,
      })),
    [agroups]
  );

  // Form state
  const [name, setName] = useState('');
  const [classId, setClassId] = useState('');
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
      payload.append('classId', classId);
      payload.append('description', description);

      const data = await new AccountGroupService().create(payload);

      const msg = 'Account Group added!';
      setSuccess(msg);
      await getAll();
      setShowCreateModal(false);
      toast.success(msg);

      setName('');
      setClassId('');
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
      <h4>Account Group</h4>
      <div className='flex justify-end my-2 gap-4 items-center'>
        <ScmSectionSyncButton
          onClick={syncAccountGroupLookups}
          syncing={lookupSyncing}
          disabled={lookupSyncing}
          label='Sync account group lookups'
        />
        {printView.showPrintView ? (
          <PrintOrientationToggle
            value={printView.printOrientation}
            onChange={printView.setPrintOrientation}
            className=""
          />
        ) : null}
        <Renderer permissions={[permissions.accGroup.print]}>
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
        <Renderer permissions={[permissions.accGroup.create]}>
          <Modal
            title='Add AccountGroup'
            label='Add Account Group'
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
                label='Group Name'
                placeholder='Enter Group Name here'
                type='text'
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
              <Select
                label='Class'
                placeholder='Select class'
                options={aclass}
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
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
          documentType='account_group_summary_report'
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
          <ExportCSV data={agroups} />

          <DataTable
            tableKey="account-group-index-v2"
            // Must use the name solarzied
            theme={darkMode ? 'solarized' : 'default'}
            title='Manage Account Group'
            columns={columns}
            // These two lines for fixed header and scroll size

            fixedHeader
            fixedHeaderScrollHeight='800px'
            data={data}
            paginationRowsPerPageOptions={[25, 50, 100]}
            paginationPerPage={25} // Setting the initial page size to 10
            customStyles={customStyles}
            onSync={syncAccountGroupsTable}
            syncing={tableSyncing}
            syncDisabled={getLoading || tableSyncing}
            syncLabel='Sync account groups'
            pagination
          />
        </Card>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType='account_group_summary_report'
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
};
export default AccountGroupIndex;
