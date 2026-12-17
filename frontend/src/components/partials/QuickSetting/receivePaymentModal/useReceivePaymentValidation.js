import { useState, useEffect } from "react";

const useReceivePaymentValidation = () => {
  const [errors, setErrors] = useState({});
  const [isValid, setIsValid] = useState(false);

  // Validation rules
  const validateField = (name, value, formData) => {
    switch (name) {
      case "recDate":
        if (!value) return "Voucher Date is required";
        if (new Date(value) > new Date())
          return "Voucher Date cannot be in the future";
        return "";

      case "companyId":
        if (!value) return "Company is required";
        return "";

      case "receivedTo":
        if (!value) return "Payment For is required";
        return "";

      case "recType":
        if (!value) return "Receiver Type is required";
        return "";

      case "receiver":
        if (!value) return "Receiver is required";
        return "";

      case "invoiceType":
        if (formData.recType && formData.recType !== 2 && !value) {
          return "Invoice Type is required";
        }
        return "";

      case "paymentMode":
        if (!value) return "Payment Mode is required";
        return "";

      case "paymentType":
        if (formData.paymentMode && !value) {
          return "Payment Type is required";
        }
        return "";

      case "amount":
        if (!value || value <= 0) return "Valid Amount is required";
        if (value > 999999999) return "Amount is too large";
        return "";

      case "checkNo":
        if (formData.paymentMode === "Check" && !value) {
          return "Check No is required for Check payments";
        }
        return "";

      case "checkDate":
        if (formData.paymentMode === "Check" && !value) {
          return "Check Date is required for Check payments";
        }
        if (value && new Date(value) < new Date()) {
          return "Check Date cannot be in the past";
        }
        return "";

      case "trxId":
        if (
          [
            "Online Banking",
            "Online Transfer",
            "Mobile Banking",
            "Pay Order",
            "DD",
            "TT",
          ].includes(formData.paymentMode) &&
          !value
        ) {
          return "Transaction ID is required for this payment mode";
        }
        return "";

      default:
        return "";
    }
  };

  const validateForm = (formData) => {
    const newErrors = {};

    // Required fields validation
    const requiredFields = [
      "recDate",
      "companyId",
      "receivedTo",
      "recType",
      "receiver",
      "paymentMode",
      "paymentType",
      "amount",
    ];

    requiredFields.forEach((field) => {
      const error = validateField(field, formData[field], formData);
      if (error) newErrors[field] = error;
    });

    // Conditional validations
    if (formData.recType && formData.recType !== 2) {
      const invoiceTypeError = validateField(
        "invoiceType",
        formData.invoiceType,
        formData,
      );
      if (invoiceTypeError) newErrors.invoiceType = invoiceTypeError;
    }

    if (formData.paymentMode === "Check") {
      const checkNoError = validateField("checkNo", formData.checkNo, formData);
      if (checkNoError) newErrors.checkNo = checkNoError;

      const checkDateError = validateField(
        "checkDate",
        formData.checkDate,
        formData,
      );
      if (checkDateError) newErrors.checkDate = checkDateError;
    }

    if (
      [
        "Online Banking",
        "Online Transfer",
        "Mobile Banking",
        "PayOrder",
        "DD",
        "TT",
      ].includes(formData.paymentMode)
    ) {
      const trxIdError = validateField("trxId", formData.trxId, formData);
      if (trxIdError) newErrors.trxId = trxIdError;
    }

    setErrors(newErrors);
    setIsValid(Object.keys(newErrors).length === 0);

    return Object.keys(newErrors).length === 0;
  };

  return { errors, isValid, validateForm, validateField };
};

export default useReceivePaymentValidation;
