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
import AccountSubGroupService from '@/services/AccountSubGroupService';

// specific components
import UpdateAccountSubGroupModal from '@/components/encaps/acc-sub-group/UpdateAccountSubGroupModal';
import Renderer from '@/components/ui/authorization/Renderer';
import permissions from '@/constant/permissions';
import AuthorizationService from '@/services/AuthorizationService';
import DocumentPdfViewerPanel from '@/components/printing/DocumentPdfViewerPanel';
import PrintOrientationToggle from '@/components/printing/PrintOrientationToggle';
import DocumentSinglePreviewModal from '@/components/printing/DocumentSinglePreviewModal';
import useDocumentPrintView from '@/hooks/useDocumentPrintView';
import { getErrorMessage } from "@/lib/errorEnvelope";

const AccountSubGroupIndex = () => {
  const user = useSelector((state) => state.auth.user);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canPrint = authorizationService.canRender([permissions.accSubGroup.print], user?.permissions || []);
  const printView = useDocumentPrintView('account_sub_group_summary_report', { canPrint });

  // Columns for showing data
  const COLUMNS = [
    {
      name: 'SubGroup Code',
      selector: (row) => row?.id,
      cell: (row) => printView.renderIdentifierButton(row),
      sortable: true,
      width: '8rem',
    },
    {
      name: 'SubGroup Name',
      selector: (row) => row?.name,
      sortable: true,
      wrap: true,
    },
    {
      name: 'Group',
      selector: (row) => row?.group,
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
            const data = await new AccountSubGroupService().getOne(id);
            setDetails(data);
          } catch (err) {
            console.log(err);
          }
        }

        // EffectModal is for showing details

        return (
          <div className='flex space-x-3 rtl:space-x-reverse'>
            <Renderer permissions={[permissions.accSubGroup.update]}>
              <UpdateAccountSubGroupModal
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

  // account sub group list
  const [asubgroups, setAccountSubGroups] = useState([]);

  const [getLoading, setGetLoading] = useState(false);
  const [lookupSyncing, setLookupSyncing] = useState(false);
  const [tableSyncing, setTableSyncing] = useState(false);
  const { darkMode } = useSelector((state) => state.layout);

  //  Call init theme like this
  initTheme();

  // Supplementary form states
  const [agroups, setAccountGroups] = useState([]);

  async function getAll() {
    setGetLoading(true);
    try {
      const data = await new AccountSubGroupService().getAll();
      setAccountSubGroups(data);
    } catch (err) {
      console.log(err);
    }
    setGetLoading(false);
  }
  // Helper data
  async function getSupplements() {
    try {
      const groupData = await new AccountGroupService().getAll();

      const grus = groupData?.map((agr) => ({
        label: agr?.name,
        value: agr?.id,
      }));

      setAccountGroups(grus);
    } catch (err) {
      console.log(err);
    }
  }

  // Runs once, to get data
  useEffect(() => {
    getAll();
    getSupplements();
  }, []);

  const syncAccountSubGroupLookups = async () => {
    setLookupSyncing(true);
    try {
      await getSupplements();
    } finally {
      setLookupSyncing(false);
    }
  };

  const syncAccountSubGroupsTable = async () => {
    setTableSyncing(true);
    try {
      await getAll();
    } finally {
      setTableSyncing(false);
    }
  };

  const data = useMemo(
    () =>
      asubgroups?.map((sgru) => ({
        ...sgru,
        group: sgru?.accountGroup?.name,
        action: sgru?.id,
      })),
    [asubgroups]
  );

  // Form state
  const [name, setName] = useState('');
  const [groupId, setGroupId] = useState('');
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
      payload.append('groupId', groupId);
      payload.append('description', description);

      const data = await new AccountSubGroupService().create(payload);

      const msg = 'Account SubGroup added!';
      setSuccess(msg);
      await getAll();
      setShowCreateModal(false);
      toast.success(msg);

      setName('');
      setGroupId('');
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
      <h4>Account Sub Group</h4>
      <div className='flex justify-end my-2 gap-4 items-center'>
        <ScmSectionSyncButton
          onClick={syncAccountSubGroupLookups}
          syncing={lookupSyncing}
          disabled={lookupSyncing}
          label='Sync subgroup lookups'
        />
        {printView.showPrintView ? (
          <PrintOrientationToggle
            value={printView.printOrientation}
            onChange={printView.setPrintOrientation}
            className=""
          />
        ) : null}
        <Renderer permissions={[permissions.accSubGroup.print]}>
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
        <Renderer permissions={[permissions.accSubGroup.create]}>
          <Modal
            title='Add AccountSubGroup'
            label='Add Account SubGroup'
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
                label='SubGroup Name'
                placeholder='Enter SubGroup Name here'
                type='text'
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
              <Select
                label='Group'
                placeholder='Select group'
                options={agroups}
                value={groupId}
                onChange={(e) => setGroupId(e.target.value)}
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
          documentType='account_sub_group_summary_report'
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
          <ExportCSV data={asubgroups} />

          <DataTable
            tableKey="account-sub-group-index-v2"
            // Must use the name solarzied
            theme={darkMode ? 'solarized' : 'default'}
            title='Manage Account SubGroup'
            columns={columns}
            // These two lines for fixed header and scroll size

            fixedHeader
            fixedHeaderScrollHeight='800px'
            data={data}
            paginationRowsPerPageOptions={[25, 50, 100]}
            paginationPerPage={25} // Setting the initial page size to 10
            customStyles={customStyles}
            onSync={syncAccountSubGroupsTable}
            syncing={tableSyncing}
            syncDisabled={getLoading || tableSyncing}
            syncLabel='Sync subgroups'
            pagination
          />
        </Card>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType='account_sub_group_summary_report'
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
};
export default AccountSubGroupIndex;
