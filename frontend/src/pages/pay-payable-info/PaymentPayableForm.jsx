import React, { useEffect, useState } from "react";
import Select from "@/components/ui/Select";
import Textinput from "@/components/ui/Textinput";
import Textarea from "@/components/ui/Textarea";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import { toast } from "react-toastify";
import { Link, useNavigate } from "react-router-dom";
import { IoStopwatchOutline } from "react-icons/io5";
import { DataTable } from "primereact/datatable";
import { Column } from "primereact/column";
import { v4 as uuidv4 } from "uuid"; // Import UUID
import CompanyService from "@/services/CompanyService";
import DealerService from "@/services/DealerService";
import BankListService from "@/services/BankListService";
import EmployeeService from "@/services/EmployeeService";
// Redux
import { handleSidebarCollapsed } from "@/store/layout";
import { useDispatch } from "react-redux";
import PaymentTypeService from "@/services/PaymentTypeService";
import PaymentPayableInfoService from "@/services/PaymentPayableInfoService";
import Select2 from "react-select";
import { getErrorMessage } from "@/lib/errorEnvelope";

const PaymentPayableForm = () => {
  // Supplementary form states
  const [companies, setCompanies] = useState([]);
  const [dealers, setDealers] = useState([]);
  const [banks, setBanks] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [receiverOptions, setReceiverOptions] = useState([]);
  const [receiverOption, setReceiverOption] = useState([]);
  const [feedDealers, setFeedDealers] = useState([]);
  const [eggDealears, setEggDealears] = useState([]);

  // UX States
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [valMsgs, setValMsgs] = useState({});

  const [isDarkMode, setIsDarkMode] = useState(false);
  const dispatch = useDispatch();

  // Form Flow States
  const [flow, setFlow] = useState("");

  const [companyId, setCompanyId] = useState("");
  const [chartOfHeadId, setChartOfHeadId] = useState(1);
  const [paidDate, setPaidDate] = useState("");
  const [paidType, setPaidType] = useState("");
  const [paymentTypeOptions, setPaymentTypeOptions] = useState([]);
  const [paymentForOptions, setPaymentForOptions] = useState([]);
  const [paymentType, setPaymentType] = useState("");
  const [paymentMode, setPaymentMode] = useState("");
  const [paymentFor, setPaymentFor] = useState("");
  const [createdBy, setCrBy] = useState("");
  const [modifiedBy, setModifiedBy] = useState("");
  const [deletedBy, setDeleteBy] = useState("");
  const [appBy, setAppBy] = useState("");
  const [trxId, setTransactionId] = useState("");
  const [status, setStatus] = useState("");
  const [voucherNo, setVoucher] = useState("");
  const [receiver, setReceiver] = useState("");
  const [receiverType, setReceiverType] = useState("");
  const [invoiceType, setInvoiceType] = useState("");
  const [receivedTo, setReceivedTo] = useState("");
  const [checkNo, setCheckNo] = useState("");
  const [checkDate, setCheckDate] = useState("");
  const [ref, setRef] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [invoices, setInvoices] = useState([]);
  const [payloadData, setPayloadData] = useState([]);
  const [bankLists, setBankLists] = useState([]);
  const [receiverBalance, setReceiverBalance] = useState(0);

  const navigate = useNavigate();

  console.log("payloadData", payloadData);
  console.log("paymentTypeOptions", paymentTypeOptions);
  // console.log('companyId', companyId);
  // console.log('paymentMode', paymentMode);

  // Helper data fetching
  async function getSupplements() {
    const results = await Promise.allSettled([
      new CompanyService().getSelector(),
      new DealerService().getDealList(),
      new DealerService().getEggDealList(),
      new DealerService().getFeedDealList(),
      new EmployeeService().getSalesEmpList(),
      new BankListService().getAll(),
      new PaymentTypeService().getAll(),
    ]);

    const [comRes, dealerRes, eggDealerRes, feedDealerRes, salesRes, bankRes, payTypeRes] = results;

    if (payTypeRes.status === "fulfilled") {
      setPaymentForOptions(payTypeRes.value?.map((item) => ({
        label: item?.name,
        value: item?.id,
      })) || []);
    }

    if (bankRes.status === "fulfilled") {
      setBankLists(bankRes.value);
    }

    if (comRes.status === "fulfilled") {
      setCompanies(comRes.value?.map((com) => ({
        label: com?.nameEn,
        value: com?.id,
      })) || []);
    }

    if (dealerRes.status === "fulfilled") {
      setDealers(dealerRes.value?.map((del) => ({
        label: `${del?.tradeName} (${del?.dealerCode})`,
        value: del?.id,
      })) || []);
    }

    if (eggDealerRes.status === "fulfilled") {
      setEggDealears(eggDealerRes.value?.map((del) => ({
        label: `${del?.tradeName} (${del?.dealerCode})`,
        value: del?.id,
      })) || []);
    }

    if (feedDealerRes.status === "fulfilled") {
      setFeedDealers(feedDealerRes.value?.map((del) => ({
        label: `${del?.tradeName} (${del?.dealerCode})`,
        value: del?.id,
      })) || []);
    }

    if (salesRes.status === "fulfilled") {
      setEmployees(salesRes.value?.map((ban) => ({
        label: ban?.employeeName,
        value: ban?.employeeId,
      })) || []);
    }
  }

  // console.log('Receiver Type:', paidType);
  // console.log('Dealers:', dealers);
  // console.log('Employees:', employees);

  const cashPaymentMethod = [
    { label: "Head Office Cash", value: "Head Office Cash" },
    { label: "Farm Cash", value: "Farm Cash" },
  ];

  console.log("paymentTypeOptions", paymentTypeOptions);

  // //get payment type
  // useEffect(() => {
  //   if (!companyId) return;

  //   let lists = bankLists.filter(
  //     (list) => parseInt(list.company?.id) === parseInt(companyId)
  //   );

  //   console.log('lists', lists);

  //   if (paymentMode === 'Mobile Banking') {
  //     lists = lists.filter((list) => list.isMobileBanking === 'Yes');
  //     console.log('mobile banking hit');
  //   } else if (paymentMode === 'Cash') {
  //     lists = lists.filter((list) => list?.isCash === 'Yes');
  //     console.log('cash hit');
  //   } else if (paymentMode !== 'Mobile Banking' && paymentMode !== 'Cash') {
  //     lists = lists.filter((list) => list.isMobileBanking === 'No');
  //     console.log('not mobile banking hit');
  //   }

  //   const listOptions = lists?.map((item) => ({
  //     label: item?.bankName,
  //     value: item?.id,
  //   }));

  //   setPaymentTypeOptions(listOptions);
  //   console.log('filtered lists', lists);
  // }, [paymentMode, companyId, bankLists]);

  //without company validation
  useEffect(() => {
    let lists = bankLists;

    // Filter based on payment mode
    if (paymentMode === "Mobile Banking") {
      lists = lists.filter((list) => list.isMobileBanking === "Yes");
      console.log("Mobile Banking hit");
    } else if (paymentMode === "Cash") {
      lists = lists.filter((list) => list?.isCash === "Yes");
      console.log("Cash hit");
    } else if (paymentMode !== "Mobile Banking" && paymentMode !== "Cash") {
      lists = lists.filter((list) => list.isMobileBanking === "No");
      console.log("Not Mobile Banking hit");
    }

    // Map the filtered list to options
    const listOptions = lists.map((item) => ({
      label: item?.shortName,
      value: item?.id,
    }));

    setPaymentTypeOptions(listOptions);
    console.log("Filtered lists:", lists);
  }, [paymentMode, bankLists]);

  useEffect(() => {
    const handleBank = async () => {
      // const bankData = await new BankListService().getAll();
      const bankData = await new BankListService().getBankList();

      const mobileBankingList = bankData.filter(
        (bank) => bank.isMobileBanking === "Yes",
      );

      const normalBankList = bankData.filter(
        (bank) =>
          bank.isMobileBanking === "No" && bank.accountHolder !== "Cash",
      );

      if (paymentMode === "Mobile Banking") {
        const bankLists = mobileBankingList?.map((ban) => ({
          label: ban?.shortName,
          value: ban?.id,
        }));
        setBanks(bankLists);
      } else if (
        paymentMode === "Online Banking" ||
        paymentMode === "Online Transfer" ||
        paymentMode === "Pay Order" ||
        paymentMode === "Check" ||
        paymentMode === "DD" ||
        paymentMode === "TT"
      ) {
        const bankLists = normalBankList?.map((ban) => ({
          label: ban?.shortName,
          value: ban?.id,
        }));
        setBanks(bankLists);
      } else if (paymentMode === "Cash") {
        const bankLists = cashPaymentMethod?.map((ban) => ({
          label: ban?.label,
          value: ban?.value,
        }));
        setBanks(bankLists);
      } else {
        setBanks([]); // Reset banks if no valid payment mode
      }
    };
    handleBank();
  }, [paymentMode]);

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

  //
  useEffect(() => {
    // Fetch the next PRI ID when the component loads
    const fetchNextVouNo = async () => {
      try {
        const nextVouNo =
          await new PaymentPayableInfoService().autoGeneratePayVouNo();
        if (nextVouNo) {
          setVoucher(nextVouNo);
        }
      } catch (error) {
        console.error("Error fetching next BTR ID:", error);
      }
    };

    fetchNextVouNo();
  }, []);
  //

  const handleCreate = async (e) => {
    e.preventDefault();

    if (payloadData.length === 0) {
      toast.error("Please add at least one payment receive entry.");
      return;
    }

    setLoading(true);

    try {
      setSuccess("");
      setError("");
      setValMsgs({});

      // Ensure that chartOfHeadId has a default value for all entries
      const updatedPayloadData = payloadData.map((entry) => ({
        ...entry,
        chartOfHeadId: entry.chartOfHeadId || "default-chart-of-head-id", // Replace with a valid default value
      }));

      // Construct the payload with the array of updated payloadData
      const payload = {
        payments: updatedPayloadData,
      };

      console.log("Payload being sent:", payload);

      const data = await new PaymentPayableInfoService().create(payload);

      const msg = "Payment Paid added successfully!";
      setSuccess(msg);
      toast.success(msg);
      navigate("/pp-infos");

      // Reset form fields and payload data
      resetFormFields();
      setPayloadData([]);
    } catch (err) {
      console.log(err);
      setError(getErrorMessage(err, "Could not save your changes. Check the highlighted fields and try again."));
      setValMsgs(err?.response?.data?.errors);
      toast.error("Failed to add Payment Paid");
    }
    setLoading(false);
  };

  const resetFormFields = () => {
    // Reset all input fields
    setCompanyId("");
    setChartOfHeadId(1); // Default value or reset
    setAmount("");
    setPaidDate("");
    setPaidType("");
    setPaymentType("");
    setPaymentMode("");
    setPaymentFor("");
    setNote("");
    setAppBy("");
    setReceiver("");
    setReceiverType("");
    setInvoiceType("");
    setReceivedTo("");
    setCheckNo("");
    setCheckDate("");
    setRef("");
    setTransactionId("");
    setReceiverOption(null);

    // Reset dependent dropdowns and lists
    setPaymentTypeOptions([]); // Clear payment type options
    setReceiverOptions([]); // Clear receiver options

    // Reset other states
    setSelectedInvoices([]); // Clear selected invoices
    setReceiverBalance(0); // Reset receiver balance to zero
    setSuccess(""); // Clear success messages
    setError(""); // Clear error messages
    setValMsgs({}); // Clear validation messages
  };

  const [selectedInvoices, setSelectedInvoices] = useState([]);

  console.log("selectedInvoices", selectedInvoices);

  const employeeOptions = [
    { label: "EM000-Akash Molla", value: "EM000-Akash Molla" },
    { label: "EM100-Bkash Shekh", value: "EM100-Bkash Shekh" },
    { label: "EM200-Ayis Poddar", value: "EM200-Ayis Poddar" },
  ];

  const vendorOptions = [
    { label: "VN001-Jane Doe", value: "VN001-Jane Doe" },
    { label: "VN002-John Smith", value: "VN002-John Smith" },
    { label: "VN003-Alice Brown", value: "VN003-Alice Brown" },
  ];

  useEffect(() => {
    console.log("useEffect triggered, paidType:", paidType);

    //   if (paidType === '1' && dealers.length > 0) {
    //     setReceiverOptions(dealers);
    //   } else if (paidType === '2' && employees.length > 0) {
    //     setReceiverOptions(employees);
    //   } else {
    //     setReceiverOptions([]);
    //   }

    //   console.log('Receiver Options:', receiverOptions);
    // }, [paidType, employees, dealers]);

    if (paidType == 1) {
      if (receivedTo == 5) {
        setReceiverOptions(eggDealears);
      } else if (receivedTo == 1) {
        setReceiverOptions(feedDealers);
      } else {
        setReceiverOptions(dealers);
      }
    } else if (paidType == 2 && employees.length > 0) {
      setReceiverOptions(employees);
    } else {
      setReceiverOptions([]);
    }

    console.log("Receiver Options:", receiverOptions);
  }, [paidType, employees, dealers, eggDealears, feedDealers, receivedTo]);

  const handleReceiverTypeChange = (e) => {
    const selectedType = e.target.value;
    setPaidType(selectedType);
    setReceiver("");
    setReceiverOption(null);
    console.log("Selected Receiver Type:", selectedType);
  };

  // Define payment types for each mode
  const paymentTypeOptionsMap = {
    Cash: [
      { label: "Head Office Cash", value: "Head Office Cash" },
      { label: "Farm Cash", value: "Farm Cash" },
    ],
    "Online Banking": [
      { label: "Janata-004reudj", value: "Janata-004reudj" },
      { label: "Rupali-004reudj", value: "Rupali-004reudj" },
      { label: "Sonali-004reudj", value: "Sonali-004reudj" },
    ],
    "Online Transfer": [
      { label: "Janata-004reudj", value: "Janata-004reudj" },
      { label: "Rupali-004reudj", value: "Rupali-004reudj" },
      { label: "Sonali-004reudj", value: "Sonali-004reudj" },
    ],
    "Mobile Banking": [
      { label: "Bkash", value: "Bkash" },
      { label: "Nagod", value: "Nagod" },
    ],
    "Pay Order": [
      { label: "Pay Order No", value: "Pay Order No" }, // Adjust as needed
    ],
    Check: [
      { label: "Check No", value: "Check No" }, // Adjust as needed
    ],
    DD: [
      { label: "DD No", value: "DD No" }, // Adjust as needed
    ],
    TT: [
      { label: "TT No", value: "TT No" }, // Adjust as needed
    ],
  };

  // Set paymentType options based on selected payment mode
  // const paymentTypeOptions = paymentMode
  //   ? paymentTypeOptionsMap[paymentMode]
  //   : [];

  useEffect(() => {
    const getSalesInvoiceData = async () => {
      if (receiver) {
        const invoiceData = await new BankListService().getSalesInvoiceData(
          receiver,
        );
        setInvoices(invoiceData.data);
        console.log("Invoice Data:", invoiceData);
      }
    };

    if (paidType === "1" || paidType === "2") {
      getSalesInvoiceData();
    }
  }, [receiver, paidType]);

  // SL (Serial Number) column renderer
  const serialNumberBodyTemplate = (rowData, options) => {
    return options.rowIndex + 1; // Generate serial number based on rowIndex
  };

  // Update the total amount whenever selectedInvoices changes
  useEffect(() => {
    const total = selectedInvoices.reduce(
      (sum, invoice) => sum + parseFloat(invoice.totalAmount || 0),
      0,
    );
    setAmount(total);
  }, [selectedInvoices]);

  function calculateUpdatedVouNo(voucherNo) {
    // Extract the prefix (non-numeric part)
    const prefix = voucherNo.match(/[^\d]+/)[0]; // Extract non-numeric part (e.g., "PPI")

    // Extract the numeric part and convert it to a number
    const numberPart = parseInt(voucherNo.match(/\d+$/)[0], 10);

    // Increment the numeric part by 1
    const updatedNumber = numberPart + 1;

    // Return the updated ID
    return prefix + updatedNumber;
  }

  function calculateMinusUpdatedVouNo(voucherNo) {
    // Extract the prefix (non-numeric part)
    const prefix = voucherNo.match(/[^\d]+/)[0]; // Extract non-numeric part (e.g., "PPI")

    // Extract the numeric part and convert it to a number
    const numberPart = parseInt(voucherNo.match(/\d+$/)[0], 10);

    // Increment the numeric part by 1
    const updatedNumber = numberPart - 1;

    // Return the updated ID
    return prefix + updatedNumber;
  }

  const handleAddReceiveData = () => {
    const paymentModeMapping = {
      Cash: 1,
      "Online Banking": 2,
      "Online Transfer": 3,
      "Mobile Banking": 4,
      "Pay Order": 5,
      Check: 6,
      DD: 7,
      TT: 8,
    };

    if (
      !paidType ||
      !receiver ||
      !paymentMode ||
      ([
        "Online Banking",
        "Online Transfer",
        "Mobile Banking",
        "Pay Order",
        "DD",
        "TT",
      ].includes(paymentMode) &&
        !trxId) ||
      (["Check"].includes(paymentMode) && (!checkNo || !checkDate)) ||
      !ref ||
      !amount ||
      !paidDate ||
      !companyId ||
      !invoiceType ||
      !paymentType ||
      !note ||
      !receivedTo
    ) {
      toast.error("Please fill in all required fields before adding.");
      return;
    }

    // const newEntry = {
    //   sl: payloadData.length + 1,
    //   voucherNo: calculateMinusUpdatedVouNo(updatedVoucherNo),
    //   companyId: Number(companyId),
    //   //voucherNo: Number(voucherNo),
    //   paidType: Number(paidType), // Updated
    //   // chartOfHeadId: Number(chartOfHeadId),
    //   payableId: Number(receiver),
    //   amount: parseFloat(amount),
    //   paidDate: paidDate, // Updated
    //   paymentType: Number(paymentType),
    //   paymentMode: paymentModeMapping[paymentMode] || null,
    //   paymentFor: Number(receivedTo),
    //   note,
    //   invoiceType: Number(invoiceType),
    //   checkNo: checkNo || '',
    //   checkDate: checkDate || '',
    //   trxId: trxId || 'NA',
    //   ref: ref || 'NA',
    // };

    //

    // Generate voucher numbers
    const updatedVoucherNo = calculateUpdatedVouNo(voucherNo);
    setVoucher(updatedVoucherNo);

    // Prepare data for adding to the payload
    const newEntry = {
      sl: payloadData.length + 1,
      voucherNo: calculateMinusUpdatedVouNo(updatedVoucherNo),
      paidType: Number(paidType),
      payableId: Number(receiver),
      companyId: Number(companyId),
      chartOfHeadId,
      paidDate,
      invoiceType: Number(invoiceType),
      paymentFor: Number(receivedTo),
      paymentMode: paymentModeMapping[paymentMode] || null, // Map to integer
      paymentType: Number(paymentType) || 1, // Default paymentType to 1 if not selected
      checkNo: ["Pay Order", "Check", "DD", "TT"].includes(paymentMode)
        ? checkNo
        : "",
      checkDate: ["Pay Order", "Check", "DD", "TT"].includes(paymentMode)
        ? checkDate
        : "",
      ref,
      amount,
      totalAmount: amount,
      note,
      sale_order: selectedInvoices.map((data) => ({
        id: data.id,
        saleInvoiceId: data.saleId,
        totalAmount: data.totalAmount,
        dueAmount: data.dueAmount || 0,
      })),
      // paymentTypeName:
      // banks.find((item) => item.value === paymentType)?.label || '',
      trxId: trxId,
      receiverName:
        receiverOptions.find((item) => item.value == Number(receiver))?.label ||
        "", //only for show
      paymentForName:
        paymentForOptions.find((item) => item.value == Number(receivedTo))
          ?.label || "", //only for show
      receiverTypeName:
        paidType == "1"
          ? "Dealer"
          : paidType == "2"
            ? "Employee"
            : paidType == "3"
              ? "VendorFrom"
              : "", //only for show
      invoiceTypeName:
        Number(invoiceType) == 1
          ? "With Voucher"
          : Number(invoiceType) == 2
            ? "Without Voucher"
            : "", //only for show
      paymentModeName: paymentMode,
      paymentTypeName:
        paymentTypeOptions.find((item) => item.value == Number(paymentType))
          ?.label || "",
    };

    //
    setPayloadData([...payloadData, newEntry]);
    toast.success("Payment paid entry added.");
    resetFormFields();
  };

  console.log("payload datatatatata", payloadData);

  const removePayloadItem = (sl) => {
    setPayloadData(payloadData.filter((item) => item.sl !== sl));
    toast.info("Payment receive entry removed.");
  };

  useEffect(() => {
    if (paidType == 1 && receiver) {
      const fetchDealerBalance = async () => {
        const balanceData = await new DealerService().getDealerBalance(
          receiver,
        );
        console.log("balanceData", balanceData);
        setReceiverBalance(balanceData?.balance);
      };
      fetchDealerBalance();
    } else {
      setReceiverBalance(0);
    }
  }, [paidType, receiver]);

  return (
    <>
      <div className="my-2 flex justify-end gap-4">
        <Link to="/pp-infos">
          <Button
            text="Back"
            icon="heroicons:arrow-left"
            className="btn-sm bg-primary-500"
          />
        </Link>
      </div>
      <Card title="Create Payment Payable">
        <div className="flex flex-col items-start gap-4 lg:flex-row">
          <div className="flex w-full flex-col gap-1 lg:w-[75%]">
            <div className="flex flex-col gap-4 rounded-lg border border-gray-400 p-5 dark:border-blue-500">
              <div className="flex w-full flex-wrap items-start gap-6">
                <div className="">
                  <label className="form-label mb-0">Voucher No</label>
                  <input
                    type="text"
                    value={voucherNo}
                    disabled={true}
                    placeholder="Voucher No"
                    className="w-36 rounded-md border border-gray-300 bg-gray-800 p-2 text-white disabled:cursor-not-allowed disabled:bg-gray-700 disabled:opacity-50"
                  />
                </div>
                <div className="min-w-[150px] flex-1">
                  <Textinput
                    label="Voucher Date"
                    placeholder="Enter Date"
                    type="date"
                    value={paidDate}
                    onChange={(e) => setPaidDate(e.target.value)}
                    className="w-full"
                  />
                </div>
                <div className="min-w-[200px] flex-1">
                  <Select
                    label="Company"
                    placeholder="Select Company Name"
                    options={companies}
                    value={companyId}
                    onChange={(e) => setCompanyId(e.target.value)}
                  />
                </div>
                <div className="min-w-[200px] flex-1">
                  <Select
                    label="Payment For"
                    placeholder="Select Payment For"
                    options={paymentForOptions}
                    value={receivedTo}
                    onChange={(e) => {
                      setReceivedTo(e.target.value);
                      setReceiver("");
                      setReceiverOption(null);
                    }}
                  />
                </div>
                <div className="min-w-[200px] flex-1">
                  <Select
                    label="Payment Receiver Type"
                    placeholder="Select Receiver Type"
                    options={[
                      {
                        label: "Receive from Dealer",
                        value: 1,
                      },
                      {
                        label: "Receive from Employee",
                        value: 2,
                      },
                      {
                        label: "Receive from VendorFrom",
                        value: 3,
                      },
                    ]}
                    value={paidType}
                    onChange={handleReceiverTypeChange}
                  />
                </div>
                <div className="min-w-[200px] flex-1">
                  {/* <Select
                    label='Select Receiver'
                    placeholder='Select Receiver'
                    options={receiverOptions}
                    value={receiver}
                    onChange={(e) => setReceiver(e.target.value)}
                    disabled={!paidType}
                  /> */}
                  <label className="form-label">Select Receiver</label>
                  <Select2
                    className="react-select"
                    classNamePrefix="select"
                    options={receiverOptions}
                    value={receiverOption}
                    onChange={(selectedOption) => {
                      console.log("Selected Option:", selectedOption);
                      setReceiverOption(selectedOption);
                      setReceiver(selectedOption?.value || "");
                    }}
                    isClearable
                  />
                </div>
                <div className="flex-grow-0">
                  <p className="mb-3 text-sm">Balance</p>
                  <p
                    className={`font-bold ${
                      receiverBalance && receiverBalance.startsWith("-")
                        ? "text-red-500"
                        : "text-green-500"
                    }`}
                  >
                    ৳ {receiverBalance ? receiverBalance : 0}
                  </p>
                </div>
              </div>
              <div className="flex w-full flex-wrap items-start gap-6">
                <div className="min-w-[200px] flex-1">
                  <Select
                    disabled={
                      paidType === "Receive from Employee" ||
                      !paidType ||
                      !receiver
                    }
                    label="Invoice Type"
                    placeholder="Select Invoice Type"
                    options={[
                      {
                        label: "Invoice With Voucher",
                        value: 1,
                      },
                      {
                        label: "Invoice Without Voucher",
                        value: 2,
                      },
                    ]}
                    value={invoiceType}
                    onChange={(e) => setInvoiceType(Number(e.target.value))}
                  />
                </div>

                <div className="min-w-[200px] flex-1">
                  <Select
                    label="Payment Mode"
                    placeholder="Select Payment Mode"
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
                    value={paymentMode}
                    onChange={(e) => {
                      setPaymentMode(e.target.value);
                      // Reset dependent fields based on payment mode
                      if (e.target.value === "Cash") {
                        setCheckNo("");
                        setCheckDate("");
                        setTransactionId("");
                      } else if (
                        e.target.value === "Online Banking" ||
                        e.target.value === "Online Transfer" ||
                        e.target.value === "Mobile Banking"
                      ) {
                        setCheckNo("");
                        setCheckDate("");
                      } else if (
                        e.target.value === "Pay Order" ||
                        e.target.value === "Check" ||
                        e.target.value === "DD" ||
                        e.target.value === "TT"
                      ) {
                        setTransactionId("");
                      }
                      setPaymentType(""); // Reset payment type when mode changes
                    }}
                  />
                </div>
                <div className="min-w-[200px] flex-1">
                  <Select
                    label="Payment Type"
                    placeholder="Select Payment Type"
                    options={paymentTypeOptions}
                    value={paymentType}
                    onChange={(e) => setPaymentType(e.target.value)}
                    disabled={!paymentMode} // Disable until a mode is selected
                  />
                </div>
                <div className="flex-grow-0">
                  <p className="mb-3 text-sm">Balance</p>
                  <p className="text-lg font-semibold">৳ 0</p>
                </div>
              </div>

              {paymentMode && (
                <div className="grid grid-cols-1 gap-6 rounded border border-gray-300 p-3 sm:grid-cols-2 lg:grid-cols-4">
                  {/* Render specific fields based on paymentMode */}
                  {paymentMode === "Cash" && (
                    <>
                      <Textinput
                        label="Ref"
                        placeholder="Ref"
                        type="text"
                        value={ref}
                        onChange={(e) => setRef(e.target.value)}
                      />
                      <Textinput
                        label="Amount"
                        placeholder="Amount"
                        type="number"
                        value={amount}
                        onChange={(e) => setAmount(Number(e.target.value))}
                      />
                    </>
                  )}

                  {paymentMode === "Check" && (
                    <>
                      <Textinput
                        label="Check No"
                        placeholder="Check No"
                        type="text"
                        value={checkNo}
                        onChange={(e) => setCheckNo(e.target.value)}
                      />
                      <Textinput
                        label="Check Date"
                        placeholder="Check Date"
                        type="date"
                        value={checkDate}
                        onChange={(e) => setCheckDate(e.target.value)}
                      />
                      <Textinput
                        label="Ref"
                        placeholder="Ref"
                        type="text"
                        value={ref}
                        onChange={(e) => setRef(e.target.value)}
                      />
                      <Textinput
                        label="Amount"
                        placeholder="Amount"
                        type="number"
                        value={amount}
                        onChange={(e) => setAmount(Number(e.target.value))}
                      />
                    </>
                  )}

                  {[
                    "Online Banking",
                    "Online Transfer",
                    "Mobile Banking",
                    "Pay Order",
                    "DD",
                    "TT",
                  ].includes(paymentMode) && (
                    <>
                      <Textinput
                        label="Transaction Id"
                        placeholder="Transaction Id"
                        type="text"
                        value={trxId}
                        onChange={(e) => setTransactionId(e.target.value)}
                      />
                      <Textinput
                        label="Ref"
                        placeholder="Ref"
                        type="text"
                        value={ref}
                        onChange={(e) => setRef(e.target.value)}
                      />
                      <Textinput
                        label="Amount"
                        placeholder="Amount"
                        type="number"
                        value={amount}
                        onChange={(e) => setAmount(Number(e.target.value))}
                      />
                    </>
                  )}
                </div>
              )}

              <div className="flex items-center gap-6">
                <div className="!w-full">
                  <Textarea
                    label="Note"
                    placeholder="Enter any note"
                    row={2}
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="!w-full"
                  />
                </div>
                <div className="flex h-full items-center justify-center">
                  <Button
                    text="ADD"
                    onClick={handleAddReceiveData}
                    className="rounded bg-blue-500 px-6 py-1.5 text-sm font-medium text-white hover:bg-blue-600"
                  />
                </div>
              </div>
            </div>

            <div>
              {invoiceType === 1 && paidType !== 2 && (
                <div>
                  <div className="mb-1 flex items-center justify-center gap-2">
                    <label
                      htmlFor="input-rowclick"
                      className="text-lg font-semibold"
                    >
                      Select Invoice
                    </label>
                  </div>
                  <DataTable
                    value={invoices}
                    showGridlines
                    tableStyle={{ minWidth: "50rem" }}
                    size="small"
                    selectionMode="checkbox"
                    selection={selectedInvoices}
                    onSelectionChange={(e) => setSelectedInvoices(e.value)}
                    dataKey="id"
                    className="border text-sm dark:border-gray-500"
                  >
                    <Column
                      selectionMode="multiple"
                      headerStyle={{ width: "2.5rem" }}
                      headerClassName="border-r bg-gray-200 dark:bg-transparent"
                      className="border bg-gray-200 dark:border-gray-500 dark:bg-secondary-800 dark:text-white"
                    ></Column>
                    <Column
                      body={serialNumberBodyTemplate}
                      header="SL"
                      headerStyle={{ width: "3rem" }}
                      headerClassName="dark:bg-transparent dark:text-white"
                      className="border dark:border-gray-500 dark:bg-secondary-800 dark:text-white"
                    ></Column>
                    <Column
                      field="id"
                      header="ID"
                      headerClassName="dark:bg-transparent dark:text-white"
                      className="border dark:border-gray-500 dark:bg-secondary-800 dark:text-white"
                    ></Column>
                    <Column
                      field="invoiceDate"
                      header="Invoice Date"
                      headerClassName="dark:bg-transparent dark:text-white"
                      className="border dark:border-gray-500 dark:bg-secondary-800 dark:text-white"
                    ></Column>
                    <Column
                      field="dueDate"
                      header="Due Date"
                      headerClassName="dark:bg-transparent dark:text-white"
                      className="border dark:border-gray-500 dark:bg-secondary-800 dark:text-white"
                    ></Column>
                    <Column
                      field="productNames"
                      header="Products"
                      headerClassName="dark:bg-transparent dark:text-white"
                      className="border dark:border-gray-500 dark:bg-secondary-800 dark:text-white"
                    ></Column>
                    <Column
                      field="saleId"
                      header="Sale ID"
                      headerClassName="dark:bg-transparent dark:text-white"
                      className="border dark:border-gray-500 dark:bg-secondary-800 dark:text-white"
                    ></Column>
                    <Column
                      field="totalAmount"
                      header="Total Amount"
                      headerClassName="dark:bg-transparent dark:text-white"
                      className="border dark:border-gray-500 dark:bg-secondary-800 dark:text-white"
                    ></Column>
                  </DataTable>
                </div>
              )}
            </div>

            <DataTable
              value={payloadData}
              showGridlines
              tableStyle={{ minWidth: "50rem" }}
              size="small"
              className="border text-sm dark:border-gray-500"
            >
              <Column
                field="sl"
                header="SL"
                headerStyle={{ width: "3rem" }}
                headerClassName="dark:bg-transparent dark:text-white"
                className="border dark:border-gray-500 dark:bg-secondary-800 dark:text-white"
              ></Column>
              <Column
                field="receiverTypeName"
                header="Receiver Type"
                headerClassName="dark:bg-transparent dark:text-white"
                className="border dark:border-gray-500 dark:bg-secondary-800 dark:text-white"
              ></Column>
              <Column
                field="receiverName"
                header="Receiver Name"
                headerClassName="dark:bg-transparent dark:text-white"
                className="border dark:border-gray-500 dark:bg-secondary-800 dark:text-white"
              ></Column>
              {/* <Column
                field='recType' // Updated
                header='Receiver Type'
                headerStyle={{ width: '3rem' }}
                className='border dark:border-gray-500 dark:text-white'
              /> */}
              {/* <Column
                field='companyId' // Updated
                header='Company ID'
                className='border dark:border-gray-500 dark:text-white'
              /> */}

              <Column
                field="paidDate"
                header="Payment Date"
                headerClassName="dark:bg-transparent dark:text-white"
                className="border dark:border-gray-500 dark:bg-secondary-800 dark:text-white"
              ></Column>
              {/* <Column
                field='invoiceType' // Updated
                header='Invoice Type'
                className='border dark:border-gray-500 dark:text-white'
              />
              <Column
                field='paymentFor' // Updated
                header='Payment For'
                className='border dark:border-gray-500 dark:text-white'
              />
              <Column
                field='paymentMode' // Updated
                header='Payment Mode'
                className='border dark:border-gray-500 dark:text-white'
              /> */}
              <Column
                field="invoiceTypeName"
                header="Invoice Type"
                headerClassName="dark:bg-transparent dark:text-white"
                className="border dark:border-gray-500 dark:bg-secondary-800 dark:text-white"
              ></Column>
              <Column
                field="paymentForName"
                header="Payment For"
                headerClassName="dark:bg-transparent dark:text-white"
                className="border dark:border-gray-500 dark:bg-secondary-800 dark:text-white"
              ></Column>
              <Column
                field="paymentModeName"
                header="Payment Mode"
                headerClassName="dark:bg-transparent dark:text-white"
                className="border dark:border-gray-500 dark:bg-secondary-800 dark:text-white"
              ></Column>
              {/* <Column
                field='paymentType' // Updated
                header='Payment Type'
                className='border dark:border-gray-500 dark:text-white'
              /> */}
              <Column
                // field='paymentTypeName'
                field="paymentTypeName"
                header="Payment Type"
                headerClassName="dark:bg-transparent dark:text-white"
                className="border dark:border-gray-500 dark:bg-secondary-800 dark:text-white"
              ></Column>
              <Column
                field="trxId"
                header="Transaction ID"
                // className='border dark:border-gray-500 dark:text-white'
                headerClassName="dark:bg-transparent dark:text-white"
                className="border dark:border-gray-500 dark:bg-secondary-800 dark:text-white"
              />
              <Column
                field="checkNo"
                header="Check No"
                // className='border dark:border-gray-500 dark:text-white'
                headerClassName="dark:bg-transparent dark:text-white"
                className="border dark:border-gray-500 dark:bg-secondary-800 dark:text-white"
              />
              <Column
                field="checkDate"
                header="Check Date"
                // className='border dark:border-gray-500 dark:text-white'
                headerClassName="dark:bg-transparent dark:text-white"
                className="border dark:border-gray-500 dark:bg-secondary-800 dark:text-white"
              />
              {/* <Column
                field='amount' // Updated to match new payload
                header='Amount'
                className='border dark:border-gray-500 dark:text-white'
              /> */}
              <Column
                field="totalAmount"
                header="Total Amount"
                headerClassName="dark:bg-transparent dark:text-white"
                className="border dark:border-gray-500 dark:bg-secondary-800 dark:text-white"
              ></Column>
              <Column
                header="Remove"
                body={(rowData) => (
                  <button
                    onClick={() => removePayloadItem(rowData.sl)}
                    className="text-red-500 hover:text-red-700"
                  >
                    X
                  </button>
                )}
                className="w-10 border text-center dark:border-gray-500 dark:text-white"
              />
            </DataTable>

            <div className="flex justify-end">
              <Button
                text="SAVE"
                onClick={handleCreate}
                className="rounded bg-blue-500 px-6 py-1.5 text-white hover:bg-blue-600"
                disabled={loading}
              />
            </div>
          </div>
          <div className="w-full rounded-lg border border-gray-400 p-3 py-5 shadow-xl dark:border-blue-500 lg:w-[25%]">
            <h5 className="">History</h5>
            <ol className="relative mt-6 h-[calc(100vh-100px)] overflow-y-auto border-s border-gray-300 dark:border-gray-700">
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
      </Card>
    </>
  );
};

export default PaymentPayableForm;
