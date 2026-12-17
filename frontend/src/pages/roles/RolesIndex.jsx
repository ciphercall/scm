// General imports
import React, { useState, useMemo, useEffect } from 'react';
import Icon from '@/components/ui/Icon';
import Tooltip from '@/components/ui/Tooltip';
import Button from '@/components/ui/Button';
import Loading from '@/components/Loading';
import { toast } from 'react-toastify';
import DeleteRoleDialog from '@/components/encaps/roles/DeleteRoleDialog';
import RoleService from '@/services/RoleService';
import PermissionService from '@/services/PermissionService';
import { Link } from 'react-router-dom';
import { getApiErrorMessage, showErrorToast } from '@/utils/sweetAlertToast';
import { ScmDataTable as DataTable, ScmSectionSyncButton } from '@/components/scm';
import { useSelector } from 'react-redux';
import AuthorizationService from '@/services/AuthorizationService';
import DocumentPdfViewerPanel from '@/components/printing/DocumentPdfViewerPanel';
import PrintOrientationToggle from '@/components/printing/PrintOrientationToggle';
import DocumentSinglePreviewModal from '@/components/printing/DocumentSinglePreviewModal';
import useDocumentPrintView from '@/hooks/useDocumentPrintView';
import permissions from '@/constant/permissions';
import initTheme from '@/components/ui/data-table-component/CustomTheme';
import { getCustomStyles } from '@/components/ui/data-table-component/CustomStyles';
import { getErrorMessage } from "@/lib/errorEnvelope";

function mergePermissionIds(currentPermissions = [], nextPermissions = []) {
  return Array.from(
    new Set([...currentPermissions, ...nextPermissions].filter(Number.isInteger))
  );
}

