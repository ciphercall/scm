import React, { useState, useEffect } from 'react';
import Card from '@/components/ui/Card';
import Textinput from '@/components/ui/Textinput';
import Textarea from '@/components/ui/Textarea';
// Redux
import { handleSidebarCollapsed } from '@/store/layout';
import { useDispatch } from 'react-redux';
import CompanyService from '@/services/CompanyService';
import JournalEntryService from '@/services/JournalEntryService';
import { toast } from 'react-toastify';
import AccountSubGroupService from '@/services/AccountSubGroupService';
import AccountLedgerNameService from '@/services/AccountLedgerNameService';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Button from '@/components/ui/Button';
import Select from 'react-select';
import Loading from '@/components/Loading';

const JournalEntryUpdate = () => {
  // State for journal entries and form input
  // const [entries, setEntries] = useState({});

  const params = useParams();
  const id = params.id;
  const navigate = useNavigate();
  const [readLoading, setReadLoading] = useState(true);

  const [inputData, setInputData] = useState({
    id: '',
    voucherNo: '',
    voucherDate: '',
    companyId: '',
    note: '',
    debitSubGroupId: '',
    debitHeadId: '',
    debit: '',
    creditSubGroupId: '',
    creditHeadId: '',
    credit: '',
    checkNo: '',
    checkDate: '',
    trxId: '',
    ref: '',
  });

  // useEffect(() => {
  //   const getExistingData = async () => {
  //     const data = await new JournalEntryService().getOne(id);
  //     console.log('one data', data);
  //     setInputData({
  //       id: data.id,
  //       voucherNo: data.voucherNo,
  //       voucherDate: data.voucherDate,
  //       companyId: data.company.id,
  //       note: data.note,
  //       debitSubGroupId: data.debitSubGroup.id,
  //       debitHeadId: data.debitHead.id,
  //       debit: data.debit,
  //       creditSubGroupId: data.creditSubGroup.id,
  //       creditHeadId: data.creditHead.id,
  //       credit: data.credit,
  //       checkNo: data.checkNo,
  //       checkDate: data.checkDate,
  //       trxId: data.trxId,
  //       ref: data.ref,
  //     });
  //   };
  //   getExistingData();
  // }, []);

  //loading
  useEffect(() => {
    const getExistingData = async () => {
      setReadLoading(true);
      try {
        const data = await new JournalEntryService().getOne(id);
        setInputData({
          id: data.id,
          voucherNo: data.voucherNo,
          voucherDate: data.voucherDate,
          companyId: data.company.id,
          note: data.note,
          debitSubGroupId: data.debitSubGroup.id,
          debitHeadId: data.debitHead.id,
          debit: data.debit,
          creditSubGroupId: data.creditSubGroup.id,
          creditHeadId: data.creditHead.id,
          credit: data.credit,
          checkNo: data.checkNo,
          checkDate: data.checkDate,
          trxId: data.trxId,
          ref: data.ref,
        });
      } catch (err) {
        console.error('Failed to fetch journal entry data:', err);
      } finally {
        setReadLoading(false);
      }
    };

    getExistingData();
  }, []);

  console.log('input data', inputData);
  // console.log("entries data", entries);

  // const [totalAmount, setTotalAmount] = useState(0);
  const [companyOptions, setCompanyOptions] = useState([]);
  const [subGroups, setSubGroups] = useState([]);
  const [ledgers, setLedgers] = useState([]);
  const [debitLedgersOptions, setDebitLedgersOptions] = useState([]);
  const [creditLedgersOptions, setCreditLedgersOptions] = useState([]);

  console.log('debitLedgersOptions', debitLedgersOptions);

  console.log('ledgeres outsite', ledgers);
  console.log('companyOptions', companyOptions);

  useEffect(() => {
    const fetchSubgroups = async () => {
      const data = await new AccountSubGroupService().getAll();
      setSubGroups(data);
    };

    const fetchLedgers = async () => {
      const data = await new AccountLedgerNameService().getAll();
      setLedgers(data);
    };

    fetchSubgroups();
    fetchLedgers();
  }, []);

  //pre code
  // useEffect(() => {
  //   console.log('hit');
  //   if (inputData.debitHeadId && ledgers.length > 0) {
  //     console.log('hit 1');
  //     console.log('ledgeres', ledgers);
  //     const filtered = ledgers.filter(
  //       (ledger) => ledger.accountSubGroup.id == inputData.debitHeadId
  //     );
  //     console.log('fileted', filtered);
  //     setDebitLedgersOptions(filtered);
  //   }
  // }, [inputData.debitHeadId, ledgers]);

  // useEffect(() => {
  //   if (inputData.creditHeadId && ledgers.length > 0) {
  //     const filtered = ledgers.filter(
  //       (ledger) => ledger.accountSubGroup.id == inputData.creditHeadId
  //     );
  //     if (inputData.debitHeadId == inputData.creditHeadId) {
  //       console.log('hola', filtered);

  //       const filteredMore = filtered.filter(
  //         (item) => item.id != inputData.debitSubGroupId
  //       );
  //       setCreditLedgersOptions(filteredMore);
  //     } else {
  //       setCreditLedgersOptions(filtered);
  //     }
  //   }
  // }, [inputData.creditHeadId, ledgers]);

  // console.log("subGroups", subGroups);

  //New code
  // For Debit Ledgers
  useEffect(() => {
    if (inputData.debitSubGroupId && ledgers.length > 0) {
      const filtered = ledgers.filter(
        (ledger) => ledger.accountSubGroup.id == inputData.debitSubGroupId
      );
      setDebitLedgersOptions(filtered);
    }
  }, [inputData.debitSubGroupId, ledgers]);

  // For Credit Ledgers
  useEffect(() => {
    if (inputData.creditSubGroupId && ledgers.length > 0) {
      const filtered = ledgers.filter(
        (ledger) => ledger.accountSubGroup.id == inputData.creditSubGroupId
      );
      setCreditLedgersOptions(filtered);
    }
  }, [inputData.creditSubGroupId, ledgers]);

  // Function to handle input changes in the form
  const handleInputChange = (field, value) => {
    setInputData({ ...inputData, [field]: value });
  };

  // Function to add a new row to the entries list
  const addRow = () => {
    if (
      !inputData.credit ||
      !inputData.debit ||
      !inputData.companyId ||
      !inputData.voucherNo ||
      !inputData.voucherDate ||
      !inputData.creditHeadId ||
      !inputData.creditSubGroupId ||
      !inputData.debitHeadId ||
      !inputData.debitSubGroupId
    ) {
      toast.error('Please fill up form value.');
      return;
    }

    const debitHeadName =
      subGroups.find((group) => group.id === inputData.debitHeadId)?.name || '';
    const debitSubGroupName =
      ledgers.find((ledger) => ledger.id === inputData.debitSubGroupId)?.name ||
      '';
    const creditHeadName =
      subGroups.find((group) => group.id === inputData.creditHeadId)?.name ||
      '';
    const creditSubGroupName =
      ledgers.find((ledger) => ledger.id === inputData.creditSubGroupId)
        ?.name || '';

    setEntries({
      ...inputData,
      id: Date.now(),
      debitHeadName,
      debitSubGroupName,
      creditHeadName,
      creditSubGroupName,
    });

    // Reset input data after adding the entry
    // setInputData({
    //   // voucherNo: "",
    //   voucherDate: "",
    //   companyId: "",
    //   note: "",
    //   debitSubGroupId: "",
    //   debitHeadId: "",
    //   debit: "",
    //   creditSubGroupId: "",
    //   creditHeadId: "",
    //   credit: "",
    //   checkNo: "",
    //   checkDate: "",
    //   trxId: "",
    //   ref: "",
    // });
  };

  // Function to remove a row
  // const removeRow = (id) => {
  //   setEntries(entries.filter((entry) => entry.id !== id));
  // };

  useEffect(() => {
    const fetchCompany = async () => {
      const comData = await new CompanyService().getSelector();
      console.log('comData', comData);

      const coms = comData?.map((com) => ({
        label: com?.nameEn,
        value: com?.id,
      }));
      setCompanyOptions(coms);
    };
    // if (companyOptions.length == 0) {
    fetchCompany();
    // }
  }, []);

  // Calculate the total amount whenever entries change
  // useEffect(() => {
  //   const total = entries.reduce((sum, entry) => {
  //     const amount = parseFloat(entry.amount) || 0;
  //     return sum + amount;
  //   }, 0);
  //   setTotalAmount(total);
  // }, [entries]);

  const [isDarkMode, setIsDarkMode] = useState(false);
  const dispatch = useDispatch();

  useEffect(() => {
    dispatch(handleSidebarCollapsed(true));
    // Detect dark mode based on a CSS class or theme setting
    setIsDarkMode(
      window.matchMedia &&
        window.matchMedia('(prefers-color-scheme: dark)').matches
    );
    return () => {
      dispatch(handleSidebarCollapsed(false));
    };
  }, []);

  const handleAmountChange = (amount) => {
    setInputData({
      ...inputData,
      credit: amount,
      debit: amount,
    });
  };

  //VoucherNo auto
  // useEffect(() => {
  //   // Fetch the next JEI ID when the component loads
  //   const fetchNextVouNo = async () => {
  //     try {
  //       const nextVouNo =
  //         await new JournalEntryService().autoGenerateJournalVouNo();
  //       if (nextVouNo) {
  //         setInputData({
  //           ...inputData,
  //           voucherNo: nextVouNo,
  //         });
  //         // setVoucher(nextVouNo);
  //       }
  //     } catch (error) {
  //       console.error("Error fetching next JEI ID:", error);
  //     }
  //   };

  //   fetchNextVouNo();
  // }, []);
  //

  //post journal here
  const handleUpdateJournal = async () => {
    await new JournalEntryService().update(inputData.id, inputData);
    navigate('/j-entries');
  };

  if (readLoading) return <Loading />;

  return (
    <>
      <div className='flex justify-end my-2 gap-4'>
        <Link to='/j-entries'>
          <Button
            text='Back'
            icon='heroicons:arrow-left'
            className='btn-sm bg-primary-500'
          />
        </Link>
      </div>
      <div>
        <Card title={'Update Journal'}>
          <div>
            <div className='w-full flex gap-6'>
              <div className='flex-1'>
                {/* <Textinput
                  label='Journal No'
                  type='text'
                  placeholder={'Enter Journal No'}
                  className='mb-1'
                  value={inputData.voucherNo}
                  onChange={(e) =>
                    handleInputChange('voucherNo', e.target.value)
                  }
                /> */}
                <div className=''>
                  <label className='form-label mb-0'>Journal No</label>
                  <input
                    type='text'
                    value={inputData.voucherNo}
                    disabled={true}
                    placeholder='Voucher No'
                    className='w-36 p-2 text-white bg-gray-800 border border-gray-300 rounded-md disabled:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-50'
                  />
                </div>
                <Textinput
                  label='Date'
                  type='date'
                  value={inputData.voucherDate}
                  onChange={(e) =>
                    handleInputChange('voucherDate', e.target.value)
                  }
                />
              </div>
              <div className='flex-1'>
                <div className='mb-1'>
                  <p className='text-sm mb-2 font-medium'>Company</p>
                  <select
                    value={inputData.companyId}
                    onChange={(e) =>
                      handleInputChange('companyId', parseInt(e.target.value))
                    }
                    className='w-full p-2 border rounded-lg'
                  >
                    <option value='' disabled>
                      Select company
                    </option>
                    {companyOptions.map((company) => (
                      <option key={company.value} value={company.value}>
                        {company.label}
                      </option>
                    ))}
                  </select>
                </div>
                <Textarea
                  label='Note'
                  value={inputData.note}
                  onChange={(e) => handleInputChange('note', e.target.value)}
                />
              </div>
            </div>

            {/* Table Section */}
            <div className='overflow-x-auto mt-6'>
              <table className='min-w-full bg-white dark:bg-transparent border rounded-lg'>
                <thead>
                  <tr className='bg-gray-100 dark:bg-transparent'>
                    <th
                      colSpan={2}
                      className='p-3 text-sm font-semibold border-r text-center'
                    >
                      Debit
                    </th>
                    <th className='p-3 text-sm font-semibold border-r text-center'>
                      Amount
                    </th>
                    <th
                      colSpan={2}
                      className='p-3 text-sm font-semibold border-r text-center'
                    >
                      Credit
                    </th>
                    <th
                      colSpan={3}
                      className='p-3 text-sm font-semibold border-r text-center'
                    >
                      Cheque Details
                    </th>
                    <th className='p-3 text-sm font-semibold border-r text-center'>
                      Ref
                    </th>
                    {/* <th className="p-3 text-sm font-semibold text-center">
                      Action
                    </th> */}
                  </tr>
                </thead>
                <tbody>
                  {/* Input Row */}
                  <tr className='border-b'>
                    {/* Debit Sub-Group */}
                    {/* <td className="p-3">
                      <select
                        value={inputData.debitHeadId}
                        onChange={(e) =>
                          handleInputChange(
                            "debitHeadId",
                            parseInt(e.target.value)
                          )
                        }
                        className="w-full p-2 border rounded-lg"
                      >
                        <option value="" disabled>
                          Select Subgroup
                        </option>
                        {subGroups.map((subgroup) => (
                          <option value={subgroup.id} key={subgroup.id}>
                            {subgroup.name}
                          </option>
                        ))}
                      </select>
                    </td> */}

                    {/* Debit Ledger */}
                    {/* <td className="p-3 border-r">
                      <select
                        disabled={!inputData.debitHeadId}
                        value={inputData.debitSubGroupId || ""}
                        onChange={(e) => {
                          handleInputChange(
                            "debitSubGroupId",
                            parseInt(e.target.value)
                          );
                        }}
                        className="w-full p-2 border rounded-lg"
                      >
                        <option value="" disabled>
                          Select Ledger
                        </option>
                        {debitLedgersOptions.map((ledger) => (
                          <option value={ledger.id} key={ledger.id}>
                            {ledger.name}
                          </option>
                        ))}
                      </select>
                    </td> */}

                    {/* Debit Sub-Group */}
                    <td className='p-3'>
                      <Select
                        options={subGroups.map((subgroup) => ({
                          value: subgroup.id,
                          label: subgroup.name,
                        }))}
                        value={
                          inputData.debitSubGroupId
                            ? {
                                value: inputData.debitSubGroupId,
                                label:
                                  subGroups.find(
                                    (s) => s.id === inputData.debitSubGroupId
                                  )?.name || 'Select Subgroup',
                              }
                            : null
                        }
                        onChange={(selectedOption) =>
                          handleInputChange(
                            'debitSubGroupId',
                            selectedOption ? selectedOption.value : ''
                          )
                        }
                        placeholder='Select Subgroup'
                        isClearable
                        menuPortalTarget={document.body}
                        styles={{
                          menuPortal: (base) => ({ ...base, zIndex: 9999 }),
                        }}
                      />
                    </td>

                    {/* Debit Ledger */}
                    <td className='p-3 border-r'>
                      <Select
                        isDisabled={!inputData.debitSubGroupId}
                        options={debitLedgersOptions.map((ledger) => ({
                          value: ledger.id,
                          label: ledger.name,
                        }))}
                        value={
                          inputData.debitHeadId
                            ? {
                                value: inputData.debitHeadId,
                                label:
                                  debitLedgersOptions.find(
                                    (l) => l.id === inputData.debitHeadId
                                  )?.name || 'Select Ledger',
                              }
                            : null
                        }
                        onChange={(selectedOption) =>
                          handleInputChange(
                            'debitHeadId',
                            selectedOption ? selectedOption.value : ''
                          )
                        }
                        placeholder='Select Ledger'
                        isClearable
                        menuPortalTarget={document.body}
                        styles={{
                          menuPortal: (base) => ({ ...base, zIndex: 9999 }),
                        }}
                      />
                    </td>

                    {/* Amount */}
                    <td className='p-3 border-r'>
                      <input
                        type='number'
                        placeholder='amount'
                        value={inputData.credit}
                        onChange={(e) =>
                          handleAmountChange(Number(e.target.value))
                        }
                        className='w-full p-2 border rounded-lg'
                      />
                    </td>

                    {/* Credit Ledger */}
                    {/* <td className='p-3'>
                      <select
                        value={inputData.creditHeadId}
                        onChange={(e) =>
                          handleInputChange(
                            'creditHeadId',
                            parseInt(e.target.value)
                          )
                        }
                        className='w-full p-2 border rounded-lg'
                      >
                        <option value='' disabled>
                          Select subgroup
                        </option>
                        {subGroups.map((subgroup) => (
                          <option value={subgroup.id} key={subgroup.id}>
                            {subgroup.name}
                          </option>
                        ))}
                      </select>
                    </td> */}

                    {/* Credit Sub-Group */}
                    {/* <td className='p-3 border-r'>
                      <select
                        value={inputData.creditSubGroupId}
                        disabled={!inputData.creditHeadId}
                        onChange={(e) =>
                          handleInputChange(
                            'creditSubGroupId',
                            parseInt(e.target.value)
                          )
                        }
                        className='w-full p-2 border rounded-lg'
                      >
                        <option value=''>Select ledgers</option>
                        {creditLedgersOptions.map((ledger) => (
                          <option value={ledger.id} key={ledger.id}>
                            {ledger.name}
                          </option>
                        ))}
                      </select>
                    </td> */}

                    {/* Credit Sub-Group */}
                    <td className='p-3'>
                      <Select
                        options={subGroups.map((subgroup) => ({
                          value: subgroup.id,
                          label: subgroup.name,
                        }))}
                        value={
                          inputData.creditSubGroupId
                            ? {
                                value: inputData.creditSubGroupId,
                                label:
                                  subGroups.find(
                                    (s) => s.id === inputData.creditSubGroupId
                                  )?.name || 'Select Subgroup',
                              }
                            : null
                        }
                        onChange={(selectedOption) =>
                          handleInputChange(
                            'creditSubGroupId',
                            selectedOption ? selectedOption.value : ''
                          )
                        }
                        placeholder='Select Subgroup'
                        isClearable
                        menuPortalTarget={document.body}
                        styles={{
                          menuPortal: (base) => ({ ...base, zIndex: 9999 }),
                        }}
                      />
                    </td>

                    {/* Credit Ledger */}
                    <td className='p-3 border-r'>
                      <Select
                        isDisabled={!inputData.creditSubGroupId}
                        options={creditLedgersOptions.map((ledger) => ({
                          value: ledger.id,
                          label: ledger.name,
                        }))}
                        value={
                          inputData.creditHeadId
                            ? {
                                value: inputData.creditHeadId,
                                label:
                                  creditLedgersOptions.find(
                                    (l) => l.id === inputData.creditHeadId
                                  )?.name || 'Select Ledger',
                              }
                            : null
                        }
                        onChange={(selectedOption) =>
                          handleInputChange(
                            'creditHeadId',
                            selectedOption ? selectedOption.value : ''
                          )
                        }
                        placeholder='Select Ledger'
                        isClearable
                        menuPortalTarget={document.body}
                        styles={{
                          menuPortal: (base) => ({ ...base, zIndex: 9999 }),
                        }}
                      />
                    </td>

                    {/* Cheque No and Date */}
                    <td className='p-3'>
                      <input
                        type='text'
                        placeholder='txnId'
                        value={inputData.trxId}
                        onChange={(e) =>
                          handleInputChange('trxId', e.target.value)
                        }
                        className='w-full p-2 border rounded-lg'
                      />
                    </td>
                    <td className='p-3'>
                      <input
                        type='text'
                        placeholder='Cheque No'
                        value={inputData.checkNo}
                        onChange={(e) =>
                          handleInputChange('checkNo', e.target.value)
                        }
                        className='w-full p-2 border rounded-lg'
                      />
                    </td>
                    <td className='p-3 border-r'>
                      <input
                        type='date'
                        value={inputData.checkDate}
                        onChange={(e) =>
                          handleInputChange('checkDate', e.target.value)
                        }
                        className='w-full p-2 border rounded-lg'
                      />
                    </td>

                    {/* Reference */}
                    <td className='p-3 border-r'>
                      <input
                        type='text'
                        placeholder='Ref'
                        value={inputData.ref}
                        onChange={(e) =>
                          handleInputChange('ref', e.target.value)
                        }
                        className='w-full p-2 border rounded-lg'
                      />
                    </td>

                    {/* Add Row Button */}
                    {/* <td className="p-3">
                      <button
                        disabled={entries.companyId}
                        onClick={!entries.companyId && addRow}
                        className="px-3 py-1 bg-green-600 text-white rounded-lg hover:bg-green-700"
                      >
                        +
                      </button>
                    </td> */}
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Total Amount Display */}
            {/* <div className="flex justify-end mt-4">
              <h3 className="text-lg font-semibold">
                Total: {totalAmount.toFixed(2)}
              </h3>
            </div> */}

            {/* Entries Table */}
            {/* {entries && (
              <div className="overflow-x-auto">
                <h3 className="text-lg font-semibold mb-2">Entries</h3>
                <table className="min-w-full bg-white dark:bg-transparent border rounded-lg">
                  <thead>
                    <tr className="bg-gray-100 dark:bg-transparent">
                      <th className="p-3 text-sm font-semibold border-r text-center">
                        Journal No
                      </th>
                      <th className="p-3 text-sm font-semibold border-r text-center">
                        Journal Date
                      </th>
                      <th className="p-3 text-sm font-semibold border-r text-center">
                        Company
                      </th>
                      <th className="p-3 text-sm font-semibold border-r text-center">
                        Debit Head
                      </th>
                      <th className="p-3 text-sm font-semibold border-r text-center">
                        Debit Sub-Group
                      </th>
                      <th className="p-3 text-sm font-semibold border-r text-center">
                        Credit Head
                      </th>
                      <th className="p-3 text-sm font-semibold border-r text-center">
                        Credit Sub-Group
                      </th>
                      <th className="p-3 text-sm font-semibold border-r text-center">
                        Amount
                      </th>
                      <th className="p-3 text-sm font-semibold border-r text-center">
                        TrxId
                      </th>
                      <th className="p-3 text-sm font-semibold border-r text-center">
                        Cheque No
                      </th>
                      <th className="p-3 text-sm font-semibold border-r text-center">
                        Cheque Date
                      </th>
                      <th className="p-3 text-sm font-semibold border-r text-center">
                        Ref
                      </th>
                      <th className="p-3 text-sm font-semibold text-center">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b">
                      <td className="p-3">{entries.voucherNo}</td>
                      <td className="p-3">{entries.voucherDate}</td>
                      <td className="p-3">
                        {
                          companyOptions.find(
                            (company) => company?.value === entries?.companyId
                          )?.label
                        }
                      </td>
                      <td className="p-3">{entries.debitHeadName}</td>
                      <td className="p-3">{entries.debitSubGroupName}</td>
                      <td className="p-3">{entries.creditHeadName}</td>
                      <td className="p-3">{entries.creditSubGroupName}</td>
                      <td className="p-3">{entries.credit}</td>
                      <td className="p-3">{entries.trxId}</td>
                      <td className="p-3">{entries.checkNo}</td>
                      <td className="p-3">{entries.checkDate}</td>
                      <td className="p-3">{entries.ref}</td>
                      <td className="p-3">
                        <button
                          onClick={() => removeRow(entries.id)}
                          className="px-3 py-1 bg-red-600 text-white rounded-lg hover:bg-red-700"
                        >
                          x
                        </button>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )} */}
            <div className='flex justify-end mt-3'>
              <button
                onClick={handleUpdateJournal}
                className='px-6 py-1.5 bg-green-600 text-white rounded-lg hover:bg-green-700'
              >
                Update Journal
              </button>
            </div>
          </div>
        </Card>
      </div>
    </>
  );
};

export default JournalEntryUpdate;
