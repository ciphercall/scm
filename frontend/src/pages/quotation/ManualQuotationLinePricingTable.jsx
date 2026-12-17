import React from "react";
import { SearchableSelect } from "@/components/ui/FromField";

const linePricingInputBase =
  "w-full min-w-0 rounded border border-slate-300 bg-white px-1 py-0.5 text-[10px] leading-tight " +
  "placeholder:text-slate-400 focus:border-green-500 focus:ring-1 focus:ring-green-500 " +
  "dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200";

const linePricingNumericClass = `${linePricingInputBase} tabular-nums`;
const linePricingTextClass = linePricingInputBase;
const linePricingPriceClass = `${linePricingNumericClass} !px-1.5 tracking-tight`;

const thClass =
  "px-1 py-0.5 text-left text-[9px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400";

const tdClass = "px-1 py-0.5 align-middle";

const compactUomSelectStyles = {
  control: (base, state) => ({
    ...base,
    minHeight: 24,
    fontSize: 10,
    minWidth: 0,
    flexWrap: "nowrap",
    alignItems: "center",
    borderColor: state.isFocused ? "#22c55e" : base.borderColor,
    boxShadow: state.isFocused ? "0 0 0 1px #22c55e" : base.boxShadow,
    "&:hover": { borderColor: "#22c55e" },
  }),
  valueContainer: (base) => ({
    ...base,
    padding: "0 4px",
    minHeight: 22,
    flex: "1 1 0%",
    minWidth: 0,
  }),
  indicatorsContainer: (base) => ({
    ...base,
    minHeight: 22,
    flexShrink: 0,
  }),
  indicatorSeparator: () => ({ display: "none" }),
  dropdownIndicator: (base) => ({ ...base, padding: "0 2px" }),
  singleValue: (base) => ({ ...base, fontSize: 10 }),
  placeholder: (base) => ({ ...base, fontSize: 10 }),
  menu: (base) => ({ ...base, fontSize: 10, zIndex: 50 }),
};

