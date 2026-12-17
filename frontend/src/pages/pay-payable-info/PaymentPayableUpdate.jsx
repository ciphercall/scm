import { useEffect, useState } from "react";
import Select from "../../components/ui/Select";
import Textinput from "../../components/ui/Textinput";
import Fileinput from "@/components/ui/Fileinput";
import Textarea from "../../components/ui/Textarea";
import Button from "../../components/ui/Button";
import Loading from "@/components/Loading";
import Alert from "@/components/ui/Alert";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import Icon from "@/components/ui/Icon";
import Card from "@/components/ui/Card";
import Checkbox from "@/components/ui/Checkbox";
import Select2 from "react-select";
import CompanyService from "@/services/CompanyService";
import DealerService from "@/services/DealerService";
import BankListService from "@/services/BankListService";
import EmployeeService from "@/services/EmployeeService";
import PaymentTypeService from "@/services/PaymentTypeService";
import { paymentModeMapping } from "@/util/data";
import PaymentPayableInfoService from "@/services/PaymentPayableInfoService";
import { DataTable } from "primereact/datatable";
import { Column } from "primereact/column";
import { getErrorMessage } from "@/lib/errorEnvelope";

const PaymentPayableUpdate = () => {
  const navigate = useNavigate();
  const params = useParams();
  const id = params.id;
  //const { id } = params;

  const [details, setDetails] = useState(null);

  // Supplementary form states
  const [companies, setCompanies] = useState([]);
  const [dealers, setDealers] = useState([]);
  const [banks, setBanks] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [receiverOptions, setReceiverOptions] = useState([]);
  const [feedDealers, setFeedDealers] = useState([]);
  const [eggDealears, setEggDealears] = useState([]);

  // Form state
  const [companyId, setCompanyId] = useState("");
  const [chartOfHeadId, setChartOfHeadId] = useState(1);
  const [paidDate, setPaidDate] = useState("");
  const [paidType, setPaidType] = useState(0);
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
  const [checkNo, setCheckNo] = useState("");
  const [checkDate, setCheckDate] = useState("");
  const [ref, setRef] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [invoices, setInvoices] = useState([]);
  const [payloadData, setPayloadData] = useState([]);
  const [bankLists, setBankLists] = useState([]);
  const [receiverBalance, setReceiverBalance] = useState(0);
  const [selectedInvoices, setSelectedInvoices] = useState([]);

  console.log("paymentMode", paymentMode);
  console.log("banks", banks);
  console.log("receiverBalance", receiverBalance);
  console.log("paidType", paidType);
  console.log("receiver", receiver);
  console.log("invoices", invoices);
  console.log("chartOfHeadId", chartOfHeadId);
  console.log("selectedInvoices", selectedInvoices);
  console.log("invoiceType", invoiceType);
  console.log("paymentType", paymentType);

  useEffect(() => {
    if ((paidType == "Dealer" || paidType == 1) && chartOfHeadId) {
      const fetchDealerBalance = async () => {
        const balanceData = await new DealerService().getDealerBalance(
          chartOfHeadId,
        );
        console.log("balanceData", balanceData);
        setReceiverBalance(balanceData?.balance);
      };
      fetchDealerBalance();
    } else {
      setReceiverBalance(0);
    }
  }, [paidType, chartOfHeadId]);

  useEffect(() => {
    if (details) {
      // console.log("Details object:", details);
      setVoucher(details.voucherNo || "");
      setCompanyId(details.company?.id || "");
      setChartOfHeadId(details.dealer?.id || "");
      setPaidDate(details.paidDate || "");
      setPaidType(details.paidType || "");
      setInvoiceType(details.invoiceType || "");
      setPaymentType(details.bank?.id || "");
      setPaymentFor(details.pFor?.id || "");
      setPaymentMode(details.paymentMode || "");
      setCheckNo(details.checkNo || "N/A");
      setCheckDate(details.checkDate || "N/A");
      setTransactionId(details.trxId || "N/A");
      setAmount(details.amount || "");
      setRef(details.ref || "");
      setNote(details.note || "");
      setCrBy(details.createdBy || "");
      setModifiedBy(details.modifiedBy || "");
      setDeleteBy(details.deletedBy || "");
      setAppBy(details.appBy || "");
      setStatus(details.status || "");
    }
  }, [details]);

  // UX state
  const [success, setSuccess] = useState("");
  const [readLoading, setReadLoading] = useState(false);
  const [uLoading, setULoading] = useState(false);
  const [error, setError] = useState("");
  const [valMsgs, setValMsgs] = useState({});
  const [loading, setLoading] = useState(false);

  console.log("invoiceType", invoiceType);

  const cashPaymentMethod = [
    { label: "Head Office Cash", value: 1 },
    { label: "Farm Cash", value: 2 },
  ];

  useEffect(() => {
    const handleBank = async () => {
      const bankData = await new BankListService().getAll();

      const mobileBankingList = bankData.filter(
        (bank) => bank.isMobileBanking === "Yes",
      );

      const normalBankList = bankData.filter(
        (bank) =>
          bank.isMobileBanking === "No" && bank.accountHolder !== "Cash",
      );

      if (paymentMode == 4) {
        const bankLists = mobileBankingList?.map((ban) => ({
          label: ban?.shortName || ban?.bankName,
          value: ban?.id,
        }));
        setBanks(bankLists);
      } else if (
        paymentMode == 2 ||
        paymentMode == 3 ||
        paymentMode == 5 ||
        paymentMode == 6 ||
        paymentMode == 7 ||
        paymentMode == 8
      ) {
        const bankLists = normalBankList?.map((ban) => ({
          label: ban?.shortName || ban?.bankName,
          value: ban?.id,
        }));
        setBanks(bankLists);
      } else if (paymentMode == 1) {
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
    const total = selectedInvoices.reduce(
      (sum, invoice) => sum + parseFloat(invoice.totalAmount || 0),
      0,
    );
    setAmount(total);
  }, [selectedInvoices]);

  async function handleUpdate(e) {
    e.preventDefault();

    setULoading(true);
    try {
      setSuccess("");
      setError("");

      const payload = new FormData();
      // payload.append("_method", "PATCH");
      payload.append("companyId", companyId);
      payload.append("chartOfHeadId", chartOfHeadId);
      payload.append(
        "paidType",
        parseInt(
          paidType === "Dealer"
            ? 1
            : paidType === "Employee"
              ? 2
              : paidType === "VendorFrom"
                ? 3
                : 1,
        ),
      );
      payload.append("payableId", parseInt(chartOfHeadId));
      payload.append("voucherNo", voucherNo);
      payload.append("amount", amount);
      payload.append(
        "paidType",
        paidType == "Dealer"
          ? 1
          : paidType == "Employee"
            ? 2
            : paidType == "VendorFrom"
              ? 3
              : paidType,
      );
      payload.append("paidDate", paidDate);
      payload.append("paymentType", paymentType);
      payload.append("paymentMode", paymentMode);
      payload.append("paymentFor", paymentFor);
      payload.append("invoiceType", invoiceType === "With Voucher" ? 1 : 2);
      payload.append("checkNo", checkNo);
      payload.append("checkDate", checkDate);
      payload.append("trxId", trxId);
      payload.append("ref", ref);
      payload.append("note", note);
      payload.append(
        "purcchaseOrder",
        selectedInvoices.map((data) => ({
          id: data?.id,
          saleInvoiceId: data?.saleId,
          totalAmount: data?.totalAmount || 0,
          dueAmount: data?.dueAmount || 0,
        })),
      );
      payload.append("createdBy", createdBy);
      payload.append("modifiedBy", modifiedBy);
      payload.append("deletedBy", deletedBy);
      payload.append("appBy", appBy);
      payload.append("status", status);

      console.log("payload", payload);

      const newEntry = {
        sl: payloadData.length + 1,
        _method: "PUT",
        voucherNo: voucherNo,
        paidType: Number(paidType),
        payableId: Number(receiver),
        companyId: Number(companyId),
        chartOfHeadId,
        paidDate,
        invoiceType: Number(invoiceType),
        paymentFor: Number(paymentFor),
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
        // sale_order: selectedInvoices.map((data) => ({
        //   id: data.id,
        //   saleInvoiceId: data.saleId,
        //   totalAmount: data.totalAmount,
        //   dueAmount: data.dueAmount || 0,
        // })),
        // paymentTypeName:
        // banks.find((item) => item.value === paymentType)?.label || '',
        trxId: trxId,
        receiverName:
          receiverOptions.find((item) => item.value == Number(receiver))
            ?.label || "", //only for show
        paymentForName:
          paymentForOptions.find((item) => item.value == Number(paymentFor))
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
      };

      const svc = new PaymentPayableInfoService();
      const updatedData = [newEntry];
      const data = await svc.update(details?.id, payload);
      console.log("update data", data);

      const msg = "Payment Payable Info updated successfully";
      setSuccess(msg);
      toast.success(msg);
      navigate("/pp-infos");
    } catch (err) {
      setError(getErrorMessage(err, "Could not save your changes. Check the highlighted fields and try again."));
      console.log(err);
      setValMsgs(err?.response?.data?.errors);
    }
    setULoading(false);
  }

  // console.log("details", details);

  async function getOne(id) {
    setReadLoading(true);
    try {
      const data = await new PaymentPayableInfoService().getOne(id);
      setDetails(data);
    } catch (err) {
      console.log(err);
    }
    setReadLoading(false);
  }
  // Helper data
  async function getSupplements() {
    const results = await Promise.allSettled([
      new CompanyService().getSelector(),
      new DealerService().getDealList(),
      new EmployeeService().getSalesEmpList(),
      new BankListService().getAll(),
      new PaymentTypeService().getAll(),
      new DealerService().getEggDealList(),
      new DealerService().getFeedDealList(),
    ]);

    const [comRes, dealRes, empRes, bankRes, payRes, eggRes, feedRes] = results;

    if (payRes.status === "fulfilled") {
      setPaymentForOptions(payRes.value?.map((item) => ({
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

    if (dealRes.status === "fulfilled") {
      setDealers(dealRes.value?.map((del) => ({
        label: `${del?.tradeName} (${del?.dealerCode})`,
        value: del?.id,
      })) || []);
    }

    if (empRes.status === "fulfilled") {
      setEmployees(empRes.value?.map((ban) => ({
        label: ban?.employeeName,
        value: ban?.employeeId,
      })) || []);
    }

    if (eggRes.status === "fulfilled") {
      setEggDealears(eggRes.value?.map((del) => ({
        label: `${del?.tradeName} (${del?.dealerCode})`,
        value: del?.id,
      })) || []);
    }

    if (feedRes.status === "fulfilled") {
      setFeedDealers(feedRes.value?.map((del) => ({
        label: `${del?.tradeName} (${del?.dealerCode})`,
        value: del?.id,
      })) || []);
    }
  }

  useEffect(() => {
    getOne(id);
    getSupplements();
  }, []);

  useEffect(() => {
    if (paidType == 1 || paidType == "Dealer") {
      if (paymentFor == 5) {
        setReceiverOptions(eggDealears);
      } else if (paymentFor == 1) {
        setReceiverOptions(feedDealers);
      } else {
        setReceiverOptions(dealers);
      }
    } else if ((paidType == 2 || paidType == "Employee") && employees.length > 0) {
      setReceiverOptions(employees);
    } else {
      setReceiverOptions([]);
    }
  }, [paidType, paymentFor, dealers, employees, eggDealears, feedDealers]);

  //
  useEffect(() => {
    const getSalesInvoiceData = async () => {
      if (chartOfHeadId) {
        const invoiceData = await new BankListService().getSalesInvoiceData(
          chartOfHeadId,
        );
        setInvoices(invoiceData.data);
        console.log("Invoice Data:", invoiceData);
      }
    };

    if (paidType === "Dealer" || paidType == 1) {
      getSalesInvoiceData();
    }
  }, [chartOfHeadId, paidType]);

  // SL (Serial Number) column renderer
  const serialNumberBodyTemplate = (rowData, options) => {
    return options.rowIndex + 1; // Generate serial number based on rowIndex
  };

  if (readLoading) return <Loading />;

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
      <div>
        <Card title="Update Payment Payable Info">
          <div>
            <div className="conten-box">
              <form onSubmit={handleUpdate}>
                <div>
                  <div className="grid grid-cols-1 gap-5 pt-10 md:grid-cols-4">
                    <Textinput
                      label=" Voucher No"
                      disabled={true}
                      placeholder=" Voucher No"
                      type="text"
                      value={voucherNo}
                      onChange={(e) => setVoucher(e.target.value)}
                    />
                    <Textinput
                      label="Voucher Date"
                      placeholder="Voucher Date"
                      type="date"
                      value={paidDate}
                      onChange={(e) => setPaidDate(e.target.value)}
                      required
                    />
                    <Select
                      label="Company"
                      placeholder="Company"
                      options={companies}
                      value={companyId}
                      onChange={(e) => setCompanyId(e.target.value)}
                    />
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
                      onChange={(e) => setPaidType(parseInt(e.target.value))}
                    />
                    <Select
                      label="Receiver"
                      placeholder="Receiver"
                      options={receiverOptions}
                      value={chartOfHeadId}
                      onChange={(e) => setChartOfHeadId(e.target.value)}
                    />
                    <Textinput
                      label="Balance"
                      disabled={true}
                      placeholder="Balance"
                      type="text"
                      value={receiverBalance}
                    />
                    <Select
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
                      onChange={(e) => setInvoiceType(e.target.value)}
                    />
                    <Select
                      label="Payment For"
                      placeholder="Select Payment For"
                      options={paymentForOptions}
                      value={paymentFor}
                      required={true}
                      onChange={(e) => {
                        setPaymentFor(e.target.value);
                        setChartOfHeadId("");
                      }}
                    />

                    <Select
                      label="Payment Mode"
                      placeholder="Select Payment Mode"
                      required={true}
                      options={[
                        { label: "Cash", value: 1 },
                        { label: "Online Banking", value: 2 },
                        { label: "Online Transfer", value: 3 },
                        { label: "Mobile Banking", value: 4 },
                        { label: "Pay Order", value: 5 },
                        { label: "Check", value: 6 },
                        { label: "DD", value: 7 },
                        { label: "TT", value: 8 },
                      ]}
                      value={paymentMode}
                      onChange={(e) => {
                        setPaymentMode(e.target.value);
                        // Reset dependent fields based on payment mode
                        if (e.target.value == 1) {
                          setCheckNo("");
                          setCheckDate("");
                          setTransactionId("");
                        } else if (
                          e.target.value == 2 ||
                          e.target.value == 3 ||
                          e.target.value == 4
                        ) {
                          setCheckNo("");
                          setCheckDate("");
                        } else if (
                          e.target.value == 5 ||
                          e.target.value == 6 ||
                          e.target.value == 7 ||
                          e.target.value == 8
                        ) {
                          setTransactionId("");
                        }
                        setPaymentType(""); // Reset payment type when mode changes
                      }}
                    />
                    <div className="min-w-[200px] flex-1">
                      <Select
                        label="Payment Type"
                        placeholder="Select Payment Type"
                        options={banks}
                        required={true}
                        value={paymentType}
                        onChange={(e) => setPaymentType(e.target.value)}
                        disabled={!paymentMode} // Disable until a mode is selected
                      />
                    </div>
                    <Textinput
                      label="Transaction ID"
                      placeholder="Enter transaction ID"
                      type="text"
                      value={trxId}
                      onChange={(e) => setTransactionId(e.target.value)}
                    />
                    <Textinput
                      label="Check No"
                      placeholder="Enter check number"
                      type="text"
                      value={checkNo}
                      onChange={(e) => setCheckNo(e.target.value)}
                    />
                    <Textinput
                      label="Check Date"
                      placeholder="Select check date"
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
                      placeholder="Enter amount"
                      type="number"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                    />
                    <Textarea
                      label="Note"
                      placeholder="Enter any note"
                      row={2}
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      className=""
                    />
                  </div>
                </div>
                <div>
                  {(invoiceType === "With Voucher" || invoiceType == 1) &&
                    (paidType !== "Employee" || paidType !== "2") && (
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
                          onSelectionChange={(e) =>
                            setSelectedInvoices(e.value)
                          }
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
                <div className="my-2 flex justify-end">
                  <Button
                    text={"update"}
                    isLoading={uLoading}
                    disabled={uLoading}
                    className="btn-dark"
                    type="submit"
                  />
                </div>
              </form>
            </div>
          </div>
        </Card>
      </div>
    </>
  );
};

export default PaymentPayableUpdate;