const Roles = () => {
  const { darkMode } = useSelector((state) => state.layout);
  const authUser = useSelector((state) => state.auth.user);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canPrint = authorizationService.canRender([permissions.roles.print], authUser?.permissions || []);
  const printView = useDocumentPrintView('roles_summary_report', { canPrint });
  const [roles, setRoles] = useState([]);
  const [getLoading, setGetLoading] = useState(false);
  const [error, setError] = useState('');
  const [permissionMap, setPermissionMap] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [catalogSyncing, setCatalogSyncing] = useState(false);
  const [tableSyncing, setTableSyncing] = useState(false);

  initTheme();

  async function getAll() {
    setGetLoading(true);
    setError('');

    try {
      const list = await new RoleService().getAll();

      setRoles(Array.isArray(list) ? list : []);
    } catch (err) {
      console.log(err);
      setRoles([]);
      setError(getErrorMessage(err, "Failed to load roles. Please try again."));
    }

    setGetLoading(false);
  }

  async function getSupplements() {
    try {
      const svc = new PermissionService();
      const list = await svc.getAll();
      const map = svc.groupByKey(list);
      setPermissionMap(map);
    } catch (err) {
      console.log(err);
    }
  }

  // Runs once, to get data
  useEffect(() => {
    getAll();
    getSupplements();
  }, []);

  const syncRoleCatalog = async () => {
    setCatalogSyncing(true);
    try {
      await getSupplements();
    } finally {
      setCatalogSyncing(false);
    }
  };

  const syncRolesTable = async () => {
    setTableSyncing(true);
    try {
      await getAll();
    } finally {
      setTableSyncing(false);
    }
  };

  const data = useMemo(
    () =>
      roles?.map(role => ({
        id: role?.roleId,
        roleName: role?.roleName,
        description: role?.description || 'No description provided.',
        action: role?.roleId
      })),
    [roles]
  );

  const filteredData = useMemo(() => {
    if (!searchTerm) {
      return data;
    }

    const query = searchTerm.toLowerCase();
    return data.filter((item) => (
      String(item.roleName || '').toLowerCase().includes(query)
      || String(item.description || '').toLowerCase().includes(query)
      || String(item.id || '').includes(query)
    ));
  }, [data, searchTerm]);

  const columns = useMemo(
    () => [
      {
        name: 'Role Code',
        selector: (row) => row.id,
        cell: (row) => printView.renderIdentifierButton(row),
        sortable: true,
        width: '130px',
        center: true,
      },
      {
        name: 'Role Name',
        selector: (row) => row.roleName,
        sortable: true,
        grow: 1.3,
        wrap: true,
      },
      {
        name: 'Description',
        selector: (row) => row.description,
        sortable: true,
        grow: 2,
        wrap: true,
      },
      {
        name: 'Actions',
        cell: (row) => (
          <div className='flex items-center justify-center gap-2 py-2'>
            <Link to={`/roles/${row.id}`}>
              <Tooltip
                content='View'
                placement='top'
                arrow
                animation='shift-away'
                theme='success'
              >
                <button type='button' className='action-btn bg-success-600'>
                  <Icon icon='heroicons:eye' />
                </button>
              </Tooltip>
            </Link>
            <Link to={`/update-role/${row.id}`}>
              <Tooltip
                content='Update'
                placement='top'
                arrow
                animation='shift-away'
                theme='warning'
              >
                <button type='button' className='action-btn bg-warning-600'>
                  <Icon icon='heroicons:pencil-square' />
                </button>
              </Tooltip>
            </Link>
            <DeleteRoleDialog id={row.id} onSuccess={getAll} name='' />
          </div>
        ),
        minWidth: '180px',
        center: true,
      },
    ],
    [getAll, printView],
  );

  return (
    <div className='space-y-6 p-6'>
      <section className='rounded-[30px] border border-slate-200/80 bg-[radial-gradient(circle_at_top_left,_rgba(251,191,36,0.18),_transparent_28%),linear-gradient(135deg,_rgba(255,255,255,0.98),_rgba(248,250,252,0.95))] p-6 shadow-[0_24px_70px_-46px_rgba(15,23,42,0.5)] dark:border-slate-700/80 dark:bg-[radial-gradient(circle_at_top_left,_rgba(251,191,36,0.12),_transparent_24%),linear-gradient(135deg,_rgba(15,23,42,0.97),_rgba(30,41,59,0.94))]'>
        <div className='inline-flex rounded-full bg-white/80 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-700 shadow-sm ring-1 ring-slate-200/70 dark:bg-slate-900/80 dark:text-amber-300 dark:ring-slate-700/70'>
          User & Admin
        </div>
        <h1 className='mt-4 text-3xl font-black tracking-tight text-slate-900 dark:text-white'>
          Roles
        </h1>
        <p className='mt-3 max-w-3xl text-sm leading-7 text-slate-600 dark:text-slate-300'>
          The older role list was still rendered through the legacy manual grid. This version keeps the same actions and routes, but uses the stable data-table stack so role changes remain visible and easier to manage.
        </p>
        <div className='mt-5 flex flex-wrap gap-3 text-sm text-slate-600 dark:text-slate-300'>
          <span className='rounded-full bg-white/80 px-3 py-1 shadow-sm ring-1 ring-slate-200/70 dark:bg-slate-900/80 dark:ring-slate-700/70'>Total roles: {data.length}</span>
          <span className='rounded-full bg-white/80 px-3 py-1 shadow-sm ring-1 ring-slate-200/70 dark:bg-slate-900/80 dark:ring-slate-700/70'>Permission families: {Object.keys(permissionMap || {}).length}</span>
          <ScmSectionSyncButton
            onClick={syncRoleCatalog}
            syncing={catalogSyncing}
            disabled={catalogSyncing}
            label='Sync role catalog metrics'
          />
        </div>
      </section>

      {error && (
        <div className='rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200'>
          {error}
        </div>
      )}

      <section className='rounded-[28px] border border-slate-200/80 bg-white/95 p-5 shadow-[0_24px_55px_-36px_rgba(15,23,42,0.45)] dark:border-slate-700/80 dark:bg-slate-900/90'>
        <div className='mb-5 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between'>
          <div>
            <div className='text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400'>Access Groups</div>
            <h2 className='mt-1 text-xl font-black tracking-tight text-slate-900 dark:text-white'>Manage roles</h2>
          </div>
          <div className='flex flex-1 flex-col gap-3 sm:flex-row sm:items-end xl:max-w-2xl xl:justify-end'>
            <div className='flex-1 min-w-[240px]'>
              <label
                htmlFor='roles-index-search'
                className='block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100'
              >
                Search
              </label>
              <input
                id='roles-index-search'
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder='Search by id, role name, or description...'
                className='h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500'
              />
            </div>
            {canPrint && (
              <>
                {printView.showPrintView ? (
                  <PrintOrientationToggle
                    value={printView.printOrientation}
                    onChange={printView.setPrintOrientation}
                    className=""
                  />
                ) : null}
              <Button
                text={printView.showPrintView ? 'Back to Table' : 'Print Report'}
                icon={printView.showPrintView ? 'heroicons:table-cells' : 'heroicons:printer'}
                className='bg-success-600 btn-sm h-full min-h-[48px] px-5'
                textColor='text-black'
                onClick={printView.toggleSummaryView}
              />
              </>
            )}
            <Link to='/create-role'>
              <Button text='Add Role' icon='heroicons:plus' className='bg-primary-500 btn-sm h-full min-h-[48px] px-5' />
            </Link>
          </div>
        </div>

        {printView.showPrintView ? (
          <DocumentPdfViewerPanel
            documentType='roles_summary_report'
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
        ) : getLoading ? (
          <Loading />
        ) : (
          <div className='overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700'>
            <DataTable
              theme={darkMode ? 'solarized' : 'default'}
              columns={columns}
              data={filteredData}
              customStyles={getCustomStyles(darkMode)}
              onSync={syncRolesTable}
              syncing={tableSyncing}
              syncDisabled={getLoading || tableSyncing}
              syncLabel='Sync roles table'
              pagination
              paginationPerPage={25}
              paginationRowsPerPageOptions={[10, 25, 50, 100]}
              highlightOnHover
              striped
              responsive
              noDataComponent={<div className='px-4 py-10 text-sm text-slate-500 dark:text-slate-300'>No roles matched the current filter.</div>}
            />
          </div>
        )}
      </section>

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType='roles_summary_report'
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
};

export default Roles;