export default function ManualQuotationLinePricingTable({
  lines,
  block,
  loading,
  unitCatalogNames,
  isLineIncludedForBlock,
  toggleLineInclusion,
  updateLineOverride,
  uomFieldDisplay,
  quantityDisplay,
  commercialFieldDisplay,
  mergedUomDropdownOptions,
  getLineOverride,
}) {
  
  // MERGE SAME PRODUCTS
  // const mergedLines = Object.values(
  //   lines.reduce((acc, line) => {
  //     const key = line.productId || line.productName;

  //     if (!acc[key]) {
  //       acc[key] = {
  //         ...line,
  //         quantity: Number(line.quantity || 0),
  //         sourceLineKeys: [...(line.sourceLineKeys || [])],
  //       };
  //     } else {
  //       // Sum quantities 
  //       acc[key].quantity += Number(line.quantity || 0);

  //       // Merge source keys
  //       acc[key].sourceLineKeys = [
  //         ...acc[key].sourceLineKeys,
  //         ...(line.sourceLineKeys || []),
  //       ];
  //     }

  //     return acc;
  //   }, {})
  // );

  const mergedLines = Object.values(
  lines.reduce((acc, line) => {
    const key = line.key; // 👈 IMPORTANT FIX (DO NOT use productId)

    if (!acc[key]) {
      acc[key] = {
        ...line,
        quantity: Number(line.quantity || 0),
        sourceLineKeys: [...(line.sourceLineKeys || [])],
      };
    } else {
      acc[key].quantity += Number(line.quantity || 0);
      acc[key].sourceLineKeys = [
        ...acc[key].sourceLineKeys,
        ...(line.sourceLineKeys || []),
      ];
    }

    return acc;
  }, {})
);

  return (
    <div className="mt-1.5 overflow-x-auto overflow-y-visible rounded border border-slate-200 dark:border-slate-700">
      {/* Increased min-w from 780px to 840px to safely account for the wider Product column */}
      <table className="w-full min-w-[840px] table-fixed border-collapse text-[10px]">
        <colgroup>
          <col style={{ width: 32 }} />       {/* Use */}
          <col style={{ width: 220 }} />      {/* Product (Swapped from 28% to a clean 220px fix) */}
          <col style={{ width: 64 }} />       {/* Qty */}
          <col style={{ width: 72 }} />       {/* Unit */}
          <col style={{ width: 94 }} />       {/* Price */}
          <col style={{ width: 80 }} />       {/* Tax */}
          <col style={{ width: 80 }} />       {/* Disc */}
          <col style={{ width: 76 }} />       {/* Lead */}
          <col style={{ width: 82 }} />       {/* Warranty Days */}
          <col style={{ width: 110 }} />      {/* Rmk */}
        </colgroup>

        <thead className="bg-slate-50/80 dark:bg-slate-900/50">
          <tr>
            <th className={`${thClass} text-center`} title="Include line on this vendor quotation">
              Use
            </th>
            <th className={thClass}>Product</th>
            <th className={thClass} title="Quantity">Qty</th>
            <th className={thClass} title="Unit of measure">Unit</th>
            <th className={thClass} title="Unit price">Price</th>
            <th className={thClass} title="Tax rate">Tax</th>
            <th className={thClass} title="Line discount">Disc</th>
            <th className={thClass} title="Lead time (days)">Lead</th>
            <th className={thClass} title="Warranty (Days)">Wty Days</th>
            {/* <th className={thClass} title="Warranty Terms">Wty Terms</th> */}
            <th className={thClass}>Rmk</th>
          </tr>
        </thead>

        <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
          {mergedLines.map((line) => {
            const override = getLineOverride
              ? getLineOverride(block, line)
              : block.lineOverrides[line.key] || {};

            const uomValue = uomFieldDisplay(override, line);

            const uomOptions = mergedUomDropdownOptions(
              line,
              unitCatalogNames,
              uomValue
            );

            return (
              // <tr
              //   key={`${block.id}-${line.productId || line.productName}`}
              //   className="bg-white dark:bg-slate-950/40"
              // >

              <tr
  key={`${block.id}-${line.key}`}
  className="bg-white dark:bg-slate-950/40"
>
                {/* USE */}
                <td className={`${tdClass} text-center`}>
                  <input
                    type="checkbox"
                    className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    checked={isLineIncludedForBlock(block, line)}
                    onChange={(e) =>
                      toggleLineInclusion(
                        block.id,
                        line.key,
                        e.target.checked,
                        line.sourceLineKeys
                      )
                    }
                    title="Include this line on the vendor quotation"
                    aria-label={`Include ${line.productName} for this vendor`}
                  />
                </td>

                {/* PRODUCT */}
                <td className={`${tdClass} pr-3`}> {/* Added padding right to guarantee separation */}
                  <p
                    className="truncate text-[10px] font-medium leading-tight text-slate-900 dark:text-white"
                    title={line.productName}
                  >
                    {line.productName}
                  </p>
                  <p
                    className="truncate text-[9px] leading-tight text-slate-500 dark:text-slate-400"
                    title={line.prNo}
                  >
                    {line.prNo}
                  </p>
                </td>

                {/* QTY */}
                <td className={tdClass}>
                  <input
                    type="number"
                    min="0"
                    max={
                      line.remainingQuoteQty != null &&
                      Number.isFinite(Number(line.remainingQuoteQty))
                        ? Number(line.remainingQuoteQty)
                        : undefined
                    }
                    step="any"
                    placeholder="Qty"
                    value={quantityDisplay(override, line)}
                    onChange={(e) =>
                      updateLineOverride(
                        block.id,
                        line.key,
                        "quantity",
                        e.target.value
                      )
                    }
                    className={linePricingNumericClass}
                  />
                </td>

                {/* UOM */}
                <td className={`${tdClass} relative overflow-visible`}>
                  <div className="relative z-[9999] w-full min-w-0">
                    <SearchableSelect
                      id={`uom-${block.id}-${line.key}`}
                      name={`uom-${line.key}`}
                      value={uomValue}
                      onChange={(e) =>
                        updateLineOverride(
                          block.id,
                          line.key,
                          "uom",
                          e.target.value
                        )
                      }
                      options={uomOptions}
                      placeholder="Unit"
                      disabled={loading}
                      isClearable={false}
                      isSearchable={false}
                      menuPlacement="auto"
                      menuPortalTarget={document.body}
                      menuPosition="fixed"
                      className="text-[10px]"
                      styles={{
                        ...compactUomSelectStyles,
                        menuPortal: (base) => ({
                          ...base,
                          zIndex: 9999,
                        }),
                      }}
                    />
                  </div>
                </td>

                {/* PRICE */}
                <td className={tdClass}>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    placeholder="0"
                    title="Unit price"
                    value={commercialFieldDisplay(override, "unitPrice")}
                    onChange={(e) =>
                      updateLineOverride(
                        block.id,
                        line.key,
                        "unitPrice",
                        e.target.value
                      )
                    }
                    className={linePricingPriceClass}
                  />
                </td>

                {/* TAX */}
                <td className={tdClass}>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    placeholder="Tax"
                    title="Tax rate (%)"
                    value={commercialFieldDisplay(override, "taxRate")}
                    onChange={(e) =>
                      updateLineOverride(
                        block.id,
                        line.key,
                        "taxRate",
                        e.target.value
                      )
                    }
                    className={linePricingNumericClass}
                  />
                </td>

                {/* DISCOUNT */}
                <td className={tdClass}>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    placeholder="Disc"
                    title="Line discount"
                    value={commercialFieldDisplay(override, "discount")}
                    onChange={(e) =>
                      updateLineOverride(
                        block.id,
                        line.key,
                        "discount",
                        e.target.value
                      )
                    }
                    className={linePricingNumericClass}
                  />
                </td>

                {/* LEAD */}
                <td className={tdClass}>
                  <input
                    type="number"
                    min="0"
                    placeholder="Days"
                    title="Lead time (days)"
                    value={commercialFieldDisplay(override, "leadTimeDays")}
                    onChange={(e) =>
                      updateLineOverride(
                        block.id,
                        line.key,
                        "leadTimeDays",
                        e.target.value
                      )
                    }
                    className={linePricingNumericClass}
                  />
                </td>

                {/* WARRANTY DAYS */}
                <td className={tdClass}>
                  <input
                    type="number"
                    min="0"
                    placeholder="Days"
                    title="Warranty Days"
                    value={commercialFieldDisplay(override, "warrantyDays")}
                    onChange={(e) =>
                      updateLineOverride(
                        block.id,
                        line.key,
                        "warrantyDays",
                        e.target.value
                      )
                    }
                    className={linePricingNumericClass}
                  />
                </td>
                
                {/* WARRANTY TERMS */}
                {/* <td className={tdClass}>
                  <input
                    type="text"
                    placeholder="Terms"
                    title="Warranty Terms"
                    value={commercialFieldDisplay(override, "warrantyTerms")}
                    onChange={(e) =>
                      updateLineOverride(
                        block.id,
                        line.key,
                        "warrantyTerms",
                        e.target.value
                      )
                    }
                    className={linePricingTextClass}
                  />
                </td> */}

                {/* REMARKS */}
                <td className={tdClass}>
                  <input
                    type="text"
                    placeholder="Note"
                    title="Remarks"
                    value={commercialFieldDisplay(override, "remarks")}
                    onChange={(e) =>
                      updateLineOverride(
                        block.id,
                        line.key,
                        "remarks",
                        e.target.value
                      )
                    }
                    className={linePricingTextClass}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}