import React, { useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { ScmDataTable as DataTable } from '@/components/scm';
import Button from '@/components/ui/Button';
import Loading from '@/components/Loading';
import Renderer from '@/components/ui/authorization/Renderer';
import PermissionService from '@/services/PermissionService';
import AuthorizationService from '@/services/AuthorizationService';
import DocumentPdfViewerPanel from '@/components/printing/DocumentPdfViewerPanel';
import DocumentSinglePreviewModal from '@/components/printing/DocumentSinglePreviewModal';
import useDocumentPrintView from '@/hooks/useDocumentPrintView';
import initTheme from '@/components/ui/data-table-component/CustomTheme';
import { getCustomStyles } from '@/components/ui/data-table-component/CustomStyles';
import appPermissions from '@/constant/permissions';
import { getErrorMessage } from "@/lib/errorEnvelope";

const PermissionsIndex = () => {
  const { darkMode } = useSelector((state) => state.layout);
  const authUser = useSelector((state) => state.auth.user);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canPrint = authorizationService.canRender([appPermissions.permissions.print], authUser?.permissions || []);
  const printView = useDocumentPrintView('permissions_summary_report', { canPrint });
  const [permissions, setPermissions] = useState([]);
  const [getLoading, setGetLoading] = useState(false);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [tableSyncing, setTableSyncing] = useState(false);

  initTheme();

  async function getAll() {
    setGetLoading(true);
    setError('');

    try {
      const list = await new PermissionService().getAll();
      setPermissions(Array.isArray(list) ? list : []);
    } catch (err) {
      console.log(err);
      setPermissions([]);
      setError(getErrorMessage(err, "Failed to load permissions. Please try again."));
    }

    setGetLoading(false);
  }

  useEffect(() => {
    getAll();
  }, []);

  const syncPermissionsTable = async () => {
    setTableSyncing(true);
    try {
      await getAll();
    } finally {
      setTableSyncing(false);
    }
  };

  const data = useMemo(
    () => permissions.map((item) => ({
      id: item?.permissionId,
      name: item?.permissionName,
      module: String(item?.permissionName || '').split('.')[0] || 'uncategorized',
      action: String(item?.permissionName || '').split('.')[1] || 'general',
    })),
    [permissions],
  );

  const moduleCount = useMemo(
    () => new Set(data.map((item) => item.module).filter(Boolean)).size,
    [data],
  );

  const filteredData = useMemo(() => {
    if (!searchTerm) {
      return data;
    }

    const query = searchTerm.toLowerCase();
    return data.filter((item) => (
      String(item.name || '').toLowerCase().includes(query)
      || String(item.module || '').toLowerCase().includes(query)
      || String(item.action || '').toLowerCase().includes(query)
      || String(item.id || '').includes(query)
    ));
  }, [data, searchTerm]);

  const columns = useMemo(
    () => [
      {
        name: 'Permission Code',
        selector: (row) => row.id,
        cell: (row) => printView.renderIdentifierButton(row),
        sortable: true,
        width: '140px',
        center: true,
      },
      {
        name: 'Permission Name',
        selector: (row) => row.name,
        sortable: true,
        grow: 1.3,
        wrap: true,
      },
      {
        name: 'Module',
        selector: (row) => row.module,
        sortable: true,
        grow: 1,
        wrap: true,
      },
      {
        name: 'Action',
        selector: (row) => row.action,
        sortable: true,
        width: '140px',
        center: true,
      },
    ],
    [printView],
  );

  return (
    <div className='space-y-6 p-6'>
      <section className='rounded-[30px] border border-slate-200/80 bg-[radial-gradient(circle_at_top_left,_rgba(56,189,248,0.16),_transparent_28%),linear-gradient(135deg,_rgba(255,255,255,0.98),_rgba(248,250,252,0.95))] p-6 shadow-[0_24px_70px_-46px_rgba(15,23,42,0.5)] dark:border-slate-700/80 dark:bg-[radial-gradient(circle_at_top_left,_rgba(56,189,248,0.12),_transparent_24%),linear-gradient(135deg,_rgba(15,23,42,0.97),_rgba(30,41,59,0.94))]'>
        <div className='inline-flex rounded-full bg-white/80 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-sky-700 shadow-sm ring-1 ring-slate-200/70 dark:bg-slate-900/80 dark:text-sky-300 dark:ring-slate-700/70'>
          User & Admin
        </div>
        <h1 className='mt-4 text-3xl font-black tracking-tight text-slate-900 dark:text-white'>
          Permissions
        </h1>
        <p className='mt-3 max-w-3xl text-sm leading-7 text-slate-600 dark:text-slate-300'>
          Permissions are now treated as a seeded backend catalog tied to the modules that already exist. This screen is read-only by design, and role management is the place where users assign those permissions.
        </p>
        <div className='mt-5 flex flex-wrap gap-3 text-sm text-slate-600 dark:text-slate-300'>
          <span className='rounded-full bg-white/80 px-3 py-1 shadow-sm ring-1 ring-slate-200/70 dark:bg-slate-900/80 dark:ring-slate-700/70'>Total permissions: {data.length}</span>
          <span className='rounded-full bg-white/80 px-3 py-1 shadow-sm ring-1 ring-slate-200/70 dark:bg-slate-900/80 dark:ring-slate-700/70'>Modules: {moduleCount}</span>
          <span className='rounded-full bg-white/80 px-3 py-1 shadow-sm ring-1 ring-slate-200/70 dark:bg-slate-900/80 dark:ring-slate-700/70'>Visible rows: {filteredData.length}</span>
        </div>
      </section>

      {error && (
        <div className='rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200'>
          {error}
        </div>
      )}

      <section className='rounded-[28px] border border-slate-200/80 bg-white/95 p-5 shadow-[0_24px_55px_-36px_rgba(15,23,42,0.45)] dark:border-slate-700/80 dark:bg-slate-900/90'>
        <div className='mb-5 rounded-2xl border border-sky-200 bg-sky-50/80 px-4 py-3 text-sm leading-6 text-sky-800 dark:border-sky-500/30 dark:bg-sky-950/30 dark:text-sky-200'>
          Add, edit, and delete permission actions are intentionally disabled. To introduce a new permission, update the backend catalog and re-run the permission seeder; to grant access, assign the seeded permission to a role.
        </div>
        <div className='mb-5 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between'>
          <div>
            <div className='text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400'>Access Catalog</div>
            <h2 className='mt-1 text-xl font-black tracking-tight text-slate-900 dark:text-white'>Seeded permission catalog</h2>
          </div>
          <div className='flex flex-1 flex-col gap-3 sm:flex-row sm:items-end xl:max-w-2xl xl:justify-end'>
            <div className='flex-1 min-w-[240px]'>
              <label
                htmlFor='permissions-index-search'
                className='block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100'
              >
                Search
              </label>
              <input
                id='permissions-index-search'
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder='Search by id, permission name, module, or action...'
                className='h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500'
              />
            </div>
            {printView.showPrintView ? (
          <PrintOrientationToggle
            value={printView.printOrientation}
            onChange={printView.setPrintOrientation}
          />
        ) : null}
        <Renderer permissions={[appPermissions.permissions.print]}>
              <Button
                text={printView.showPrintView ? 'Back to Table' : 'Print Report'}
                icon={printView.showPrintView ? 'heroicons:table-cells' : 'heroicons:printer'}
                className='btn-sm bg-success-600 h-full min-h-[48px] px-5'
                textColor='text-black'
                onClick={printView.toggleSummaryView}
              />
            </Renderer>
          </div>
        </div>

        {printView.showPrintView ? (
          <DocumentPdfViewerPanel
            documentType='permissions_summary_report'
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
              onSync={syncPermissionsTable}
              syncing={tableSyncing}
              syncDisabled={getLoading || tableSyncing}
              syncLabel='Sync permission catalog'
              pagination
              paginationPerPage={25}
              paginationRowsPerPageOptions={[10, 25, 50, 100]}
              highlightOnHover
              striped
              responsive
              noDataComponent={<div className='px-4 py-10 text-sm text-slate-500 dark:text-slate-300'>No permissions matched the current filter.</div>}
            />
          </div>
        )}
      </section>

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType='permissions_summary_report'
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
};

export default PermissionsIndex;
