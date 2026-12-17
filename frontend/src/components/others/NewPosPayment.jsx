// [1] Import dependencies
import React, { useState, useEffect, useMemo } from "react";
import { InputText } from "primereact/inputtext";
import { InputTextarea } from "primereact/inputtextarea";
import { DataTable } from "primereact/datatable";
import { Column } from "primereact/column";
import { toast } from "react-toastify";
import PaymentReceiveInfoService from "@/services/PaymentReceiveInfoService";
import SalesOrderService from "@/services/SalesOrderService";
import BankListService from "@/services/BankListService";
import { useNavigate } from "react-router-dom";
import { todayDate } from "@/utils/dateOnly";

// [10] Begin NewPosPayment component definition
const NewPosPayment = ({
  // Data passed from parent: Sales Order header & summary info.
  data = {
    bookingId: "", // May be null or empty.
    saleCategoryId: "",
    dealerId: "",
    salesPointId: "",
    saleType: "",
    salesPerson: "",
    transportType: "",
    outTransportInfo: {
      driverName: "",
      driverPhone: "",
      address: "",
      deliveryAddress: "",
    },
    sales_details: [],
    current_bal: 0,
    products: [],
    sales_person: "N/A",
    gross_total: 0,
    discountInfo: { discountType: "", discount: 0, flatDiscount: 0, vat: 0 },
    dealerName: "",
    selectedCategoryId: "",
    selectedCategoryName: "",
    invoiceDate: todayDate(),
    pOverRideBy: "No",
  },
}) => {
  // [22] Setup navigate hook
  const navigate = useNavigate();

  // [24] Internal state for dynamic fields (controlled by UI)
  const [dueAmount, setDueAmount] = useState(0);
  const [totalAmount, setTotalAmount] = useState(0);
  // We always use parent's invoiceDate so no local invoiceDate input.
  const [dueDate, setDueDate] = useState(""); // Next Due Date input (local)
  const [invoiceNote, setInvoiceNote] = useState(""); // for Invoice Note

  // [30] Additional UI state
  const [salesDate, setSalesDate] = useState(null);
  const [cashPaid, setCashPaid] = useState(0);

  // [34] Payment section and voucher state
  const [voucherNo, setVoucher] = useState("PRI25020018");
  const [paymentTypeDropdownOptions, setPaymentTypeDropdownOptions] = useState([]);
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
  const [paymentMode, setPaymentMode] = useState("");
  useEffect(() => {
    console.log("Global paymentMode changed:", paymentMode);
  }, [paymentMode]);

  // [44] Payment Sections state
  const [paymentSections, setPaymentSections] = useState([
    {
      paymentMode: "",
      paymentType: null,
      mobileAccountType: null,
      trxId: "",
      checkNo: "",
      checkDate: "",
      ref: "",
      paymentNote: "",
      amount: 0,
    },
  ]);
  const removePaymentSection = (index) => {
    setPaymentSections((prev) => prev.filter((_, i) => i !== index));
  };
  const handleAddPaymentSection = () => {
    setPaymentSections((prev) => [
      ...prev,
      {
        paymentMode: "",
        paymentType: null,
        mobileAccountType: null,
        trxId: "",
        checkNo: "",
        checkDate: "",
        ref: "",
        paymentNote: "",
        amount: 0,
      },
    ]);
  };

  // [56] Handler to update payment section field
  const handlePaymentSectionChange = (index, field, value) => {
    if (field === "amount") {
      let numValue = parseFloat(value) || 0;
      const otherSum = paymentSections.reduce(
        (acc, sec, i) => (i === index ? acc : acc + parseFloat(sec.amount || 0)),
        0
      );
      const available = parseFloat(data.gross_total || 0) - (parseFloat(cashPaid) + otherSum);
      if (numValue > available) {
        numValue = available;
      }
      value = numValue;
    }
    setPaymentSections((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      console.log(`Updated paymentSections at index ${index}:`, updated[index]);
      return updated;
    });
  };

  // [70] Fetch Payment Type Options using BankListService
  useEffect(() => {
    const fetchBankListForPaymentType = async () => {
      try {
        console.log("Fetching bank list for payment types...");
        const bankData = await new BankListService().getBankList();
        console.log("Raw bankData:", bankData);
        if (!bankData || bankData.length === 0) {
          console.log("No bank data found.");
          setPaymentTypeDropdownOptions([]);
          return;
        }
        let lists = bankData;
        if (typeof lists[0].isMobileBanking === "undefined") {
          console.log("Bank objects have no isMobileBanking property. Using full bank list.");
        } else {
          if (paymentMode === "Mobile Banking") {
            lists = lists.filter((bank) => bank.isMobileBanking === "Yes");
            console.log("Filtered for Mobile Banking:", lists);
          } else if (paymentMode === "Cash") {
            lists = lists.filter((bank) => bank.isCash === "Yes");
            console.log("Filtered for Cash:", lists);
          } else if (paymentMode !== "Mobile Banking" && paymentMode !== "Cash") {
            lists = lists.filter((bank) => bank.isMobileBanking === "No");
            console.log("Filtered for non-Mobile/Non-Cash:", lists);
          }
        }
        const listOptions = lists.map((bank) => {
          console.log("Mapping bank:", bank);
          return {
            label: bank.shortName || bank.bankName,
            value: bank.id.toString(),
          };
        });
        console.log("Final Payment Type Options:", listOptions);
        setPaymentTypeDropdownOptions(listOptions);
      } catch (error) {
        console.error("Error fetching bank list for payment types:", error);
        toast.error("Failed to load payment type options.");
      }
    };
    fetchBankListForPaymentType();
  }, [paymentMode]);

  // [100] Helper functions for voucher numbers
  function calculateUpdatedVouNo(voucherNo) {
    const prefix = voucherNo.match(/[^\d]+/)[0];
    const numberPart = parseInt(voucherNo.match(/\d+$/)[0], 10);
    return prefix + (numberPart + 1);
  }
  function calculateMinusUpdatedVouNo(voucherNo) {
    const prefix = voucherNo.match(/[^\d]+/)[0];
    const numberPart = parseInt(voucherNo.match(/\d+$/)[0], 10);
    return prefix + (numberPart - 1);
  }

  // [108] Compute gross total sum from parent's props ("Total Receivable")
  const grossTotalSum = useMemo(() => parseFloat(data.gross_total || 0), [data.gross_total]);

  // [110] Discount calculations from parent's props (for display)
  const discountTypeFromProps = data.discountInfo?.discountType || "";
  const discountValueFromProps = parseFloat(data.discountInfo?.discount || 0);
  const flatDiscountFromProps = parseFloat(data.discountInfo?.flatDiscount || 0);
  const vatFromProps = parseFloat(data.discountInfo?.vat || 0);
  const isPercent = discountTypeFromProps.toLowerCase().includes("percent");
  const computedDiscount = isPercent
    ? grossTotalSum * (discountValueFromProps / 100)
    : discountValueFromProps;
  const totalDiscount = computedDiscount + flatDiscountFromProps;
  const discountRow = useMemo(
    () => ({
      discountType: discountTypeFromProps,
      discount: isPercent
        ? `${discountValueFromProps} (${computedDiscount.toFixed(0)})`
        : discountValueFromProps,
      flatDiscount: flatDiscountFromProps,
      totalDiscount: totalDiscount.toFixed(0),
    }),
    [discountTypeFromProps, isPercent, discountValueFromProps, computedDiscount, flatDiscountFromProps, totalDiscount]
  );

  // [123] Payment amount calculations
  const totalPaid = useMemo(() => {
    const sectionsSum = paymentSections.reduce(
      (acc, sec) => acc + parseFloat(sec.amount || 0),
      0
    );
    return parseFloat(cashPaid || 0) + sectionsSum;
  }, [paymentSections, cashPaid]);
  const [remainingDue, setRemainingDue] = useState(grossTotalSum);
  const [change, setChange] = useState(0);
  useEffect(() => {
    const due = grossTotalSum - totalPaid;
    setRemainingDue(due > 0 ? due : 0);
    setChange(totalPaid > grossTotalSum ? totalPaid - grossTotalSum : 0);
  }, [grossTotalSum, totalPaid]);

  // [131] Build Sales Order payload using parent's props and internal state,
  // including conditional payment status.
  const buildSalesOrderPayload = () => {
    // Compute payment status based on remainingDue vs. total receivable.
    let paymentStatus = "DUE";
    if (remainingDue < grossTotalSum && remainingDue > 0) {
      paymentStatus = "PARTIAL";
    } else if (remainingDue === 0) {
      paymentStatus = "PAID";
    }
    return {
      bookingId: data.bookingId, // may be empty or null
      saleCategoryId: data.saleCategoryId,
      dealerId: data.dealerId,
      salesPointId: data.salesPointId,
      saleType: data.saleType,
      salesPerson: data.salesPerson,
      transportType: data.transportType,
      outTransportInfo: {
        driverName: data.outTransportInfo.driverName,
        driverPhone: data.outTransportInfo.driverPhone,
        address: data.outTransportInfo.address,
        deliveryAddress: data.outTransportInfo.deliveryAddress,
      },
      dueAmount: remainingDue, // from UI "Total Due"
      totalAmount: grossTotalSum, // from parent's "Total Receivable"
      discount: data.discountInfo.discount,
      discountType: data.discountInfo.discountType,
      fDiscount: data.discountInfo.flatDiscount,
      vat: data.discountInfo.vat || 0,
      invoiceDate: data.invoiceDate, // Always use parent's invoiceDate
      dueDate: dueDate || todayDate(), // from local state
      note: invoiceNote,
      pOverRideBy: data.pOverRideBy,
      sales_details: data.sales_details,
      paymentStatus: paymentStatus, // New field for conditional payment status
    };
  };

  // [143] Final Save Handler: Create Sales Order then Payment Receive
  const handleSave = async () => {
    const salesOrderPayload = buildSalesOrderPayload();
    try {
      const orderResponse = await new SalesOrderService().create(salesOrderPayload);
      toast.success("Sales Order created successfully!");
      console.log("Sales Order Response:", orderResponse);

      const { dealerId, dealerName, selectedCategoryId, selectedCategoryName, invoiceDate } = data;
      let currentVoucherNo = voucherNo;
      const paymentPayload = paymentSections.map((section, index) => {
        const updatedVoucherNo = calculateUpdatedVouNo(currentVoucherNo);
        currentVoucherNo = updatedVoucherNo;
        const entryVoucherNo = calculateMinusUpdatedVouNo(updatedVoucherNo);
        return {
          sl: index + 1,
          voucherNo: entryVoucherNo,
          recType: 1,
          receiverId: Number(dealerId),
          companyId: 3,
          chartOfHeadId: 1,
          recDate: invoiceDate,
          invoiceType: 2,
          paymentFor: Number(selectedCategoryId),
          paymentMode: paymentModeMapping[section.paymentMode] || null,
          paymentType: Number(section.paymentType) || 1,
          paymentTypeName:
            paymentTypeDropdownOptions.find(
              (item) => item.value === section.paymentType
            )?.label || "",
          checkNo: ["Pay Order", "Check", "DD", "TT"].includes(section.paymentMode)
            ? section.checkNo
            : "",
          checkDate: ["Pay Order", "Check", "DD", "TT"].includes(section.paymentMode)
            ? section.checkDate
            : "",
          ref: section.ref,
          amount: section.amount,
          totalAmount: section.amount,
          note: section.paymentNote,
          trxId: section.trxId,
          receiverName: dealerName,
          paymentForName: selectedCategoryName,
          receiverTypeName: "Dealer",
          invoiceTypeName: "Without Voucher",
          paymentModeName: section.paymentMode,
        };
      });
      const finalPaymentPayload = { payments: paymentPayload };
      console.log("Final Payment Payload:", finalPaymentPayload);
      toast.success("Payload built. Check the console for details.");

      await new PaymentReceiveInfoService().create(finalPaymentPayload);
      toast.success("Payment Receive added successfully!");
      navigate("/sales-orders");
    } catch (err) {
      console.error("Transaction error:", err);
      toast.error(
        err?.response?.data?.message ||
        err.message ||
        "Failed to complete the transaction!"
      );
    }
  };

  // [205] Table data for products for display
  const tableData = useMemo(() => {
    return data.products.map((item) => ({
      name: item.prod_name || "",
      quantity: item.quantity || 0,
      price: item.price || 0,
      total: item.total || 0,
    }));
  }, [data.products]);
  const productSum = useMemo(() => {
    return tableData.reduce((acc, item) => acc + Number(item.total || 0), 0);
  }, [tableData]);

  // [212] Build summary rows for discount and additional info.
  const summaryRows = [
    { title: "Total Price", value: productSum.toFixed(2), isSummaryTotal: true },
    { title: "VAT (%)", value: vatFromProps },
    { title: "Discount Type", value: discountTypeFromProps },
    { title: "Discount", value: data.discountInfo.discount },
    { title: "Fixed Discount", value: data.discountInfo.flatDiscount },
    { title: "Gross Total", value: grossTotalSum.toFixed(2), isSummaryTotal: true },
  ];
  const combinedTableData = useMemo(() => {
    return [...tableData, ...summaryRows];
  }, [tableData, summaryRows]);

  // [221] Custom body templates for the DataTable columns
  const nameBodyTemplate = (rowData) => {
    if (rowData.title) {
      return rowData.title;
    }
    return rowData.name;
  };
  const quantityBodyTemplate = (rowData) => (rowData.title ? "" : rowData.quantity);
  const priceBodyTemplate = (rowData) => (rowData.title ? "" : rowData.price);
  const totalBodyTemplate = (rowData) => (rowData.title ? rowData.value : rowData.total);

  // [230] Return JSX
  return (
    <div className="flex flex-col lg:flex-row gap-6">
      {/* Left Section: Payment Inputs and Summary Boxes */}
      <div className="w-full lg:w-[55%] flex flex-col gap-4 border-r pr-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-gradient-to-r from-cyan-500 to-blue-500 py-4 rounded-lg flex flex-col items-center gap-2 text-white">
            <h2 className="text-3xl font-bold text-white">{grossTotalSum.toFixed(2)}</h2>
            <p className="text-white">Total Receivable</p>
          </div>
          <div className="bg-gradient-to-r from-cyan-500 to-blue-500 py-4 rounded-lg flex flex-col items-center gap-2 text-white">
            <h2 className="text-3xl font-bold text-white">{totalPaid.toFixed(2)}</h2>
            <p className="text-white">Receive Amount</p>
          </div>
          <div className="bg-gradient-to-r from-cyan-500 to-blue-500 py-4 rounded-lg flex flex-col items-center gap-2 text-white">
            <h2 className="text-3xl font-bold text-white">{remainingDue.toFixed(2)}</h2>
            <p className="text-white">Total Due</p>
          </div>
          <div className="bg-gradient-to-r from-cyan-500 to-blue-500 py-4 rounded-lg flex flex-col items-center gap-2 text-white">
            <h2 className="text-3xl font-bold text-white">{change.toFixed(2)}</h2>
            <p className="text-white">Change</p>
          </div>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 py-4 border-y border-gray-300">
          <div>
            <p className="mb-2">Balance ({data.current_bal})</p>
            <InputText
              type="text"
              className="border border-gray-400 px-2 py-1 focus:ring-1 ring-gray-400 cursor-not-allowed w-full text-center"
              disabled
              value="0"
            />
          </div>
          {/* <div>
            <p className="mb-2">Sales Date</p>
            <InputText
              type="date"
              className="border border-gray-300 px-2 py-1 focus:ring-1 ring-gray-400 w-full text-center"
              value={salesDate || ""}
              onChange={(e) => setSalesDate(e.target.value)}
            />
          </div> */}
          <div>
            <p className="mb-2">Next Due Date</p>
            <InputText
              type="date"
              className="border border-gray-300 px-2 py-1 focus:ring-1 ring-gray-400 w-full text-center"
              defaultValue=""
              onChange={(e) => setDueDate(e.target.value)}
            />
          </div>
        </div>
        {paymentSections.map((payment, index) => (
          <div key={index} className="border-b border-gray-300 pb-4 mb-4">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-semibold mb-2">Payment Section {index + 1}</h3>
              {paymentSections.length > 1 && (
                <button
                  onClick={() => removePaymentSection(index)}
                  className="bg-red-500 text-white text-xs px-2 py-1 rounded"
                >
                  Remove Section
                </button>
              )}
            </div>
            <div className="mb-4">
              <div className="flex-1 min-w-[200px]">
                <label className="form-label">Payment Mode</label>
                <select
                  className="border border-gray-300 px-2 py-1 focus:ring-1 ring-gray-400 w-full"
                  value={payment.paymentMode || ""}
                  onChange={(e) => {
                    const selected = e.target.value;
                    console.log(`Section ${index} selected payment mode:`, selected);
                    handlePaymentSectionChange(index, "paymentMode", selected);
                    if (selected === "Cash") {
                      handlePaymentSectionChange(index, "checkNo", "");
                      handlePaymentSectionChange(index, "checkDate", "");
                      handlePaymentSectionChange(index, "trxId", "");
                    } else if (["Online Banking", "Online Transfer", "Mobile Banking"].includes(selected)) {
                      handlePaymentSectionChange(index, "checkNo", "");
                      handlePaymentSectionChange(index, "checkDate", "");
                    } else if (["Pay Order", "Check", "DD", "TT"].includes(selected)) {
                      handlePaymentSectionChange(index, "trxId", "");
                    }
                    handlePaymentSectionChange(index, "paymentType", null);
                  }}
                >
                  <option value="">Select Payment Mode</option>
                  <option value="Cash">Cash</option>
                  <option value="Online Banking">Online Banking</option>
                  <option value="Online Transfer">Online Transfer</option>
                  <option value="Mobile Banking">Mobile Banking</option>
                  <option value="Pay Order">Pay Order</option>
                  <option value="Check">Check</option>
                  <option value="DD">DD</option>
                  <option value="TT">TT</option>
                </select>
              </div>
              {payment.paymentMode && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 p-3 border border-gray-300 rounded mt-2">
                  {payment.paymentMode === "Cash" && (
                    <>
                      <div>
                        <label className="form-label">Ref</label>
                        <InputText
                          type="text"
                          placeholder="Ref"
                          className="border px-2 py-1 w-full"
                          value={payment.ref || ""}
                          onChange={(e) => handlePaymentSectionChange(index, "ref", e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="form-label">Amount</label>
                        <InputText
                          type="number"
                          placeholder="Amount"
                          className="border px-2 py-1 w-full"
                          value={payment.amount || 0}
                          onChange={(e) => handlePaymentSectionChange(index, "amount", e.target.value)}
                        />
                      </div>
                    </>
                  )}
                  {payment.paymentMode === "Check" && (
                    <>
                      <div>
                        <label className="form-label">Check No</label>
                        <InputText
                          type="text"
                          placeholder="Check No"
                          className="border px-2 py-1 w-full"
                          value={payment.checkNo || ""}
                          onChange={(e) => handlePaymentSectionChange(index, "checkNo", e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="form-label">Check Date</label>
                        <InputText
                          type="date"
                          placeholder="Check Date"
                          className="border px-2 py-1 w-full"
                          value={payment.checkDate || ""}
                          onChange={(e) => handlePaymentSectionChange(index, "checkDate", e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="form-label">Ref</label>
                        <InputText
                          type="text"
                          placeholder="Ref"
                          className="border px-2 py-1 w-full"
                          value={payment.ref || ""}
                          onChange={(e) => handlePaymentSectionChange(index, "ref", e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="form-label">Amount</label>
                        <InputText
                          type="number"
                          placeholder="Amount"
                          className="border px-2 py-1 w-full"
                          value={payment.amount || 0}
                          onChange={(e) => handlePaymentSectionChange(index, "amount", e.target.value)}
                        />
                      </div>
                    </>
                  )}
                  {["Online Banking", "Online Transfer", "Mobile Banking", "Pay Order", "DD", "TT"].includes(payment.paymentMode) && (
                    <>
                      <div>
                        <label className="form-label">Transaction Id</label>
                        <InputText
                          type="text"
                          placeholder="Transaction Id"
                          className="border px-2 py-1 w-full"
                          value={payment.trxId || ""}
                          onChange={(e) => handlePaymentSectionChange(index, "trxId", e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="form-label">Ref</label>
                        <InputText
                          type="text"
                          placeholder="Ref"
                          className="border px-2 py-1 w-full"
                          value={payment.ref || ""}
                          onChange={(e) => handlePaymentSectionChange(index, "ref", e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="form-label">Amount</label>
                        <InputText
                          type="number"
                          placeholder="Amount"
                          className="border px-2 py-1 w-full"
                          value={payment.amount || 0}
                          onChange={(e) => handlePaymentSectionChange(index, "amount", e.target.value)}
                        />
                      </div>
                    </>
                  )}
                </div>
              )}
              <div className="flex-1 min-w-[200px]">
                <label className="form-label">Payment Type</label>
                <select
                  value={payment.paymentType || ""}
                  onChange={(e) => handlePaymentSectionChange(index, "paymentType", e.target.value)}
                  disabled={!payment.paymentMode}
                >
                  <option value="">Select Payment Type</option>
                  {paymentTypeDropdownOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="form-label">Note</label>
                <InputText
                  type="text"
                  placeholder="Payment note..."
                  className="border px-2 py-1 w-full"
                  value={payment.paymentNote}
                  onChange={(e) => handlePaymentSectionChange(index, "paymentNote", e.target.value)}
                />
              </div>
            </div>
          </div>
        ))}
        <button
          onClick={handleAddPaymentSection}
          className="bg-green-500 text-white py-2 px-3 rounded mb-4 w-fit"
        >
          + Add More Payment Section
        </button>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <p className="mb-2">Sales Person</p>
            <InputText
              type="text"
              className="border px-2 py-1 focus:ring-1 ring-gray-400 w-full cursor-not-allowed"
              readOnly
              value={data.sales_person}
            />
          </div>
          <div>
            <p className="mb-2">Invoice Note</p>
            <InputTextarea
              className="border px-2 py-1 w-full focus:ring-1 ring-gray-300"
              placeholder="Note..."
              value={invoiceNote}
              onChange={(e) => setInvoiceNote(e.target.value)}
              rows={3}
              cols={30}
            />
          </div>
        </div>
        <div className="mt-6 flex justify-center">
          <button
            onClick={handleSave}
            className="bg-blue-500 text-white py-2 px-6 rounded hover:bg-blue-600"
          >
            Save
          </button>
        </div>
      </div>
      {/* Right Section: Combined Products and Summary Table */}
      <div className="w-full lg:w-[45%]">
        <div className="flex flex-col items-center gap-1 mb-4">
          <p className="text-xl font-semibold">Sales Details</p>
          <p className="text-lg font-medium">People's Poultry and Hatchery Limited</p>
          <p className="text-xs font-medium">{data.invoiceDate}</p>
          <p className="text-sm font-semibold">Sales Receipt</p>
          <p className="text-sm font-semibold">
            Sold To: <span>{data.dealerName}</span>
          </p>
        </div>
        <DataTable
          value={combinedTableData}
          header={<div className="text-center font-bold text-lg">Product Details & Summary</div>}
          showGridlines
          tableStyle={{ minWidth: "50rem" }}
          size="small"
          className="border dark:border-gray-500"
          rowClassName={(rowData) =>
            rowData.isSummaryTotal ? "bg-gray-300 font-bold" : ""
          }
        >
          <Column
            field="name"
            header="Name / Title"
            body={nameBodyTemplate}
            headerClassName="dark:bg-transparent dark:text-white"
            className="border dark:border-gray-500 dark:text-white dark:bg-secondary-800"
          />
          <Column
            field="quantity"
            header="QTY"
            body={(rowData) => (rowData.title ? "" : rowData.quantity)}
            headerClassName="dark:bg-transparent dark:text-white"
            className="border dark:border-gray-500 dark:text-white dark:bg-secondary-800"
          />
          <Column
            field="price"
            header="Price"
            body={(rowData) => (rowData.title ? "" : rowData.price)}
            headerClassName="dark:bg-transparent dark:text-white"
            className="border dark:border-gray-500 dark:text-white dark:bg-secondary-800"
          />
          <Column
            field="total"
            header="Total / Value"
            body={(rowData) => (rowData.title ? rowData.value : rowData.total)}
            headerClassName="dark:bg-transparent dark:text-white"
            className="border dark:border-gray-500 dark:text-white dark:bg-secondary-800"
          />
        </DataTable>
      </div>
    </div>
  );
};

export default NewPosPayment;
