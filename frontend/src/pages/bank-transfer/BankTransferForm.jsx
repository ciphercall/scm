import React, { useEffect, useState } from "react";
import Select from "@/components/ui/Select";
import Textinput from "@/components/ui/Textinput";
import Fileinput from "@/components/ui/Fileinput";
import Textarea from "@/components/ui/Textarea";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Icon from "@/components/ui/Icon";
import { toast } from "react-toastify";
import { Link, useNavigate } from "react-router-dom";
import Alert from "@/components/ui/Alert";
import Checkbox from "@/components/ui/Checkbox";
import CompanyService from "@/services/CompanyService";
import SectorService from "@/services/SectorService";
import BankListService from "@/services/BankListService";
import Select2 from "react-select";
import { DataTable } from "primereact/datatable";
import { Column } from "primereact/column";
import { IoStopwatchOutline } from "react-icons/io5";
import { InputSwitch } from "primereact/inputswitch";
import BankTransferInfoService from "@/services/BankTransferInfoService";
import AccountLedgerNameService from "@/services/AccountLedgerNameService";

// Redux
import { handleSidebarCollapsed } from "@/store/layout";
import { useDispatch } from "react-redux";
import { getErrorMessage } from "@/lib/errorEnvelope";

const BankTransferForm = () => {
  const [payloadData, setPayloadData] = useState([]);
  // Supplementary form states
  const [companies, setCompanies] = useState([]);
  const [sectors, setSectors] = useState([]);
  const [banks, setBanks] = useState([]);
  const [banklists, setBankLists] = useState([]);
  const [heads, setHeads] = useState([]);

  // Form state
  const [btrId, setBtrId] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [sectorId, setSectorId] = useState("");
  const [headId, setHeadId] = useState("");
  const [transactionId, setTransactionId] = useState("");
  const [bankIdFrom, setBankIdFrom] = useState("");
  const [bankIdTo, setBankIdTo] = useState("");
  const [transactionDate, setTransactionDate] = useState("");
  const [transferType, setTransferType] = useState("");
  const [trPurpose, setTrPurpose] = useState("");
  const [modeOfTransfer, setModeOfTransfer] = useState("");
  const [amount, setAmount] = useState("");
  const [chequeNo, setChequeNo] = useState("");
  const [chequeDate, setChequeDate] = useState("");
  const [note, setNote] = useState("");
  const [entryBy, setEntryBy] = useState("");
  const [appBy, setAppBy] = useState("");
  const [status, setStatus] = useState("");
  const [toBankBalance, setToBankBalance] = useState(0);
  const [fromBankBalance, setFromBankBalance] = useState(0);
  const [bankToOptions, setBankToOptions] = useState("");
  const [transferId, setTransferId] = useState("");

  // UX
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [valMsgs, setValMsgs] = useState({});

  const [isDarkMode, setIsDarkMode] = useState(false);
  const dispatch = useDispatch();

  const navigate = useNavigate();

  useEffect(() => {}, []);

  const handlePrev = () => {
    setStepNumber(stepNumber - 1);
  };

  console.log("from Bank ID:", bankIdFrom);

  // Helper data
  async function getSupplements() {
    const results = await Promise.allSettled([
      new CompanyService().getSelector(),
      new SectorService().getSecList(),
      new BankListService().getBankList(),
      new AccountLedgerNameService().getSelector(),
    ]);

    const [comRes, secRes, bankRes, headRes] = results;

    if (comRes.status === "fulfilled") {
      setCompanies(comRes.value?.map((com) => ({
        label: com?.nameEn,
        value: com?.id,
      })) || []);
    }

    if (secRes.status === "fulfilled") {
      setSectors(secRes.value?.map((sec) => ({
        label: `${sec?.name} (${
          !!Number(sec?.isSalesPoint) ? "SalesPoint" : "Not SalesPoint"
        })`,
        value: sec?.id,
      })) || []);
    }

    if (bankRes.status === "fulfilled") {
      const bankOptions = bankRes.value?.map((ban) => ({
        label: ban?.bankName,
        value: ban?.id,
      })) || [];
      setBanks(bankOptions);
      setBankLists(bankOptions);
    }

    if (headRes.status === "fulfilled") {
      setHeads(headRes.value?.map((ahd) => ({
        label: ahd?.name,
        value: ahd?.id,
      })) || []);
    }
  }

  useEffect(() => {
    getSupplements();
    dispatch(handleSidebarCollapsed(true));
    // Detect dark mode based on a CSS class or theme setting
    setIsDarkMode(
      window.matchMedia &&
        window.matchMedia("(prefers-color-scheme: dark)").matches,
    );
    return () => {
      dispatch(handleSidebarCollapsed(false));
    };
  }, []);

  console.log("bankss updateddd", banks);

  //
  useEffect(() => {
    // Fetch the next BTR ID when the component loads
    const fetchNextBtrId = async () => {
      try {
        const nextBtrId =
          await new BankTransferInfoService().autoGenerateNextBtrId();
        if (nextBtrId) {
          setBtrId(nextBtrId);
        }
      } catch (error) {
        console.error("Error fetching next BTR ID:", error);
      }
    };

    fetchNextBtrId();
  }, []); // Runs once on component mount

  //
  const handleCreate = async (e) => {
    e.preventDefault();

    setLoading(true);

    try {
      setSuccess("");
      setError("");
      setValMsgs({});

      const payload = payloadData.map((transfer) => ({
        bankTransferId: transfer.bankTransferId,
        company: transfer.company,
        sector: transfer.sector,
        head: transfer.head,
        transactionId: transfer.transactionId || null,
        fromBankId: transfer.fromBankId,
        toBankId: transfer.toBankId,
        transactionDate: transfer.transactionDate,
        transferType: transfer.transferType || null,
        transferPurpose: transfer.transferPurpose || null,
        transferMode: transfer.transferMode || null,
        amount: transfer.amount,
        chequeNo: transfer.chequeNo || null,
        chequeDate: transfer.chequeDate || null,
        note: transfer.note || null,
      }));

const response = await new BankTransferInfoService().create({
  transfers: payload,
  fromBankId: transfer.fromBankId ? Number(transfer.fromBankId) : null,
toBankId: transfer.toBankId ? Number(transfer.toBankId) : null,
});
      console.log("Data after create:", response);

      setSuccess("Bank Transfer added successfully!");
      toast.success("Bank Transfer added successfully!");
      navigate("/bt-infos");

      resetFormFields();
    } catch (err) {
      console.error(err);
      setError(getErrorMessage(err, "Could not save your changes. Check the highlighted fields and try again."));
      setValMsgs(err?.response?.data?.errors || {});
    }

    setLoading(false);
  };

  const resetFormFields = () => {
    setCompanyId("");
    setSectorId("");
    setHeadId("");
    setTransactionId("");
    setBankIdFrom("");
    setBankIdTo("");
    setTransactionDate("");
    setTransferType("");
    setTrPurpose("");
    setModeOfTransfer("");
    setAmount("");
    setChequeDate("");
    setChequeNo("");
    setNote("");
    setEntryBy("");
    setAppBy("");
    setToBankBalance("");
    setFromBankBalance("");
    setBankToOptions("");
    setTransferId("");
    setStatus("");
  };

  //latest
  // Initialize products state with the array provided
  const [products, setProducts] = useState([
    {
      sl: 1,
      fromBank: "",
      toBank: "",
      transferPurpose: "",
      transferMode: "",
      transferDate: "",
      chequeNo: "",
      chequeDate: "",
      transactionId: "",
      amount: "",
    },
  ]);

  const removeProduct = (productId) => {
    setPayloadData(payloadData.filter((product) => product.sl !== productId));
  };

  //without company validation
  useEffect(() => {
    const filtered = banklists?.filter(
      (c) => c?.value !== parseInt(bankIdFrom),
    );
    setBankToOptions(filtered);

    console.log("Filtered Banks:", filtered);
  }, [banklists, bankIdFrom]);

  function calculateUpdatedBtrId(btrId) {
    // Extract the prefix (non-numeric part)
    const prefix = btrId.match(/[^\d]+/)[0]; // Extract non-numeric part (e.g., "BTR")

    // Extract the numeric part and convert it to a number
    const numberPart = parseInt(btrId.match(/\d+$/)[0], 10);

    // Increment the numeric part by 1
    const updatedNumber = numberPart + 1;

    // Return the updated ID
    return prefix + updatedNumber;
  }

  function calculateMinusUpdatedBtrId(btrId) {
    // Extract the prefix (non-numeric part)
    const prefix = btrId.match(/[^\d]+/)[0]; // Extract non-numeric part (e.g., "BTR")

    // Extract the numeric part and convert it to a number
    const numberPart = parseInt(btrId.match(/\d+$/)[0], 10);

    // Increment the numeric part by 1
    const updatedNumber = numberPart - 1;

    // Return the updated ID
    return prefix + updatedNumber;
  }

  const handleAddTransferData = () => {
    const test = calculateUpdatedBtrId(btrId);
    setBtrId(test);
    const newTransfer = {
      sl: payloadData.length + 1,
      bankTransferId: calculateMinusUpdatedBtrId(test),
      company: companyId,
      sector: sectorId,
      head: headId,
      transferId,
      fromBank: banks.find((bank) => bank.value === parseInt(bankIdFrom))
        ?.label,
      fromBankId: bankIdFrom,
      toBank: banks.find((bank) => bank.value === parseInt(bankIdTo))?.label,
      toBankId: bankIdTo,
      fromBankBalance,
      toBankBalance,
      transferPurpose: trPurpose,
      transferMode: modeOfTransfer,
      transferType: transferType,
      note,
      transactionDate: transactionDate,
      chequeNo: chequeNo,
      chequeDate: chequeDate,
      transactionId: transactionId,
      amount: Number(amount),
    };

    console.log("neew data", newTransfer);

    setPayloadData([...payloadData, newTransfer]);

    // Append the newTransfer object to the existing payloadData array
    resetFormFields();
  };

  console.log("payload", payloadData);

  return (
    <>
      <div className="my-2 flex flex-col gap-3 sm:flex-row sm:justify-end">
        <Link to="/bt-infos">
          <Button
            text="Back"
            icon="heroicons:arrow-left"
            className="btn-sm bg-primary-500"
          />
        </Link>
      </div>
      <Card title="Create Bank Transfer" className="overflow-hidden" bodyClass="p-3 sm:p-6">
        <form onSubmit={handleCreate}>
          <div className="flex flex-col items-stretch gap-4 2xl:flex-row">
            <div className="flex min-w-0 w-full flex-col gap-1 2xl:w-[75%]">
              <div className="flex flex-col rounded-lg border border-gray-400 p-4 dark:border-blue-500 sm:p-5">
                <div className="grid w-full grid-cols-1 items-start gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <div className="w-full">
                    <label className="form-label mb-0">Bank Transfer ID</label>
                    <input
                      type="text"
                      value={btrId}
                      disabled={true}
                      placeholder="Bank Transfer ID"
                      className="w-full rounded-md border border-gray-300 bg-gray-800 p-2 text-white disabled:cursor-not-allowed disabled:bg-gray-700 disabled:opacity-50 sm:w-32"
                    />
                  </div>
                  <div className="w-full">
                    <label className="form-label mb-0">Transfer Date</label>
                    <Textinput
                      // label="Transfer Date"
                      placeholder="Transfer Date"
                      type="date"
                      value={transactionDate}
                      onChange={(e) => setTransactionDate(e.target.value)}
                    />
                  </div>
                  <div className="w-full">
                    <label className="form-label mb-0">From Bank</label>
                    <Select
                      placeholder="Select From Bank"
                      options={banklists}
                      // value={bankIdFrom || ""}
                     onChange={(option) => setBankIdFrom(option?.value)}
                      value={banklists.find(b => b.value === bankIdFrom)}
                    />
                  </div>

                  <div className="w-full sm:max-w-[10rem]">
                    <label className="form-label mb-0">Balance</label>
                    <Textinput
                      disabled={true}
                      placeholder="Bank Balance"
                      type="text"
                      value={fromBankBalance}
                      // onChange={(e) => setFromBankBalance(e.target.value)}
                    />
                  </div>
                  {/* <div className='flex-1'>
                    <label className='form-label mb-0'>Company</label>
                    <Select
                      className='whitespace-nowrap text-xs'
                      classNamePrefix='select'
                      placeholder='Company'
                      options={companies}
                      value={companyId}
                      onChange={(e) => setCompanyId(e.target.value)}
                      // required
                    />
                  </div> */}

                  {/* <div className='flex-1'>
                    <label className='form-label mb-0'>Sector</label>

                    <Select
                      placeholder='Select Sector'
                      options={sectors}
                      value={sectorId || ''} // Default to placeholder if no value
                      onChange={(e) => {
                        console.log('Selected Sector:', e.target.value);
                        setSectorId(e.target.value); // Update the sectorId state
                      }}
                    />
                  </div> */}
                </div>
                <div className="mt-4 grid grid-cols-1 items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {/* <div className='flex-1'>
                    <label className='form-label mb-0'>Head</label>

                    <Select
                      placeholder='Select Head'
                      options={heads}
                      value={headId || ''} // Default to placeholder if no value
                      onChange={(e) => {
                        console.log('Selected Head:', e.target.value);
                        setHeadId(e.target.value); // Update the headId state
                      }}
                    />
                  </div> */}

                  <div className="w-full">
                    <label className="form-label mb-0">To Bank</label>

                    <Select
                      placeholder="Select To Bank"
                      options={bankToOptions} // Ensure this is an array of { label, value }
                      value={bankIdTo || ""} // Use bankIdTo directly or default to an empty string
                      onChange={(e) => {
                        console.log("Selected Bank:", e.target.value);
                        setBankIdTo(e.target.value); // Update the state with the selected value
                      }}
                    />
                  </div>
                  <div className="w-full sm:max-w-[10rem]">
                    <label className="form-label mb-0">Balance</label>
                    <Textinput
                      disabled={true}
                      placeholder="Bank Balance"
                      type="text"
                      value={toBankBalance}
                      // onChange={(e) => setToBankBalance(e.target.value)}
                    />
                  </div>
                  <div className="w-full">
                    <label className="form-label mb-0">Transfer Purpose</label>
                    <Select
                      placeholder="Transfer Purpose"
                      options={[
                        { label: "Salary", value: "Salary" },
                        { label: "Personal", value: "Personal" },
                      ]}
                      value={trPurpose}
                      onChange={(e) => setTrPurpose(e.target.value)}
                    />
                  </div>
                </div>
                <div className="mt-4 grid w-full grid-cols-1 items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  <div className="w-full">
                    <label className="form-label mb-0">Transfer Mode</label>
                    <Select
                      // label="Transfer Mode"
                      placeholder="Select Transfer Mode"
                      options={[
                        { label: "Cash", value: "Cash" },
                        { label: "Online Banking", value: "Online Banking" },
                        { label: "Online Transfer", value: "Online Transfer" },
                        { label: "Mobile Banking", value: "Mobile Banking" },
                        { label: "Pay Order", value: "Pay Order" },
                        { label: "Check", value: "Check" },
                        { label: "DD", value: "DD" },
                        { label: "TT", value: "TT" },
                      ]}
                      value={modeOfTransfer}
                      onChange={(e) => {
                        setModeOfTransfer(e.target.value);
                      }}
                    />
                  </div>

                  <div className="w-full">
                    <label className="form-label mb-0">Transfer Type</label>
                    <Select
                      // label="Transfer Type"
                      placeholder="Select Transfer Type"
                      options={[
                        {
                          label: "Salary Transfer",
                          value: "Salary Transfer",
                        },
                        { label: "Fee Payment", value: "Fee Payment" },
                        {
                          label: "Interbank Transfer",
                          value: "Interbank Transfer",
                        },
                      ]}
                      value={transferType}
                      onChange={(e) => setTransferType(e.target.value)}
                    />
                  </div>
                  <div className="w-full sm:col-span-2 xl:col-span-1">
                    <label className="form-label mb-0">Note</label>
                    <Textarea
                      // label="Note"
                      placeholder="Enter any note"
                      row={2}
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      className=""
                    />
                  </div>
                </div>

                <div className="mt-4 flex w-full flex-col gap-4 xl:flex-row xl:items-center">
                  <div className="grid w-full flex-1 grid-cols-1 items-start justify-center gap-4 rounded border border-gray-300 p-3 sm:grid-cols-2 xl:grid-cols-4">
                    {/* Render specific inputs based on the modeOfTransfer */}
                    {modeOfTransfer !== "Cash" && (
                      <>
                        {modeOfTransfer === "Check" ? (
                          <>
                            {/* Check-specific inputs */}
                            <Textinput
                              label="Check No"
                              placeholder="Enter check number"
                              type="text"
                              value={chequeNo}
                              onChange={(e) => setChequeNo(e.target.value)}
                            />
                            <Textinput
                              label="Check Date"
                              placeholder="Select check date"
                              type="date"
                              value={chequeDate}
                              onChange={(e) => setChequeDate(e.target.value)}
                            />
                          </>
                        ) : (
                          /* Transaction-specific input */
                          <Textinput
                            label="Transaction ID"
                            placeholder="Enter transaction ID"
                            type="text"
                            value={transactionId}
                            onChange={(e) => setTransactionId(e.target.value)}
                          />
                        )}
                      </>
                    )}
                    {/* Common input for Amount */}
                    <Textinput
                      label="Amount"
                      placeholder="Enter amount"
                      type="number"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                    />
                  </div>
                  {/* <div className="flex justify-center items-center h-full"> */}
                  <button
                    type="button"
                    onClick={handleAddTransferData}
                    className="self-stretch rounded bg-blue-500 px-6 py-2 text-sm font-medium text-white hover:bg-blue-600 sm:self-end xl:self-auto"
                  >
                    ADD
                  </button>
                </div>
              </div>
              <div className="mt-4 overflow-x-auto">
                <DataTable
                  value={payloadData}
                  showGridlines
                  tableStyle={{ minWidth: "42rem" }}
                  size="small"
                  responsiveLayout="scroll"
                  className="border dark:border-gray-500"
                >
                <Column
                  field="sl"
                  header="SL"
                  headerClassName="dark:bg-transparent dark:text-white"
                  className="border dark:border-gray-500 dark:bg-secondary-800 dark:text-white"
                ></Column>
                <Column
                  field="fromBank"
                  header="From Bank"
                  headerClassName="dark:bg-transparent dark:text-white"
                  className="border dark:border-gray-500 dark:bg-secondary-800 dark:text-white"
                ></Column>
                <Column
                  field="toBank"
                  header="To Bank"
                  headerClassName="dark:bg-transparent dark:text-white"
                  className="border dark:border-gray-500 dark:bg-secondary-800 dark:text-white"
                ></Column>
                <Column
                  field="transferPurpose"
                  header="T Purpose"
                  headerClassName="dark:bg-transparent dark:text-white"
                  className="border dark:border-gray-500 dark:bg-secondary-800 dark:text-white"
                ></Column>
                <Column
                  field="transferMode"
                  header="T Mode"
                  headerClassName="dark:bg-transparent dark:text-white"
                  className="border dark:border-gray-500 dark:bg-secondary-800 dark:text-white"
                ></Column>
                <Column
                  field="transactionDate"
                  header="T Date"
                  headerClassName="dark:bg-transparent dark:text-white"
                  className="border dark:border-gray-500 dark:bg-secondary-800 dark:text-white"
                ></Column>
                <Column
                  field="checkInfo"
                  header="Check Info"
                  headerClassName="dark:bg-transparent dark:text-white"
                  className="border dark:border-gray-500 dark:bg-secondary-800 dark:text-white"
                  body={(rowData) => (
                    <span style={{ whiteSpace: "pre-wrap" }}>
                      {rowData.chequeNo}
                      {"\n"}
                      {rowData.chequeDate}
                    </span>
                  )}
                ></Column>

                <Column
                  field="transactionId"
                  header="T Id"
                  headerClassName="dark:bg-transparent dark:text-white"
                  className="border dark:border-gray-500 dark:bg-secondary-800 dark:text-white"
                ></Column>
                <Column
                  field="amount"
                  header="Amount"
                  headerClassName="dark:bg-transparent dark:text-white"
                  className="border dark:border-gray-500 dark:bg-secondary-800 dark:text-white"
                ></Column>
                <Column
                  header="Remove"
                  body={(rowData) => (
                    <button
                      type="button"
                      onClick={() => removeProduct(rowData.sl)}
                      className="text-red-500 hover:text-red-700"
                    >
                      X
                    </button>
                  )}
                  headerClassName="dark:bg-transparent dark:text-white"
                  className="w-10 border text-center dark:border-gray-500 dark:bg-secondary-800 dark:text-white"
                />
                </DataTable>
              </div>
              <div className="mt-1 flex justify-end">
                <Button
                  className="!rounded bg-blue-500 px-6 py-1.5 text-white hover:bg-blue-600"
                  type="submit"
                  isLoading={loading}
                >
                  Create
                </Button>
              </div>
            </div>
            <div className="w-full min-w-0 rounded-lg border border-gray-400 p-3 py-5 shadow-xl dark:border-blue-500 2xl:w-[25%]">
              <h5 className="">History</h5>
              <ol className="relative mt-6 max-h-[28rem] overflow-y-auto border-s border-gray-300 dark:border-gray-700 xl:h-[calc(100vh-100px)] xl:max-h-none">
                <li className="mb-6 ms-4">
                  <div className="absolute -start-1.5 mt-1.5 h-3 w-3 rounded-full border border-white bg-gray-300 dark:border-gray-900 dark:bg-gray-700"></div>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <time className="mb-1 text-sm font-normal leading-none text-gray-500 dark:text-gray-500">
                        24 oct, 2024
                      </time>
                      <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
                        Journal Entry
                      </h3>
                      <h3 className="mt-1 text-sm font-semibold text-blue-900 dark:text-white">
                        Make Journal
                      </h3>
                      <p className="mt-1 text-sm font-normal text-gray-500 dark:text-gray-400">
                        From Main Branch Manual Journal No JOURTEEFF231 With
                        Amount ৳ 2000.00 <br /> was created by demo product.
                      </p>
                    </div>
                    <p className="flex items-center gap-1 text-sm">
                      <IoStopwatchOutline /> 03:38:12
                    </p>
                  </div>
                </li>
                <li className="mb-6 ms-4">
                  <div className="absolute -start-1.5 mt-1.5 h-3 w-3 rounded-full border border-white bg-gray-300 dark:border-gray-900 dark:bg-gray-700"></div>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <time className="mb-1 text-sm font-normal leading-none text-gray-500 dark:text-gray-500">
                        24 oct, 2024
                      </time>
                      <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
                        Journal Entry
                      </h3>
                      <h3 className="mt-1 text-sm font-semibold text-blue-900 dark:text-white">
                        Make Journal
                      </h3>
                      <p className="mt-1 text-sm font-normal text-gray-500 dark:text-gray-400">
                        From Main Branch Manual Journal No JOURTEEFF231 With
                        Amount ৳ 2000.00 <br /> was created by demo product.
                      </p>
                    </div>
                    <p className="flex items-center gap-1 text-sm">
                      <IoStopwatchOutline /> 03:38:12
                    </p>
                  </div>
                </li>
                <li className="mb-6 ms-4">
                  <div className="absolute -start-1.5 mt-1.5 h-3 w-3 rounded-full border border-white bg-gray-300 dark:border-gray-900 dark:bg-gray-700"></div>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <time className="mb-1 text-sm font-normal leading-none text-gray-500 dark:text-gray-500">
                        24 oct, 2024
                      </time>
                      <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
                        Journal Entry
                      </h3>
                      <h3 className="mt-1 text-sm font-semibold text-blue-900 dark:text-white">
                        Make Journal
                      </h3>
                      <p className="mt-1 text-sm font-normal text-gray-500 dark:text-gray-400">
                        From Main Branch Manual Journal No JOURTEEFF231 With
                        Amount ৳ 2000.00 <br /> was created by demo product.
                      </p>
                    </div>
                    <p className="flex items-center gap-1 text-sm">
                      <IoStopwatchOutline /> 03:38:12
                    </p>
                  </div>
                </li>
                <li className="mb-6 ms-4">
                  <div className="absolute -start-1.5 mt-1.5 h-3 w-3 rounded-full border border-white bg-gray-300 dark:border-gray-900 dark:bg-gray-700"></div>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <time className="mb-1 text-sm font-normal leading-none text-gray-500 dark:text-gray-500">
                        24 oct, 2024
                      </time>
                      <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
                        Journal Entry
                      </h3>
                      <h3 className="mt-1 text-sm font-semibold text-blue-900 dark:text-white">
                        Make Journal
                      </h3>
                      <p className="mt-1 text-sm font-normal text-gray-500 dark:text-gray-400">
                        From Main Branch Manual Journal No JOURTEEFF231 With
                        Amount ৳ 2000.00 <br /> was created by demo product.
                      </p>
                    </div>
                    <p className="flex items-center gap-1 text-sm">
                      <IoStopwatchOutline /> 03:38:12
                    </p>
                  </div>
                </li>
                <li className="mb-6 ms-4">
                  <div className="absolute -start-1.5 mt-1.5 h-3 w-3 rounded-full border border-white bg-gray-300 dark:border-gray-900 dark:bg-gray-700"></div>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <time className="mb-1 text-sm font-normal leading-none text-gray-500 dark:text-gray-500">
                        24 oct, 2024
                      </time>
                      <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
                        Journal Entry
                      </h3>
                      <h3 className="mt-1 text-sm font-semibold text-blue-900 dark:text-white">
                        Make Journal
                      </h3>
                      <p className="mt-1 text-sm font-normal text-gray-500 dark:text-gray-400">
                        From Main Branch Manual Journal No JOURTEEFF231 With
                        Amount ৳ 2000.00 <br /> was created by demo product.
                      </p>
                    </div>
                    <p className="flex items-center gap-1 text-sm">
                      <IoStopwatchOutline /> 03:38:12
                    </p>
                  </div>
                </li>
              </ol>
            </div>
          </div>
        </form>
      </Card>
    </>
  );
};

export default BankTransferForm;
