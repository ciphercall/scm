// General imports
import React, { useState, useMemo, useEffect } from 'react';
import GlobalFilter from '../table/react-tables/GlobalFilter';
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
import {
  useTable,
  useRowSelect,
  useSortBy,
  useGlobalFilter,
  usePagination
} from 'react-table';
import { toast } from 'react-toastify';
import EffectModal from '@/components/ui/EffectModal';

// Services
import SMSService from '@/services/SMSService';

// specific components
import UpdateSMSModal from '@/components/encaps/sms/UpdateSMSModal';
import DeleteSMSDialog from '@/components/encaps/sms/DeleteSMSDialog';
import SMSDetails from '@/components/encaps/sms/SMSDetails';
import UpdateSMSStatus from '@/components/encaps/sms/UpdateSMSStatus';
import Renderer from '@/components/ui/authorization/Renderer';
import permissions from '@/constant/permissions';
import { getErrorMessage } from "@/lib/errorEnvelope";

const IndeterminateCheckbox = React.forwardRef(
  ({ indeterminate, ...rest }, ref) => {
    const defaultRef = React.useRef();
    const resolvedRef = ref || defaultRef;

    React.useEffect(() => {
      resolvedRef.current.indeterminate = indeterminate;
    }, [resolvedRef, indeterminate]);

    return (
      <>
        <input
          type='checkbox'
          ref={resolvedRef}
          {...rest}
          className='table-checkbox'
        />
      </>
    );
  }
);

