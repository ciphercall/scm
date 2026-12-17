import { useState, useEffect } from "react";
import useReceivePaymentValidation from "./useReceivePaymentValidation.js";
import {
  InputField,
  TextareaField,
  LabelField,
  SelectField,
} from "@/components/ui/FromField.jsx";
import clsx from "clsx";
import CompanyService from "@/services/CompanyService.js";
import DealerService from "@/services/DealerService.js";
import BankListService from "@/services/BankListService.js";
import EmployeeService from "@/services/EmployeeService.js";
import PaymentTypeService from "@/services/PaymentTypeService.js";
import PaymentReceiveInfoService from "@/services/PaymentReceiveInfoService.js";
import useGenerateDealerBalance from "@/hooks/useGenerateDealerBalance.js";
import { toast } from "react-toastify";
import { todayDate } from "@/utils/dateOnly";
// import Select from "@/components/ui/Select.jsx";

const ReceivePaymentForm = ({ onClose }) => {
  const { errors, isValid, validateForm } = useReceivePaymentValidation();
  const today = todayDate(); // YYYY-MM-DD

  const [formData, setFormData] = useState({
    voucherNo: "",
    recType: "",
    receiverTypeName: "",
    companyId: "",
    recDate: today,
    invoiceType: "",
    invoiceTypeName: "",
    paymentType: "",
    receivedTo: "",
    receivedToName: "",
    receiver: "",
    receiverOption: null,
    paymentModeId: "",
    paymentMode: "",
    paymentTypeOption: null,
    amount: "",
    checkNo: "",
    checkDate: "",
    trxId: "",
    ref: "",
    note: "",
  });

  const [companies, setCompanies] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [dealers, setDealers] = useState([]);
  const [eggDealers, setEggDealears] = useState([]);
  const [feedDealers, setFeedDealers] = useState([]);
  const [bankLists, setBankLists] = useState([]);
  const [paymentForOptions, setPaymentForOptions] = useState([]);
  const [receiverOptions, setReceiverOptions] = useState([]);
  const [paymentTypeOptions, setPaymentTypeOptions] = useState([]);
  const [vNo, setVNo] = useState("");
  const [loading, setLoading] = useState(false);

  // generate dealer balance
  const { dealerBalance, loadingBalance, fetchDealerBalance } =
    useGenerateDealerBalance();

  useEffect(() => {
    getSupplements();
  }, []);

  async function getSupplements() {
    try {
      const comData = await new CompanyService().getSelector();
      const dealerData = await new DealerService().getDealList();
      const eggDealerData = await new DealerService().getEggDealList();
      const feedDealerData = await new DealerService().getFeedDealList();
      const salesPersonData = await new EmployeeService().getSalesEmpList();
      const data = await new BankListService().getAll();
      const paymentType = await new PaymentTypeService().getAll();

      const paymentForOptions = paymentType?.map((item) => ({
        label: item?.name,
        value: item?.id,
      }));
      setPaymentForOptions(paymentForOptions);

      setBankLists(data);

      const coms = comData?.map((com) => ({
        label: com?.nameEn,
        value: com?.id,
      }));

      const deals = dealerData?.map((del) => ({
        label: `${del?.tradeName} (${del?.dealerCode})`,
        value: del?.id,
      }));

      const eggDeals = eggDealerData?.map((del) => ({
        label: `${del?.tradeName} (${del?.dealerCode})`,
        value: del?.id,
      }));

      const feedDeals = feedDealerData?.map((del) => ({
        label: `${del?.tradeName} (${del?.dealerCode})`,
        value: del?.id,
      }));

      const salesPersons = salesPersonData?.map((ban) => ({
        label: ban?.employeeName,
        value: ban?.employeeId,
      }));

      setCompanies(coms);
      setEmployees(salesPersons);
      setDealers(deals);
      setEggDealears(eggDeals);
      setFeedDealers(feedDeals);
    } catch (err) {
      console.log(err);
    }
  }

  // Example usage: getReceiverList({ dealers: true, employees: true, bankLists: true });
  useEffect(() => {
    // run default fetch (optional)
    getReceiverList({ dealers: true, employees: true });
  }, []);

  async function getReceiverList({ employees = false, dealers = false }) {
    try {
      if (dealers) {
        const dealerData = await new DealerService().getDealList();
        const deals = dealerData?.map((del) => ({
          label: `${del?.tradeName} (${del?.dealerCode})`,
          value: del?.id,
        }));
        setDealers(deals);
      }

      if (employees) {
        const salesPersonData = await new EmployeeService().getSalesEmpList();
        const salesPersons = salesPersonData?.map((emp) => ({
          label: emp?.employeeName,
          value: emp?.employeeId,
        }));
        setEmployees(salesPersons);
      }
    } catch (err) {
      console.log("Error fetching receiver list:", err);
    }
  }

  const getInputClassName = (fieldName) =>
    errors[fieldName]
      ? "border-red-500 focus:border-red-500 focus:ring-red-200"
      : "";

  const getSelectClassName = (fieldName) =>
    errors[fieldName] ? "border-red-500" : "";

  // New handleCreate function
  const handleCreate = async () => {
    if (validateForm(formData)) {
      setLoading(true);

      const updatedPayloadData = [
        {
          sl: 1,
          voucherNo: formData.voucherNo,
          recType: formData.recType, // 1 = dealer, 2 = employee, 3 = vendor
          companyId: formData.companyId,
          recDate: formData.recDate,
          invoiceType: formData.invoiceType,
          paymentType: formData.paymentType, // selected bank id (if bank-related)
          receiverId: formData.receiver, // dealer/employee/vendor id
          chartOfHeadId: 1, // fixed for now
          paymentFor: formData.receivedTo, // payment for id
          paymentMode: formData.paymentModeId, // Cash, Check, DD, etc.
          checkNo: formData?.checkNo,
          checkDate: formData?.checkDate,
          ref: formData?.ref,
          amount: parseFloat(formData.amount) || 0,
          trxId: formData?.trxId,
          note: formData?.note,

          // Optional extras for backend mapping
          receiverTypeName: formData?.receiverTypeName,
          receiverName: formData.receiverOption?.label || "",
          invoiceTypeName: formData.invoiceTypeName || "",
          paymentForName: formData.receivedToName || "",
          paymentModeName: formData.paymentMode || "",
          paymentTypeName: formData.paymentTypeOption?.label || "",
        },
      ];
      const payload = { payments: updatedPayloadData };

      try {
        const response = await new PaymentReceiveInfoService().create(payload);
        console.log("API Response:", response);
        setLoading(false);
        toast.success("Payment Receive added successfully!");
        handleReset();
        onClose();
      } catch (err) {
        console.error("API Error:", err);
        toast.error("Failed to add Payment Receive");
        setLoading(false);
      }
    } else {
      const firstErrorField = Object.keys(errors)[0];
      const element = document.querySelector(
        `[data-field="${firstErrorField}"]`,
      );
      if (element) {
        element.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }
  };

  // Inside your component
  useEffect(() => {
    const fetchVoucherNo = async () => {
      try {
        const nextVouNo =
          await new PaymentReceiveInfoService().autoGenerateNextVouNo();
        setFormData((prev) => ({
          ...prev,
          voucherNo: nextVouNo, // set the voucher number here
        }));
        setVNo(nextVouNo);
      } catch (err) {
        console.log("Error generating voucher no:", err);
      }
    };

    fetchVoucherNo();
  }, []);

  // Handle receiver type change and fetch data based on selected receiver type
  const handleReceiverTypeChange = async (selected) => {
    setFormData((prev) => ({
      ...prev,
      recType: selected?.value || "",
      receiverTypeName: selected?.label || "",
      receiver: "",
      receiverOption: null,
      invoiceType: "",
    }));

    // Fetch data depending on selected receiver type
    if (selected?.value === 1) {
      // Dealer
      await getReceiverList({ dealers: true });
      setReceiverOptions(dealers);
    } else if (selected?.value === 2) {
      // Employee
      await getReceiverList({ employees: true });
      setReceiverOptions(employees);
    } else {
      setReceiverOptions([]);
    }
  };

  const handleCompanyChange = (selected) => {
    setFormData((prev) => ({
      ...prev,
      companyId: selected?.value || "",
    }));
  };

  // Handle payment for change
  const handlePaymentForChange = (selected) => {
    setFormData((prev) => ({
      ...prev,
      receivedTo: selected?.value || "",
      receivedToName: selected?.label || "",
    }));
  };

  const handleInvoiceTypeChange = (selected) => {
    setFormData((prev) => ({
      ...prev,
      invoiceType: selected?.value || "",
      invoiceTypeName: selected?.label || "",
    }));
  };

  // Handle payment mode change and fetch bank list
  const handlePaymentModeChange = async (selected) => {
    setFormData((prev) => ({
      ...prev,
      paymentMode: selected?.value || "",
      paymentModeId: selected?.id || "",
      paymentType: "",
      paymentTypeOption: null,
      checkNo: "",
      checkDate: "",
      trxId: "",
    }));

    if (selected) {
      try {
        let options = [];

        // Only show bank list for relevant payment modes
        if (
          [
            "Check",
            "DD",
            "TT",
            "Online Banking",
            "Online Transfer",
            "Mobile Banking",
            "Pay Order",
          ].includes(selected.value)
        ) {
          const bankData = await new BankListService().getAll();
          options = bankData?.map((bank) => ({
            label: bank?.partyName || bank?.shortName,
            value: bank?.id,
          }));
        }

        setPaymentTypeOptions(options);
      } catch (err) {
        console.log("Error fetching bank list:", err);
        setPaymentTypeOptions([]);
      }
    } else {
      setPaymentTypeOptions([]);
    }
  };

  const handlePaymentTypeChange = (selected) => {
    setFormData((prev) => ({
      ...prev,
      paymentTypeOption: selected,
      paymentType: selected?.value || "",
    }));
  };

  const handleReceiverChange = (selected) => {
    if (formData?.recType === 1) {
      fetchDealerBalance(selected?.value);
    }
    setFormData((prev) => ({
      ...prev,
      receiverOption: selected,
      receiver: selected?.value || "",
    }));
  };

  // handle reset
  const handleReset = () => {
    setFormData({
      voucherNo: vNo,
      recType: "",
      receiverTypeName: "",
      companyId: "",
      recDate: today,
      invoiceType: "",
      invoiceTypeName: "",
      paymentType: "",
      receivedTo: "",
      receivedToName: "",
      receiver: "",
      receiverOption: null,
      paymentModeId: "",
      paymentMode: "",
      paymentTypeOption: null,
      amount: "",
      checkNo: "",
      checkDate: "",
      trxId: "",
      ref: "",
      note: "",
    });
  };

  return (
    <div className="flex w-full flex-col gap-1">
      <div className="flex flex-col gap-4 rounded-lg border border-gray-400 p-5 dark:border-blue-500">
        <h1 className="text-2xl font-bold">Create Payment Receive</h1>

        {/* First Row */}
        <div className="grid grid-cols-2 gap-4">
          <div data-field="voucherNo">
            <LabelField htmlFor="voucherNo">Voucher No</LabelField>
            <InputField
              type="text"
              value={formData.voucherNo}
              disabled
              placeholder="Voucher No"
              className={getInputClassName("voucherNo")}
            />
          </div>

          <div data-field="recDate">
            <LabelField htmlFor="recDate">Voucher Date *</LabelField>
            <InputField
              type="date"
              value={formData.recDate}
              onChange={(e) =>
                setFormData({ ...formData, recDate: e.target.value })
              }
              className={getInputClassName("recDate")}
            />
            {errors.recDate && (
              <p className="mt-1 text-xs text-red-500">{errors.recDate}</p>
            )}
          </div>

          <div data-field="companyId">
            <LabelField htmlFor="companyId">Company *</LabelField>
            <SelectField
              options={companies}
              value={companies.find((opt) => opt.value === formData.companyId)}
              onChange={handleCompanyChange}
              placeholder="Select Company Name"
              className={getSelectClassName("companyId")}
            />
            {errors.companyId && (
              <p className="mt-1 text-xs text-red-500">{errors.companyId}</p>
            )}
          </div>

          <div data-field="receivedTo">
            <LabelField htmlFor="receivedTo">Payment For *</LabelField>
            <SelectField
              options={paymentForOptions}
              value={paymentForOptions.find(
                (opt) => opt.value === formData.receivedTo,
              )}
              onChange={handlePaymentForChange}
              placeholder="Select Payment For"
              className={getSelectClassName("receivedTo")}
            />
            {errors.receivedTo && (
              <p className="mt-1 text-xs text-red-500">{errors.receivedTo}</p>
            )}
          </div>
        </div>

        {/* Second Row */}
        <div className="flex w-full flex-wrap items-start gap-6">
          <div className="flex-1" data-field="recType">
            <LabelField htmlFor="recType">Payment Receiver Type *</LabelField>
            <SelectField
              options={[
                { label: "Receive From Dealer", value: 1 },
                { label: "Receive From Employee", value: 2 },
                { label: "Receive From Vendor", value: 3 },
              ]}
              value={[
                { label: "Receive From Dealer", value: 1 },
                { label: "Receive From Employee", value: 2 },
                { label: "Receive From Vendor", value: 3 },
              ].find((opt) => opt.value === formData.recType)}
              onChange={handleReceiverTypeChange}
              placeholder="Select Receiver Type"
              className={getSelectClassName("recType")}
            />
            {errors.recType && (
              <p className="mt-1 text-xs text-red-500">{errors.recType}</p>
            )}
          </div>

          <div className="flex-1" data-field="receiver">
            <div className="flex justify-between">
              <LabelField htmlFor="receiver">Select Receiver *</LabelField>
              {formData?.recType === 1 && (
                <div className="flex gap-2">
                  <p
                    className={clsx(
                      dealerBalance?.current_balance < 0
                        ? "text-red-500"
                        : "text-green-500",
                    )}
                  >
                    F: {dealerBalance?.current_balance || 0}
                  </p>
                  <p
                    className={clsx(
                      dealerBalance?.chicksCurrentBalance < 0
                        ? "text-red-500"
                        : "text-green-500",
                    )}
                  >
                    C: {dealerBalance?.chicksCurrentBalance || 0}
                  </p>
                </div>
              )}
            </div>
            <SelectField
              options={receiverOptions}
              value={formData.receiverOption}
              onChange={handleReceiverChange}
              placeholder="Select Receiver"
              className={getSelectClassName("receiver")}
            />
            {errors.receiver && (
              <p className="mt-1 text-xs text-red-500">{errors.receiver}</p>
            )}
          </div>

          {/*<div className="flex-grow-0">*/}
          {/*  <p className="mb-3 text-sm font-medium text-gray-700 dark:text-gray-100">*/}
          {/*    Balance*/}
          {/*  </p>*/}
          {/*  {formData.receivedTo === 5 ? (*/}
          {/*    <p*/}
          {/*      className={`font-bold ${*/}
          {/*        feedBalance?.toString().startsWith("-")*/}
          {/*          ? "text-red-500"*/}
          {/*          : "text-green-500"*/}
          {/*      }`}*/}
          {/*    >*/}
          {/*      ৳ {feedBalance || 0}*/}
          {/*    </p>*/}
          {/*  ) : (*/}
          {/*    <>*/}
          {/*      <p*/}
          {/*        className={`font-bold ${*/}
          {/*          chicksBalance?.toString().startsWith("-")*/}
          {/*            ? "text-red-500"*/}
          {/*            : "text-green-500"*/}
          {/*        }`}*/}
          {/*      >*/}
          {/*        C: ৳ {chicksBalance || 0}*/}
          {/*      </p>*/}
          {/*      <p*/}
          {/*        className={`font-bold ${*/}
          {/*          feedBalance?.toString().startsWith("-")*/}
          {/*            ? "text-orange-500"*/}
          {/*            : "text-blue-500"*/}
          {/*        }`}*/}
          {/*      >*/}
          {/*        F: ৳ {feedBalance || 0}*/}
          {/*      </p>*/}
          {/*    </>*/}
          {/*  )}*/}
          {/*</div>*/}
        </div>

        {/* Third Row */}
        <div className="flex w-full flex-wrap items-start gap-6">
          <div className="min-w-[200px] flex-1" data-field="invoiceType">
            <LabelField htmlFor="invoiceType">Invoice Type</LabelField>
            <SelectField
              options={[
                { label: "Invoice With Voucher", value: 1 },
                { label: "Invoice Without Voucher", value: 2 },
              ]}
              value={[
                { label: "Invoice With Voucher", value: 1 },
                { label: "Invoice Without Voucher", value: 2 },
              ].find((opt) => opt.value === formData.invoiceType)}
              onChange={handleInvoiceTypeChange}
              placeholder="Select Invoice Type"
              isDisabled={
                formData.recType === 2 ||
                !formData.recType ||
                !formData.receiver
              }
            />
            {errors.invoiceType && (
              <p className="mt-1 text-xs text-red-500">{errors.invoiceType}</p>
            )}
          </div>

          <div className="min-w-[200px] flex-1" data-field="paymentMode">
            <LabelField htmlFor="paymentMode">Payment Mode *</LabelField>
            <SelectField
              options={[
                { label: "Cash", value: "Cash", id: 1 },
                { label: "Online Banking", value: "Online Banking", id: 2 },
                { label: "Online Transfer", value: "Online Transfer", id: 3 },
                { label: "Mobile Banking", value: "Mobile Banking", id: 4 },
                { label: "Pay Order", value: "Pay Order", id: 5 },
                { label: "Check", value: "Check", id: 6 },
                { label: "DD", value: "DD", id: 7 },
                { label: "TT", value: "TT", id: 8 },
              ]}
              value={[
                { label: "Cash", value: "Cash", id: 1 },
                { label: "Online Banking", value: "Online Banking", id: 2 },
                { label: "Online Transfer", value: "Online Transfer", id: 3 },
                { label: "Mobile Banking", value: "Mobile Banking", id: 4 },
                { label: "Pay Order", value: "Pay Order", id: 5 },
                { label: "Check", value: "Check", id: 6 },
                { label: "DD", value: "DD", id: 7 },
                { label: "TT", value: "TT", id: 8 },
              ].find((opt) => opt.value === formData.paymentMode)}
              onChange={handlePaymentModeChange}
              placeholder="Select Payment Mode"
              className={getSelectClassName("paymentMode")}
            />
            {errors.paymentMode && (
              <p className="mt-1 text-xs text-red-500">{errors.paymentMode}</p>
            )}
          </div>

          {formData.paymentMode && (
            <div className="min-w-[200px] flex-1" data-field="paymentType">
              <div className="flex justify-between">
                <LabelField htmlFor="paymentType">Payment Type</LabelField>
                <p>Balance: 0 ৳</p>
              </div>
              <SelectField
                options={paymentTypeOptions}
                value={formData.paymentTypeOption}
                onChange={handlePaymentTypeChange}
                placeholder="Select Payment Type"
                className={getSelectClassName("paymentType")}
              />
              {errors.paymentType && (
                <p className="mt-1 text-xs text-red-500">
                  {errors.paymentType}
                </p>
              )}
            </div>
          )}

          {/*<div className="flex-grow-0">*/}
          {/*  <p className="mb-3 text-sm font-medium text-gray-700 dark:text-gray-100">*/}
          {/*    Balance*/}
          {/*  </p>*/}
          {/*  <p className="text-lg font-semibold">৳ 0</p>*/}
          {/*</div>*/}
        </div>

        {/* Payment Mode Specific Fields */}
        {formData.paymentMode && (
          <div className="grid grid-cols-1 gap-6 rounded border border-gray-300 p-3 sm:grid-cols-2 lg:grid-cols-4">
            {/* Cash */}
            {formData.paymentMode === "Cash" && (
              <>
                <div data-field="ref">
                  <LabelField htmlFor="ref">Ref</LabelField>
                  <InputField
                    type="text"
                    placeholder="Ref"
                    value={formData.ref}
                    onChange={(e) =>
                      setFormData({ ...formData, ref: e.target.value })
                    }
                    className={getInputClassName("ref")}
                  />
                </div>
                <div data-field="amount">
                  <LabelField htmlFor="amount">Amount *</LabelField>
                  <InputField
                    type="number"
                    placeholder="Amount"
                    value={formData.amount}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        amount: Number(e.target.value),
                      })
                    }
                    className={getInputClassName("amount")}
                  />
                  {errors.amount && (
                    <p className="mt-1 text-xs text-red-500">{errors.amount}</p>
                  )}
                </div>
              </>
            )}

            {/* Check */}
            {formData.paymentMode === "Check" && (
              <>
                <div data-field="checkNo">
                  <LabelField htmlFor="checkNo">Check No *</LabelField>
                  <InputField
                    type="text"
                    placeholder="Check No"
                    value={formData.checkNo}
                    onChange={(e) =>
                      setFormData({ ...formData, checkNo: e.target.value })
                    }
                    className={getInputClassName("checkNo")}
                  />
                  {errors.checkNo && (
                    <p className="mt-1 text-xs text-red-500">
                      {errors.checkNo}
                    </p>
                  )}
                </div>
                <div data-field="checkDate">
                  <LabelField htmlFor="checkDate">Check Date *</LabelField>
                  <InputField
                    type="date"
                    placeholder="Check Date"
                    value={formData.checkDate}
                    onChange={(e) =>
                      setFormData({ ...formData, checkDate: e.target.value })
                    }
                    className={getInputClassName("checkDate")}
                  />
                  {errors.checkDate && (
                    <p className="mt-1 text-xs text-red-500">
                      {errors.checkDate}
                    </p>
                  )}
                </div>
                <div data-field="ref">
                  <LabelField htmlFor="ref">Ref</LabelField>
                  <InputField
                    type="text"
                    placeholder="Ref"
                    value={formData.ref}
                    onChange={(e) =>
                      setFormData({ ...formData, ref: e.target.value })
                    }
                    className={getInputClassName("ref")}
                  />
                </div>
                <div data-field="amount">
                  <LabelField htmlFor="amount">Amount *</LabelField>
                  <InputField
                    type="number"
                    placeholder="Amount"
                    value={formData.amount}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        amount: Number(e.target.value),
                      })
                    }
                    className={getInputClassName("amount")}
                  />
                  {errors.amount && (
                    <p className="mt-1 text-xs text-red-500">{errors.amount}</p>
                  )}
                </div>
              </>
            )}

            {/* Online Payments */}
            {[
              "Online Banking",
              "Online Transfer",
              "Mobile Banking",
              "Pay Order",
              "DD",
              "TT",
            ].includes(formData.paymentMode) && (
              <>
                <div data-field="trxId">
                  <LabelField htmlFor="trxId">Transaction ID *</LabelField>
                  <InputField
                    type="text"
                    placeholder="Transaction Id"
                    value={formData.trxId}
                    onChange={(e) =>
                      setFormData({ ...formData, trxId: e.target.value })
                    }
                    className={getInputClassName("trxId")}
                  />
                  {errors.trxId && (
                    <p className="mt-1 text-xs text-red-500">{errors.trxId}</p>
                  )}
                </div>
                <div data-field="ref">
                  <LabelField htmlFor="ref">Ref</LabelField>
                  <InputField
                    type="text"
                    placeholder="Ref"
                    value={formData.ref}
                    onChange={(e) =>
                      setFormData({ ...formData, ref: e.target.value })
                    }
                    className={getInputClassName("ref")}
                  />
                </div>
                <div data-field="amount">
                  <LabelField htmlFor="amount">Amount *</LabelField>
                  <InputField
                    type="number"
                    placeholder="Amount"
                    value={formData.amount}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        amount: Number(e.target.value),
                      })
                    }
                    className={getInputClassName("amount")}
                  />
                  {errors.amount && (
                    <p className="mt-1 text-xs text-red-500">{errors.amount}</p>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* Notes */}
        <div data-field="note">
          <LabelField htmlFor="note">Notes</LabelField>
          <TextareaField
            value={formData.note}
            onChange={(e) => setFormData({ ...formData, note: e.target.value })}
            placeholder="Enter Notes"
            className={getInputClassName("note")}
          />
          {errors.note && (
            <p className="mt-1 text-xs text-red-500">{errors.note}</p>
          )}
        </div>

        {/* Submit */}
        <div className="mt-4 flex justify-end space-x-2">
          <button
            className="rounded bg-red-500/40 px-4 py-2 text-white transition-colors duration-200 ease-in-out hover:bg-red-500"
            onClick={handleReset}
          >
            Reset
          </button>
          <button
            onClick={handleCreate}
            disabled={loading}
            className="rounded bg-blue-600 px-4 py-2 text-white transition-colors duration-200 ease-in-out hover:bg-blue-500 disabled:opacity-50"
          >
            {loading ? "Submitting..." : "Submit"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ReceivePaymentForm;
