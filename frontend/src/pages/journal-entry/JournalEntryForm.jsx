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
import { Link, useNavigate } from 'react-router-dom';
import Button from '@/components/ui/Button';
import Select from 'react-select';

const JournalEntryForm = () => {
  // State for journal entries and form input
  const [entries, setEntries] = useState([]);
  // const [voucherNo, setVoucher] = useState('');
  const navigate = useNavigate();

  const [inputData, setInputData] = useState({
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

  console.log('input data', inputData);
  console.log('entries data', entries);

  const [totalAmount, setTotalAmount] = useState(0);
  const [companyOptions, setCompanyOptions] = useState([]);
  const [subGroups, setSubGroups] = useState([]);
  const [ledgers, setLedgers] = useState([]);
  const [debitLedgersOptions, setDebitLedgersOptions] = useState([]);
  const [creditLedgersOptions, setCreditLedgersOptions] = useState([]);

  console.log('subgroups', subGroups);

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

  useEffect(() => {
    if (inputData.debitHeadId) {
      const filtered = ledgers.filter(
        (ledger) => ledger.accountSubGroup.id == inputData.debitHeadId
      );
      setDebitLedgersOptions(filtered);
    }
  }, [inputData.debitHeadId]);

  useEffect(() => {
    if (inputData.creditHeadId) {
      const filtered = ledgers.filter(
        (ledger) => ledger.accountSubGroup.id == inputData.creditHeadId
      );
      if (inputData.debitHeadId == inputData.creditHeadId) {
        console.log('hola', filtered);

        const filteredMore = filtered.filter(
          (item) => item.id != inputData.debitSubGroupId
        );
        setCreditLedgersOptions(filteredMore);
      } else {
        setCreditLedgersOptions(filtered);
      }
    }
  }, [inputData.creditHeadId]);

  // console.log("subGroups", subGroups);

  // Function to handle input changes in the form
  const handleInputChange = (field, value) => {
    setInputData({ ...inputData, [field]: value });
  };

  // Function to add a new row to the entries list
  const addRow = () => {
  // 1. Check only required fields
  const requiredFields = [
    'voucherNo', 'voucherDate', 'companyId', 'debitHeadId', 
    'debitSubGroupId', 'creditHeadId', 'creditSubGroupId', 'debit'
  ];

 const isInvalid = requiredFields.some(field => {
  const value = inputData[field];

  return (
    value === null ||
    value === undefined ||
    value === '' ||
    (typeof value === 'number' && isNaN(value))
  );
});

  // 2. Correctly find names (Ensure IDs are compared correctly)
  const debitSubGroupName = subGroups.find(g => g.id === inputData.debitHeadId)?.name || '';
  const debitHeadName = ledgers.find(l => l.id === inputData.debitSubGroupId)?.name || '';
  
  const creditSubGroupName = subGroups.find(g => g.id === inputData.creditHeadId)?.name || '';
  const creditHeadName = ledgers.find(l => l.id === inputData.creditSubGroupId)?.name || '';

  const newEntry = {
    ...inputData,
    id: Date.now(),
    debitHeadName,
    debitSubGroupName,
    creditHeadName,
    creditSubGroupName,
  };

  setEntries([...entries, newEntry]);

  // 3. Sequential State Updates
  // Instead of two setInputData calls, do it in one to avoid race conditions
  const nextVou = calculateUpdatedVouNo(inputData.voucherNo);
  
  setInputData({
    voucherNo: nextVou,
    voucherDate: inputData.voucherDate, // Keep the date for convenience
    companyId: inputData.companyId,     // Keep the company for convenience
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
};

  // Function to remove a row
  const removeRow = (id) => {
    setEntries(entries.filter((entry) => entry.id !== id));
  };

  useEffect(() => {
    const fetchCompany = async () => {
      const comData = await new CompanyService().getSelector();
      const coms = comData?.map((com) => ({
        label: com?.nameEn,
        value: com?.id,
      }));
      setCompanyOptions(coms);
    };
    fetchCompany();
  }, []);

  // Calculate the total amount whenever entries change
  useEffect(() => {
    const total = entries.reduce((sum, entry) => {
      const amount = parseFloat(entry.amount) || 0;
      return sum + amount;
    }, 0);
    setTotalAmount(total);
  }, [entries]);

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
  useEffect(() => {
    // Fetch the next JEI ID when the component loads
    const fetchNextVouNo = async () => {
      try {
        const nextVouNo =
          await new JournalEntryService().autoGenerateJournalVouNo();
        if (nextVouNo) {
          setInputData({
            ...inputData,
            voucherNo: nextVouNo,
          });
          // setVoucher(nextVouNo);
        }
      } catch (error) {
        console.error('Error fetching next JEI ID:', error);
      }
    };

    fetchNextVouNo();
  }, []);
  //

  //post journal here
  const handleCreateJournal = async () => {
    const createData = await new JournalEntryService().create({
      entries: entries,
    });
    setEntries([]); //reset entries
    navigate('/j-entries');
  };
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
        <Card title={'Create Journal'}>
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
                    className='w-full p-2 border rounded-lg bg-transparent'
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
            <div className='overflow-x-auto overflow-y-hidden mt-6'>
              <table className='min-w-full bg-transparent  border rounded-lg'>
                <thead>
                  <tr className='bg-transparent'>
                    <th
                      colSpan={2}
                      className='px-1 py-2 text-sm font-semibold border-r text-center'
                    >
                      Debit
                    </th>
                    <th className='px-1 py-2 text-sm font-semibold border-r text-center w-24'>
                      Amount
                    </th>
                    <th
                      colSpan={2}
                      className='px-1 py-2 text-sm font-semibold border-r text-center'
                    >
                      Credit
                    </th>
                    <th
                      colSpan={2}
                      className='px-1 py-2 text-sm font-semibold border-r text-center'
                    >
                      Cheque Details
                    </th>
                    <th className='px-1 py-2 text-sm font-semibold border-r text-center w-20'>
                      Ref
                    </th>
                    <th className='px-1 py-2 text-sm font-semibold text-center'>
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {/* Input Row */}
                  <tr className='border-b min-w-full overflow-y-hidden'>
                    {/* Debit Sub-Group */}
                    <td className='px-1'>
                      <Select
                        options={subGroups.map((subgroup) => ({
                          value: subgroup.id,
                          label: subgroup.name,
                        }))}
                        value={
                          inputData.debitHeadId
                            ? {
                                value: inputData.debitHeadId,
                                label:
                                  subGroups.find(
                                    (s) => s.id === inputData.debitHeadId
                                  )?.name || 'Select Subgroup',
                              }
                            : null
                        }
                        onChange={(selectedOption) =>
                          handleInputChange(
                            'debitHeadId',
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
                    <td className='pr-1 border-r'>
                      <Select
                        options={debitLedgersOptions.map((ledger) => ({
                          value: ledger.id,
                          label: ledger.name,
                        }))}
                        value={
                          inputData.debitSubGroupId
                            ? {
                                value: inputData.debitSubGroupId,
                                label:
                                  debitLedgersOptions.find(
                                    (l) => l.id === inputData.debitSubGroupId
                                  )?.name || 'Select Ledger',
                              }
                            : null
                        }
                        onChange={(selectedOption) =>
                          handleInputChange(
                            'debitSubGroupId',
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
                    <td className='p-1 border-r'>
                      <input
                        type='number'
                        placeholder='amount'
                        value={inputData.credit}
                        onChange={(e) =>
                          handleAmountChange(Number(e.target.value))
                        }
                        className='w-24 p-2 border rounded-lg bg-transparent'
                      />
                    </td>

                    {/* Credit Sub-Group */}
                    <td className='p-1'>
                      <Select
                        options={subGroups.map((subgroup) => ({
                          value: subgroup.id,
                          label: subgroup.name,
                        }))}
                        value={
                          inputData.creditHeadId
                            ? {
                                value: inputData.creditHeadId,
                                label:
                                  subGroups.find(
                                    (s) => s.id === inputData.creditHeadId
                                  )?.name || 'Select Subgroup',
                              }
                            : null
                        }
                        onChange={(selectedOption) =>
                          handleInputChange(
                            'creditHeadId',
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
                    <td className='p-1 border-r'>
                      <Select
                        options={creditLedgersOptions.map((ledger) => ({
                          value: ledger.id,
                          label: ledger.name,
                        }))}
                        value={
                          inputData.creditSubGroupId
                            ? {
                                value: inputData.creditSubGroupId,
                                label:
                                  creditLedgersOptions.find(
                                    (l) => l.id === inputData.creditSubGroupId
                                  )?.name || 'Select Ledger',
                              }
                            : null
                        }
                        onChange={(selectedOption) =>
                          handleInputChange(
                            'creditSubGroupId',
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
                    <td className='p-1 w-36 flex translate-y-1'>
                      <input
                        type='text'
                        placeholder='txnId'
                        value={inputData.trxId}
                        onChange={(e) =>
                          handleInputChange('trxId', e.target.value)
                        }
                        className='p-2 border rounded-lg bg-transparent w-full'
                      />
                      <input
                        type='text'
                        placeholder='Cheque No'
                        value={inputData.checkNo}
                        onChange={(e) =>
                          handleInputChange('checkNo', e.target.value)
                        }
                        className=' p-2 border rounded-lg bg-transparent w-full'
                      />
                    </td>
                    <td className='p-1 border-r'>
                      <input
                        type='date'
                        value={inputData.checkDate}
                        onChange={(e) =>
                          handleInputChange('checkDate', e.target.value)
                        }
                        className='w-full p-2 border rounded-lg bg-transparent'
                      />
                    </td>

                    {/* Reference */}
                    <td className='p-1 border-r'>
                      <input
                        type='text'
                        placeholder='Ref'
                        value={inputData.ref}
                        onChange={(e) =>
                          handleInputChange('ref', e.target.value)
                        }
                        className='w-12 p-2 border rounded-lg bg-transparent'
                      />
                    </td>

                    {/* Add Row Button */}
                    <td className='p-3'>
                      <button
                        onClick={addRow}
                        className='px-3 py-1 bg-green-600 text-white rounded-lg hover:bg-green-700'
                      >
                        +
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Total Amount Display */}
            <div className='flex justify-end mt-4'>
              <h3 className='text-lg font-semibold'>
                Total: {totalAmount.toFixed(2)}
              </h3>
            </div>

            {/* Entries Table */}
            {entries.length > 0 && (
              <div className='overflow-x-auto'>
                <h3 className='text-lg font-semibold mb-2'>Entries</h3>
                <table className='min-w-full bg-white dark:bg-transparent border rounded-lg'>
                  <thead>
                    <tr className='bg-gray-100 dark:bg-transparent'>
                      <th className='p-3 text-sm font-semibold border-r text-center'>
                        Journal No
                      </th>
                      <th className='p-3 text-sm font-semibold border-r text-center'>
                        Journal Date
                      </th>
                      <th className='p-3 text-sm font-semibold border-r text-center'>
                        Company
                      </th>
                      <th className='p-3 text-sm font-semibold border-r text-center'>
                        Debit Head
                      </th>
                      <th className='p-3 text-sm font-semibold border-r text-center'>
                        Debit Sub-Group
                      </th>
                      {/* <th className="p-3 text-sm font-semibold border-r text-center">
                    Debit
                  </th> */}
                      <th className='p-3 text-sm font-semibold border-r text-center'>
                        Credit Head
                      </th>
                      <th className='p-3 text-sm font-semibold border-r text-center'>
                        Credit Sub-Group
                      </th>
                      <th className='p-3 text-sm font-semibold border-r text-center'>
                        Amount
                      </th>
                      <th className='p-3 text-sm font-semibold border-r text-center'>
                        TrxId
                      </th>
                      <th className='p-3 text-sm font-semibold border-r text-center'>
                        Cheque No
                      </th>
                      <th className='p-3 text-sm font-semibold border-r text-center'>
                        Cheque Date
                      </th>
                      <th className='p-3 text-sm font-semibold border-r text-center'>
                        Ref
                      </th>
                      <th className='p-3 text-sm font-semibold text-center'>
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {entries.map((entry) => (
                      <tr key={entry.id} className='border-b text-sm'>
                        <td className='p-3'>{entry.voucherNo}</td>
                        <td className='p-3'>{entry.voucherDate}</td>
                        <td className='p-3'>
                          {
                            companyOptions.find(
                              (company) => company.value === entry.companyId
                            ).label
                          }
                        </td>
                        <td className='p-3'>{entry.debitHeadName}</td>
                        <td className='p-3'>{entry.debitSubGroupName}</td>
                        {/* <td className="p-3">{entry.debit}</td> */}
                        <td className='p-3'>{entry.creditHeadName}</td>
                        <td className='p-3'>{entry.creditSubGroupName}</td>
                        <td className='p-3'>{entry.credit}</td>
                        <td className='p-3'>{entry.trxId}</td>
                        <td className='p-3'>{entry.checkNo}</td>
                        <td className='p-3'>{entry.checkDate}</td>
                        <td className='p-3'>{entry.ref}</td>
                        <td className='p-3'>
                          <button
                            onClick={() => removeRow(entry.id)}
                            className='px-3 py-1 bg-red-600 text-white rounded-lg hover:bg-red-700'
                          >
                            x
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {entries.length > 0 && (
              <div className='flex justify-end mt-3'>
                <button
                  onClick={handleCreateJournal}
                  className='px-6 py-1.5 bg-green-600 text-white rounded-lg hover:bg-green-700'
                >
                  Create Journal
                </button>
              </div>
            )}
          </div>
        </Card>
      </div>
    </>
  );
};

export default JournalEntryForm;

// import React, { useState, useEffect } from "react";
// import Card from "@/components/ui/Card";
// import Textinput from "@/components/ui/Textinput";
// import Textarea from "@/components/ui/Textarea";
// // Redux
// import { handleSidebarCollapsed } from "@/store/layout";
// import { useDispatch } from "react-redux";
// import CompanyService from "@/services/CompanyService";
// import JournalEntryService from "@/services/JournalEntryService";
// import { toast } from "react-toastify";
// import AccountSubGroupService from "@/services/AccountSubGroupService";
// import AccountLedgerNameService from "@/services/AccountLedgerNameService";
// import { Link, useNavigate } from "react-router-dom";
// import Button from "@/components/ui/Button";

// const JournalEntryForm = () => {
//   // State for journal entries and form input
//   const [entries, setEntries] = useState([]);
//   const [inputData, setInputData] = useState({
//     voucherNo: "",
//     voucherDate: "",
//     companyId: "",
//     note: "",
//     debitSubGroupId: "",
//     debitHeadId: "",
//     debit: "",
//     creditSubGroupId: "",
//     creditHeadId: "",
//     credit: "",
//     checkNo: "",
//     checkDate: "",
//     trxId: "",
//     ref: "",
//   });

//   const [totalAmount, setTotalAmount] = useState(0);
//   const [companyOptions, setCompanyOptions] = useState([]);
//   const [subGroups, setSubGroups] = useState([]);
//   const [ledgers, setLedgers] = useState([]);
//   const [debitLedgersOptions, setDebitLedgersOptions] = useState([]);
//   const [creditLedgersOptions, setCreditLedgersOptions] = useState([]);
//   const [debitSearchTerm, setDebitSearchTerm] = useState("");
//   const [creditSearchTerm, setCreditSearchTerm] = useState("");

//   useEffect(() => {
//     const fetchSubgroups = async () => {
//       const data = await new AccountSubGroupService().getAll();
//       setSubGroups(data);
//     };

//     const fetchLedgers = async () => {
//       const data = await new AccountLedgerNameService().getAll();
//       setLedgers(data);
//     };

//     fetchSubgroups();
//     fetchLedgers();
//   }, []);

//   useEffect(() => {
//     if (inputData.debitHeadId) {
//       const filtered = ledgers.filter(
//         (ledger) => ledger.accountSubGroup.id == inputData.debitHeadId
//       );
//       setDebitLedgersOptions(filtered);
//     }
//   }, [inputData.debitHeadId]);

//   useEffect(() => {
//     if (inputData.creditHeadId) {
//       const filtered = ledgers.filter(
//         (ledger) => ledger.accountSubGroup.id == inputData.creditHeadId
//       );
//       if (inputData.debitHeadId == inputData.creditHeadId) {
//         const filteredMore = filtered.filter(
//           (item) => item.id != inputData.debitSubGroupId
//         );
//         setCreditLedgersOptions(filteredMore);
//       } else {
//         setCreditLedgersOptions(filtered);
//       }
//     }
//   }, [inputData.creditHeadId]);

//   const handleInputChange = (field, value) => {
//     setInputData({ ...inputData, [field]: value });
//   };

//   const addRow = () => {
//     if (
//       !inputData.credit ||
//       !inputData.debit ||
//       !inputData.companyId ||
//       !inputData.voucherNo ||
//       !inputData.voucherDate ||
//       !inputData.creditHeadId ||
//       !inputData.creditSubGroupId ||
//       !inputData.debitHeadId ||
//       !inputData.debitSubGroupId
//     ) {
//       toast.error("Please fill up form value.");
//       return;
//     }

//     const debitSubGroupName =
//       subGroups.find((group) => group.id === inputData.debitHeadId)?.name || "";
//     const debitHeadName =
//       ledgers.find((ledger) => ledger.id === inputData.debitSubGroupId)?.name ||
//       "";
//     const creditSubGroupName =
//       subGroups.find((group) => group.id === inputData.creditHeadId)?.name ||
//       "";
//     const creditHeadName =
//       ledgers.find((ledger) => ledger.id === inputData.creditSubGroupId)
//         ?.name || "";

//     setEntries([
//       ...entries,
//       {
//         ...inputData,
//         id: Date.now(),
//         creditSubGroupId: inputData.creditHeadId,
//         creditHeadId: inputData.creditSubGroupId,
//         debitSubGroupId: inputData.debitHeadId,
//         debitHeadId: inputData.debitSubGroupId,
//         debitHeadName,
//         debitSubGroupName,
//         creditHeadName,
//         creditSubGroupName,
//       },
//     ]);

//     function calculateUpdatedVouNo(voucherNo) {
//       const prefix = voucherNo.match(/[^\d]+/)[0];
//       const numberPart = parseInt(voucherNo.match(/\d+$/)[0], 10);
//       const updatedNumber = numberPart + 1;
//       return prefix + updatedNumber;
//     }

//     setInputData({
//       ...inputData,
//       voucherNo: calculateUpdatedVouNo(inputData.voucherNo),
//       voucherDate: "",
//       companyId: "",
//       note: "",
//       debitSubGroupId: "",
//       debitHeadId: "",
//       debit: "",
//       creditSubGroupId: "",
//       creditHeadId: "",
//       credit: "",
//       checkNo: "",
//       checkDate: "",
//       trxId: "",
//       ref: "",
//     });
//   };

//   const removeRow = (id) => {
//     setEntries(entries.filter((entry) => entry.id !== id));
//   };

//   useEffect(() => {
//     const fetchCompany = async () => {
//       const comData = await new CompanyService().getSelector();
//       const coms = comData?.map((com) => ({
//         label: com?.nameEn,
//         value: com?.id,
//       }));
//       setCompanyOptions(coms);
//     };
//     fetchCompany();
//   }, []);

//   useEffect(() => {
//     const total = entries.reduce((sum, entry) => {
//       const amount = parseFloat(entry.amount) || 0;
//       return sum + amount;
//     }, 0);
//     setTotalAmount(total);
//   }, [entries]);

//   const [isDarkMode, setIsDarkMode] = useState(false);
//   const dispatch = useDispatch();

//   useEffect(() => {
//     dispatch(handleSidebarCollapsed(true));
//     setIsDarkMode(
//       window.matchMedia &&
//         window.matchMedia("(prefers-color-scheme: dark)").matches
//     );
//     return () => {
//       dispatch(handleSidebarCollapsed(false));
//     };
//   }, []);

//   const handleAmountChange = (amount) => {
//     setInputData({
//       ...inputData,
//       credit: amount,
//       debit: amount,
//     });
//   };

//   useEffect(() => {
//     const fetchNextVouNo = async () => {
//       try {
//         const nextVouNo =
//           await new JournalEntryService().autoGenerateJournalVouNo();
//         if (nextVouNo) {
//           setInputData({
//             ...inputData,
//             voucherNo: nextVouNo,
//           });
//         }
//       } catch (error) {
//         console.error("Error fetching next JEI ID:", error);
//       }
//     };

//     fetchNextVouNo();
//   }, []);

//   const handleCreateJournal = async () => {
//     const createData = await new JournalEntryService().create({
//       entries: entries,
//     });
//     setEntries([]);
//   };

//   const filteredDebitSubGroups = subGroups.filter((subgroup) =>
//     subgroup.name.toLowerCase().includes(debitSearchTerm.toLowerCase())
//   );

//   const filteredCreditSubGroups = subGroups.filter((subgroup) =>
//     subgroup.name.toLowerCase().includes(creditSearchTerm.toLowerCase())
//   );

//   return (
//     <>
//       <div className="flex justify-end my-2 gap-4">
//         <Link to="/j-entries">
//           <Button
//             text="Back"
//             icon="heroicons:arrow-left"
//             className="btn-sm bg-primary-500"
//           />
//         </Link>
//       </div>
//       <div>
//         <Card title={"Create Journal"}>
//           <div>
//             <div className="w-full flex gap-6">
//               <div className="flex-1">
//                 <div className="">
//                   <label className="form-label mb-0">Journal No</label>
//                   <input
//                     type="text"
//                     value={inputData.voucherNo}
//                     disabled={true}
//                     placeholder="Voucher No"
//                     className="w-36 p-2 text-white bg-gray-800 border border-gray-300 rounded-md disabled:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-50"
//                   />
//                 </div>
//                 <Textinput
//                   label="Date"
//                   type="date"
//                   value={inputData.voucherDate}
//                   onChange={(e) =>
//                     handleInputChange("voucherDate", e.target.value)
//                   }
//                 />
//               </div>
//               <div className="flex-1">
//                 <div className="mb-1">
//                   <p className="text-sm mb-2 font-medium">Company</p>
//                   <select
//                     value={inputData.companyId}
//                     onChange={(e) =>
//                       handleInputChange("companyId", parseInt(e.target.value))
//                     }
//                     className="w-full p-2 border rounded-lg bg-transparent"
//                   >
//                     <option value="" disabled>
//                       Select company
//                     </option>
//                     {companyOptions.map((company) => (
//                       <option key={company.value} value={company.value}>
//                         {company.label}
//                       </option>
//                     ))}
//                   </select>
//                 </div>
//                 <Textarea
//                   label="Note"
//                   value={inputData.note}
//                   onChange={(e) => handleInputChange("note", e.target.value)}
//                 />
//               </div>
//             </div>

//             {/* Table Section */}
//             <div className="overflow-x-auto overflow-y-hidden mt-6">
//               <table className="min-w-full bg-transparent  border rounded-lg">
//                 <thead>
//                   <tr className="bg-transparent">
//                     <th
//                       colSpan={2}
//                       className="px-1 py-2 text-sm font-semibold border-r text-center"
//                     >
//                       Debit
//                     </th>
//                     <th className="px-1 py-2 text-sm font-semibold border-r text-center w-24">
//                       Amount
//                     </th>
//                     <th
//                       colSpan={2}
//                       className="px-1 py-2 text-sm font-semibold border-r text-center"
//                     >
//                       Credit
//                     </th>
//                     <th
//                       colSpan={2}
//                       className="px-1 py-2 text-sm font-semibold border-r text-center"
//                     >
//                       Cheque Details
//                     </th>
//                     <th className="px-1 py-2 text-sm font-semibold border-r text-center w-20">
//                       Ref
//                     </th>
//                     <th className="px-1 py-2 text-sm font-semibold text-center">
//                       Action
//                     </th>
//                   </tr>
//                 </thead>
//                 <tbody>
//                   {/* Input Row */}
//                   <tr className="border-b min-w-full overflow-y-hidden">
//                     {/* Debit Sub-Group */}
//                     <td className="px-1">
//                       <input
//                         type="text"
//                         placeholder="Search Debit Subgroup"
//                         value={debitSearchTerm}
//                         onChange={(e) => setDebitSearchTerm(e.target.value)}
//                         className="w-full p-2 border rounded-lg bg-transparent"
//                       />
//                       <select
//                         value={inputData.debitHeadId}
//                         onChange={(e) =>
//                           handleInputChange(
//                             "debitHeadId",
//                             parseInt(e.target.value)
//                           )
//                         }
//                         className="min-w-20 p-2 border rounded-lg bg-transparent"
//                       >
//                         <option
//                           className="bg-white dark:bg-black-500"
//                           value=""
//                           disabled
//                         >
//                           Select Subgroup
//                         </option>
//                         {filteredDebitSubGroups.map((subgroup) => (
//                           <option
//                             value={subgroup.id}
//                             key={subgroup.id}
//                             className="bg-white dark:bg-black-500"
//                           >
//                             {subgroup.name}
//                           </option>
//                         ))}
//                       </select>
//                     </td>

//                     {/* Debit Ledger */}
//                     <td className="pr-1 border-r">
//                       <select
//                         disabled={!inputData.debitHeadId}
//                         value={inputData.debitSubGroupId || ""}
//                         onChange={(e) => {
//                           handleInputChange(
//                             "debitSubGroupId",
//                             parseInt(e.target.value)
//                           );
//                         }}
//                         className="min-w-20 p-2 border rounded-lg bg-transparent"
//                       >
//                         <option
//                           className="bg-white dark:bg-black-500"
//                           value=""
//                           disabled
//                         >
//                           Select Ledger
//                         </option>
//                         {debitLedgersOptions.map((ledger) => (
//                           <option
//                             className="bg-white dark:bg-black-500"
//                             value={ledger.id}
//                             key={ledger.id}
//                           >
//                             {ledger.name}
//                           </option>
//                         ))}
//                       </select>
//                     </td>

//                     {/* Amount */}
//                     <td className="p-1 border-r">
//                       <input
//                         type="number"
//                         placeholder="amount"
//                         value={inputData.credit}
//                         onChange={(e) =>
//                           handleAmountChange(Number(e.target.value))
//                         }
//                         className="w-24 p-2 border rounded-lg bg-transparent"
//                       />
//                     </td>

//                     {/* Credit Ledger */}
//                     <td className="p-1">
//                       <input
//                         type="text"
//                         placeholder="Search Credit Subgroup"
//                         value={creditSearchTerm}
//                         onChange={(e) => setCreditSearchTerm(e.target.value)}
//                         className="w-full p-2 border rounded-lg bg-transparent"
//                       />
//                       <select
//                         value={inputData.creditHeadId}
//                         onChange={(e) =>
//                           handleInputChange(
//                             "creditHeadId",
//                             parseInt(e.target.value)
//                           )
//                         }
//                         className="min-w-20 p-2 border rounded-lg bg-transparent"
//                       >
//                         <option
//                           className="bg-white dark:bg-black-500"
//                           value=""
//                           disabled
//                         >
//                           Select subgroup
//                         </option>
//                         {filteredCreditSubGroups.map((subgroup) => (
//                           <option
//                             className="bg-white dark:bg-black-500"
//                             value={subgroup.id}
//                             key={subgroup.id}
//                           >
//                             {subgroup.name}
//                           </option>
//                         ))}
//                       </select>
//                     </td>

//                     {/* Credit Sub-Group */}
//                     <td className="p-1 border-r">
//                       <select
//                         value={inputData.creditSubGroupId}
//                         disabled={!inputData.creditHeadId}
//                         onChange={(e) =>
//                           handleInputChange(
//                             "creditSubGroupId",
//                             parseInt(e.target.value)
//                           )
//                         }
//                         className="min-w-20 p-2 border rounded-lg bg-transparent"
//                       >
//                         <option className="bg-white dark:bg-black-500" value="">
//                           Select ledgers
//                         </option>
//                         {creditLedgersOptions.map((ledger) => (
//                           <option
//                             className="bg-white dark:bg-black-500"
//                             value={ledger.id}
//                             key={ledger.id}
//                           >
//                             {ledger.name}
//                           </option>
//                         ))}
//                       </select>
//                     </td>

//                     {/* Cheque No and Date */}
//                     <td className="p-1 w-36 flex translate-y-1">
//                       <input
//                         type="text"
//                         placeholder="txnId"
//                         value={inputData.trxId}
//                         onChange={(e) =>
//                           handleInputChange("trxId", e.target.value)
//                         }
//                         className="p-2 border rounded-lg bg-transparent w-full"
//                       />
//                       <input
//                         type="text"
//                         placeholder="Cheque No"
//                         value={inputData.checkNo}
//                         onChange={(e) =>
//                           handleInputChange("checkNo", e.target.value)
//                         }
//                         className=" p-2 border rounded-lg bg-transparent w-full"
//                       />
//                     </td>
//                     <td className="p-1 border-r">
//                       <input
//                         type="date"
//                         value={inputData.checkDate}
//                         onChange={(e) =>
//                           handleInputChange("checkDate", e.target.value)
//                         }
//                         className="w-full p-2 border rounded-lg bg-transparent"
//                       />
//                     </td>

//                     {/* Reference */}
//                     <td className="p-1 border-r">
//                       <input
//                         type="text"
//                         placeholder="Ref"
//                         value={inputData.ref}
//                         onChange={(e) =>
//                           handleInputChange("ref", e.target.value)
//                         }
//                         className="w-12 p-2 border rounded-lg bg-transparent"
//                       />
//                     </td>

//                     {/* Add Row Button */}
//                     <td className="p-3">
//                       <button
//                         onClick={addRow}
//                         className="px-3 py-1 bg-green-600 text-white rounded-lg hover:bg-green-700"
//                       >
//                         +
//                       </button>
//                     </td>
//                   </tr>
//                 </tbody>
//               </table>
//             </div>

//             {/* Total Amount Display */}
//             <div className="flex justify-end mt-4">
//               <h3 className="text-lg font-semibold">
//                 Total: {totalAmount.toFixed(2)}
//               </h3>
//             </div>

//             {/* Entries Table */}
//             {entries.length > 0 && (
//               <div className="overflow-x-auto">
//                 <h3 className="text-lg font-semibold mb-2">Entries</h3>
//                 <table className="min-w-full bg-white dark:bg-transparent border rounded-lg">
//                   <thead>
//                     <tr className="bg-gray-100 dark:bg-transparent">
//                       <th className="p-3 text-sm font-semibold border-r text-center">
//                         Journal No
//                       </th>
//                       <th className="p-3 text-sm font-semibold border-r text-center">
//                         Journal Date
//                       </th>
//                       <th className="p-3 text-sm font-semibold border-r text-center">
//                         Company
//                       </th>
//                       <th className="p-3 text-sm font-semibold border-r text-center">
//                         Debit Head
//                       </th>
//                       <th className="p-3 text-sm font-semibold border-r text-center">
//                         Debit Sub-Group
//                       </th>
//                       <th className="p-3 text-sm font-semibold border-r text-center">
//                         Credit Head
//                       </th>
//                       <th className="p-3 text-sm font-semibold border-r text-center">
//                         Credit Sub-Group
//                       </th>
//                       <th className="p-3 text-sm font-semibold border-r text-center">
//                         Amount
//                       </th>
//                       <th className="p-3 text-sm font-semibold border-r text-center">
//                         TrxId
//                       </th>
//                       <th className="p-3 text-sm font-semibold border-r text-center">
//                         Cheque No
//                       </th>
//                       <th className="p-3 text-sm font-semibold border-r text-center">
//                         Cheque Date
//                       </th>
//                       <th className="p-3 text-sm font-semibold border-r text-center">
//                         Ref
//                       </th>
//                       <th className="p-3 text-sm font-semibold text-center">
//                         Action
//                       </th>
//                     </tr>
//                   </thead>
//                   <tbody>
//                     {entries.map((entry) => (
//                       <tr key={entry.id} className="border-b text-sm">
//                         <td className="p-3">{entry.voucherNo}</td>
//                         <td className="p-3">{entry.voucherDate}</td>
//                         <td className="p-3">
//                           {
//                             companyOptions.find(
//                               (company) => company.value === entry.companyId
//                             ).label
//                           }
//                         </td>
//                         <td className="p-3">{entry.debitHeadName}</td>
//                         <td className="p-3">{entry.debitSubGroupName}</td>
//                         <td className="p-3">{entry.creditHeadName}</td>
//                         <td className="p-3">{entry.creditSubGroupName}</td>
//                         <td className="p-3">{entry.credit}</td>
//                         <td className="p-3">{entry.trxId}</td>
//                         <td className="p-3">{entry.checkNo}</td>
//                         <td className="p-3">{entry.checkDate}</td>
//                         <td className="p-3">{entry.ref}</td>
//                         <td className="p-3">
//                           <button
//                             onClick={() => removeRow(entry.id)}
//                             className="px-3 py-1 bg-red-600 text-white rounded-lg hover:bg-red-700"
//                           >
//                             x
//                           </button>
//                         </td>
//                       </tr>
//                     ))}
//                   </tbody>
//                 </table>
//               </div>
//             )}
//             {entries.length > 0 && (
//               <div className="flex justify-end mt-3">
//                 <button
//                   onClick={handleCreateJournal}
//                   className="px-6 py-1.5 bg-green-600 text-white rounded-lg hover:bg-green-700"
//                 >
//                   Create Journal
//                 </button>
//               </div>
//             )}
//           </div>
//         </Card>
//       </div>
//     </>
//   );
// };
// export default JournalEntryForm;
