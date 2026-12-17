export const calculateTotalAmount = (item, basePropPrice = 0) => {
  // const basePrice = parseFloat(item.productBasePrice) || 0;
  // console.log("basePrice", basePrice);

  let basePrice = 0;
  if (basePropPrice) {
    basePrice = parseFloat(basePropPrice);
  } else {
    basePrice = parseFloat(item.productBasePrice);
  }

  const commissionPercentage =
    parseFloat(item.generalCommissionPercentagePerBag) || 0;

  const monthlyIncentive = parseFloat(item.monthlyTargetPerBagCashAmount) || 0;
  const specialCashamount = parseFloat(item.specialTargetPerBagCashAmount) || 0;
  const yearlyIncentive = parseFloat(item.yearlyTargetPerBagCashAmount) || 0;

  const cashIncentive = parseFloat(item.cashIncentivePerBag) || 0;
  const transportDiscount = parseFloat(item.perBagTransportDiscountAmount) || 0;
  const incentiveCashBack = parseFloat(item.incentiveCashBack) || 0;

  const totalAmount =
    (basePrice+ incentiveCashBack)-
    (basePrice * commissionPercentage) / 100 -
    monthlyIncentive -
    specialCashamount -
    yearlyIncentive -
    cashIncentive -
    transportDiscount;

  return totalAmount.toFixed(2);
};
