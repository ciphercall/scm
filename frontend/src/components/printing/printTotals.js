function getValueByPath(record = {}, path = "") {
  return String(path || "")
    .split(".")
    .filter(Boolean)
    .reduce((value, key) => (value == null ? value : value[key]), record);
}

function fieldPresentInAny(list, path) {
  return list.some((row) => {
    const value = getValueByPath(row, path);
    return value !== undefined && value !== null && value !== "";
  });
}

function sumField(list, path) {
  return list.reduce((sum, row) => sum + Number(getValueByPath(row, path) || 0), 0);
}

export function formatTotalsMoney(value, currencySymbol = "৳") {
  return `${currencySymbol}${Number(value || 0).toLocaleString(undefined, {
    maximumFractionDigits: 2,
  })}`;
}

/**
 * @param {Array|Object} rows - array of records, or a single record object
 * @param {Object|null} totalsConfig - the `totals` block from a document's print config
 * @returns {{
 *   hasBreakdown: boolean,
 *   lines: Array<{key:string,label:string,value:number,isDeduction?:boolean,emphasize?:boolean}>,
 *   grandTotal: number,
 *   currencySymbol: string,
 * }}
 */
export function computeTotalsBreakdown(rows, totalsConfig) {
  const empty = { hasBreakdown: false, lines: [], grandTotal: 0, currencySymbol: "৳" };

  if (!totalsConfig || !totalsConfig.amountField) {
    return empty;
  }

  const list = Array.isArray(rows) ? rows.filter(Boolean) : [rows].filter(Boolean);

  if (!list.length) {
    return empty;
  }

  const currencySymbol = totalsConfig.currencySymbol || "৳";
  const lines = [];

  const amount = sumField(list, totalsConfig.amountField);
  lines.push({
    key: "amount",
    label: totalsConfig.amountLabel || "Subtotal",
    value: amount,
  });

  const optionalEntries = [
    { key: "discount", field: totalsConfig.discountField, label: totalsConfig.discountLabel || "Discount", sign: -1 },
    { key: "tax", field: totalsConfig.taxField, label: totalsConfig.taxLabel || "Tax", sign: 1 },
    { key: "vat", field: totalsConfig.vatField, label: totalsConfig.vatLabel || "VAT", sign: 1 },
    { key: "other", field: totalsConfig.otherField, label: totalsConfig.otherLabel || "Other", sign: 1 },
  ];

  let adjustment = 0;

  optionalEntries.forEach(({ key, field, label, sign }) => {
    if (!field || !fieldPresentInAny(list, field)) {
      return;
    }

    const value = sumField(list, field);
    adjustment += sign * value;

    lines.push({
      key,
      label,
      value,
      isDeduction: sign < 0,
    });
  });

  const grandTotal =
    totalsConfig.grandTotalField && fieldPresentInAny(list, totalsConfig.grandTotalField)
      ? sumField(list, totalsConfig.grandTotalField)
      : amount + adjustment;

  lines.push({
    key: "grandTotal",
    label: totalsConfig.grandTotalLabel || "Total",
    value: grandTotal,
    emphasize: true,
  });

  return {
    hasBreakdown: true,
    lines,
    grandTotal,
    currencySymbol,
  };
}
