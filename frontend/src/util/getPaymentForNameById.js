// import PaymentTypeService from "@/services/PaymentTypeService";

export const getPaymentForNameById = (id, paymentTypes) => {
  try {
    // const paymentTypeService = new PaymentTypeService();
    // const paymentTypes = await paymentTypeService.getAll();
    const paymentItem = paymentTypes.find((payment) => payment.id == id);
    return paymentItem ? paymentItem.name : null; // Return name or null if not found
  } catch (error) {
    console.error("Error fetching payment type:", error);
    throw error; // Rethrow error for further handling if needed
  }
};