const SMSIndex = () => {
  // Columns for showing data
  const COLUMNS = [
    {
      Header: 'ID',
      accessor: 'id',
      Cell: row => <span>{row?.cell?.value}</span>
    },
    {
      Header: 'API Key',
      accessor: 'apiKey',
      Cell: row => <span>{row?.cell?.value}</span>
    },
    {
      Header: 'Sender Id',
      accessor: 'senderId',
      Cell: row => <span>{row?.cell?.value}</span>
    },
    {
      Header: 'Language',
      accessor: 'language',
      Cell: row => <span>{row?.cell?.value}</span>
    },
    {
      Header: 'Type',
      accessor: 'type',
      Cell: row => <span>{row?.cell?.value}</span>
    },
    {
      Header: 'URL',
      accessor: 'url',
      Cell: row => <span>{row?.cell?.value}</span>
    },
    {
      Header: 'Header Text EN',
      accessor: 'headerTxtEn',
      Cell: row => <span>{row?.cell?.value}</span>
    },
    {
      Header: 'Header Text BN',
      accessor: 'headerTxtBn',
      Cell: row => <span>{row?.cell?.value}</span>
    },
    {
      Header: 'Footer Text EN',
      accessor: 'footerTxtEn',
      Cell: row => <span>{row?.cell?.value}</span>
    },
    {
      Header: 'Footer Text BN',
      accessor: 'footerTxtBn',
      Cell: row => <span>{row?.cell?.value}</span>
    },
    // {
    //   Header: "Status",
    //   accessor: "status",
    //   Cell: (row) => {
    //     //  SMS details
    //     const [details, setDetails] = useState(null);

    //     // Get details
    //     async function getOne(id) {
    //       try {
    //         const data = await new SMSService().getOne(id);
    //         setDetails(data);
    //       } catch (err) {
    //         console.log(err);
    //       }
    //     }

    //     return (
    //       <UpdateSMSStatus
    //         onOpen={() => getOne(row?.cell?.value?.id)}
    //         label={row?.cell?.value?.status}
    //         details={details}
    //         onSuccess={getAll}
    //       />
    //     );
    //   },
    // },
    {
      Header: 'action',
      accessor: 'action', // Action is id
      Cell: row => {
        const [details, setDetails] = useState(null);

        async function getOne(id) {
          try {
            const data = await new SMSService().getOne(id);
            setDetails(data);
          } catch (err) {
            console.log(err);
          }
        }
        // EffectModal is for showing details
        return (
          <div className='flex space-x-3 rtl:space-x-reverse'>
            <Renderer permissions={[permissions.sms.read]}>
              <EffectModal
                title='SMS Details'
                label='Details'
                labelClass='btn-success'
                onOpen={() => getOne(row?.cell?.value)}
              >
                <SMSDetails details={details} />
              </EffectModal>
            </Renderer>
            <Renderer permissions={[permissions.sms.update]}>
              <UpdateSMSModal
                onOpen={() => getOne(row?.cell?.value)}
                details={details}
                onSuccess={getAll}
              />
            </Renderer>
            <Renderer permissions={[permissions.sms.delete]}>
              <DeleteSMSDialog
                id={row?.cell?.value}
                onSuccess={getAll}
                name={''}
              />
            </Renderer>
          </div>
        );
      }
    }
  ];

  const columns = useMemo(() => COLUMNS, []);

  // SMS list
  const [sms, setSms] = useState([]);

  const [getLoading, setGetLoading] = useState(false);

  async function getAll() {
    setGetLoading(true);
    try {
      const data = await new SMSService().getAll();
      setSms(data);
    } catch (err) {
      console.log(err);
    }
    setGetLoading(false);
  }

  // Runs once, to get data
  useEffect(() => {
    getAll();
  }, []);

  const data = useMemo(
    () =>
      sms?.map(sm => ({
        ...sm,
        action: sm?.id,
        status: { id: sm?.id, status: sm?.status }
      })),
    [sms]
  );

  // Table instance for data table
  const tableInstance = useTable(
    {
      columns,
      data,
      initialState: { pageSize: 5 }
    },

    useGlobalFilter,
    useSortBy,
    usePagination,
    useRowSelect,

    hooks => {
      hooks.visibleColumns.push(columns => [
        {
          id: 'selection',
          Header: ({ getToggleAllRowsSelectedProps }) => (
            <div>
              <IndeterminateCheckbox {...getToggleAllRowsSelectedProps()} />
            </div>
          ),
          Cell: ({ row }) => (
            <div>
              <IndeterminateCheckbox {...row.getToggleRowSelectedProps()} />
            </div>
          )
        },
        ...columns
      ]);
    }
  );
  const {
    getTableProps,
    getTableBodyProps,
    headerGroups,
    footerGroups,
    page,
    nextPage,
    previousPage,
    canNextPage,
    canPreviousPage,
    pageOptions,
    state,
    gotoPage,
    pageCount,
    setPageSize,
    setGlobalFilter,
    prepareRow
  } = tableInstance;

  const { globalFilter, pageIndex, pageSize } = state;

  // Form state
  const [apiKey, setApiKey] = useState('');
  const [senderId, setSenderId] = useState('');
  const [language, setLanguage] = useState('');
  const [type, setType] = useState('');
  const [url, setUrl] = useState('');
  const [headerTxtEn, setHeaderTxtEn] = useState('');
  const [headerTxtBn, setHeaderTxtBn] = useState('');
  const [footerTxtEn, setFooterTxtEn] = useState('');
  const [footerTxtBn, setFooterTxtBn] = useState('');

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
      payload.append('apiKey', apiKey);
      payload.append('senderId', '2');
      payload.append('language', language);
      payload.append('type', type);
      payload.append('url', url);
      payload.append('headerTxtEn', headerTxtEn);
      payload.append('headerTxtBn', headerTxtBn);
      payload.append('footerTxtEn', footerTxtEn);
      payload.append('footerTxtBn', footerTxtBn);

      const data = await new SMSService().create(payload);

      const msg = 'SMS added!';
      setSuccess(msg);
      await getAll();
      setShowCreateModal(false);
      toast.success(msg);

      setApiKey('');
      setLanguage('');
      setType('');
      setUrl('');
      setHeaderTxtEn('');
      setHeaderTxtBn('');
      setFooterTxtEn('');
      setFooterTxtBn('');
    } catch (err) {
      console.log(err);
      setError(getErrorMessage(err, "Could not save your changes. Check the highlighted fields and try again."));
      setValMsgs(err?.response?.data?.errors);
    }
    setLoading(false);
  }

  return (
    <div>
      <h4>SMS</h4>
      <div className='flex justify-end my-2'>
        <Renderer permissions={[permissions.sms.create]}>
          <Modal
            title='Add SMS'
            label='Add'
            className='max-w-5xl'
            themeClass='bg-primary-500'
            activeModal={showCreateModal}
            setActiveModal={() => setShowCreateModal(true)}
            onClose={() => setShowCreateModal(false)}
          >
            <form
              className='text-base text-slate-600 dark:text-slate-300'
              onSubmit={handleCreate}
            >
              <div className='grid grid-cols-1 sm:grid-cols-2 gap-4'>
                <div className=''>
                  <Textinput
                    label='API Key'
                    placeholder='API Key'
                    type='text'
                    value={apiKey}
                    onChange={e => setApiKey(e.target.value)}
                    required
                  />
                  <Select
                    label={'Language'}
                    value={language}
                    onChange={e => setLanguage(e.target.value)}
                    options={[
                      { label: 'English', value: 'English' },
                      { label: 'Bangla', value: 'Bangla' }
                    ]}
                    className='my-4'
                    required
                  />
                  <Textarea
                    label='Header Text in English'
                    placeholder='Header Text in English'
                    type='text'
                    value={headerTxtEn}
                    onChange={e => setHeaderTxtEn(e.target.value)}
                    required
                  />
                  <Textarea
                    label='Footer Text in English'
                    placeholder='Footer Text in English'
                    type='text'
                    value={footerTxtEn}
                    onChange={e => setFooterTxtEn(e.target.value)}
                    required
                  />
                </div>
                <div className=''>
                  <Textinput
                    label='URL'
                    placeholder='URL'
                    type='text'
                    value={url}
                    onChange={e => setUrl(e.target.value)}
                    required
                  />
                  <Select
                    label={'Type'}
                    value={type}
                    onChange={e => setType(e.target.value)}
                    options={[
                      {
                        label: 'Onboarding Messages',
                        value: 'Onboarding Messages'
                      },
                      {
                        label: 'Recruitment Messages',
                        value: 'Recruitment Messages'
                      },
                      {
                        label: 'Leave and Attendance Messages',
                        value: 'Leave and Attendance Messages'
                      }
                    ]}
                    className='my-4'
                    required
                  />
                  <Textarea
                    label='Header Text in Bangla'
                    placeholder='Header Text in Bangla'
                    type='text'
                    value={headerTxtBn}
                    onChange={e => setHeaderTxtBn(e.target.value)}
                  />
                  <Textarea
                    label='Footer Text in Bangla'
                    placeholder='Footer Text in Bangla'
                    type='text'
                    value={footerTxtBn}
                    onChange={e => setFooterTxtBn(e.target.value)}
                  />
                </div>
              </div>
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
      {getLoading ? (
        <Loading />
      ) : (
        <Card>
          <div className='md:flex justify-between items-center mb-6'>
            <h4 className='card-title'>SMS Records</h4>
            <div>
              <GlobalFilter filter={globalFilter} setFilter={setGlobalFilter} />
            </div>
          </div>
          <div className='overflow-x-auto -mx-6'>
            <div className='inline-block min-w-full align-middle'>
              <div className='overflow-hidden '>
                <table
                  className='min-w-full divide-y divide-slate-100 table-fixed dark:divide-slate-700'
                  {...getTableProps}
                >
                  <thead className='bg-slate-200 dark:bg-slate-700'>
                    {headerGroups.map(headerGroup => (
                      <tr {...headerGroup.getHeaderGroupProps()}>
                        {headerGroup.headers.map(column => (
                          <th
                            {...column.getHeaderProps(
                              column.getSortByToggleProps()
                            )}
                            scope='col'
                            className=' table-th '
                          >
                            {column.render('Header')}
                            <span>
                              {column.isSorted
                                ? column.isSortedDesc
                                  ? ' 🔽'
                                  : ' 🔼'
                                : ''}
                            </span>
                          </th>
                        ))}
                      </tr>
                    ))}
                  </thead>
                  <tbody
                    className='bg-white divide-y divide-slate-100 dark:bg-slate-800 dark:divide-slate-700'
                    {...getTableBodyProps}
                  >
                    {page.map(row => {
                      prepareRow(row);
                      return (
                        <tr {...row.getRowProps()}>
                          {row.cells.map(cell => {
                            return (
                              <td {...cell.getCellProps()} className='table-td'>
                                {cell.render('Cell')}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
          <div className='md:flex md:space-y-0 space-y-5 justify-between mt-6 items-center'>
            <div className=' flex items-center space-x-3 rtl:space-x-reverse'>
              <select
                className='form-control py-2 w-max'
                value={pageSize}
                onChange={e => setPageSize(Number(e.target.value))}
              >
                {[5, 10, 15].map(pageSize => (
                  <option key={pageSize} value={pageSize}>
                    Show {pageSize}
                  </option>
                ))}
              </select>
              <span className='text-sm font-medium text-slate-600 dark:text-slate-300'>
                Page{' '}
                <span>
                  {pageIndex + 1} of {pageOptions.length}
                </span>
              </span>
            </div>
            <ul className='flex items-center  space-x-3  rtl:space-x-reverse'>
              <li className='text-xl leading-4 text-slate-900 dark:text-white rtl:rotate-180'>
                <button
                  className={` ${
                    !canPreviousPage ? 'opacity-50 cursor-not-allowed' : ''
                  }`}
                  onClick={() => gotoPage(0)}
                  disabled={!canPreviousPage}
                >
                  <Icon icon='heroicons:chevron-double-left-solid' />
                </button>
              </li>
              <li className='text-sm leading-4 text-slate-900 dark:text-white rtl:rotate-180'>
                <button
                  className={` ${
                    !canPreviousPage ? 'opacity-50 cursor-not-allowed' : ''
                  }`}
                  onClick={() => previousPage()}
                  disabled={!canPreviousPage}
                >
                  Prev
                </button>
              </li>
              {pageOptions.map((page, pageIdx) => (
                <li key={pageIdx}>
                  <button
                    href='#'
                    aria-current='page'
                    className={` ${
                      pageIdx === pageIndex
                        ? 'bg-slate-900 dark:bg-slate-600  dark:text-slate-200 text-white font-medium '
                        : 'bg-slate-100 dark:bg-slate-700 dark:text-slate-400 text-slate-900  font-normal  '
                    }    text-sm rounded leading-[16px] flex h-6 w-6 items-center justify-center transition-all duration-150`}
                    onClick={() => gotoPage(pageIdx)}
                  >
                    {page + 1}
                  </button>
                </li>
              ))}
              <li className='text-sm leading-4 text-slate-900 dark:text-white rtl:rotate-180'>
                <button
                  className={` ${
                    !canNextPage ? 'opacity-50 cursor-not-allowed' : ''
                  }`}
                  onClick={() => nextPage()}
                  disabled={!canNextPage}
                >
                  Next
                </button>
              </li>
              <li className='text-xl leading-4 text-slate-900 dark:text-white rtl:rotate-180'>
                <button
                  onClick={() => gotoPage(pageCount - 1)}
                  disabled={!canNextPage}
                  className={` ${
                    !canNextPage ? 'opacity-50 cursor-not-allowed' : ''
                  }`}
                >
                  <Icon icon='heroicons:chevron-double-right-solid' />
                </button>
              </li>
            </ul>
          </div>
        </Card>
      )}
    </div>
  );
};
export default SMSIndex;
