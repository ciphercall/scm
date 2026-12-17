import clsx from "clsx";

// Columns for Vendor Table
const columns = [
  "ID",
  "Vendor Info",
  "Vendor Info Details",
  "Capabilities",
  "Contracts",
  "Contract Items",
  "KPIs",
];

export default function PrimaryPrintTable({ data }) {
  // Compute totals if needed (for example, KPI or contract amounts)
  const grandTotals = data?.reduce(
    (acc, vendor) => {
      const contractTotal = vendor.contracts?.reduce(
        (sum, c) => sum + Number(c.amount || 0),
        0
      );
      const contractItemTotal = vendor.contractItems?.reduce(
        (sum, ci) => sum + Number(ci.amount || 0),
        0
      );
      const kpiTotal = vendor.kpis?.reduce(
        (sum, k) => sum + Number(k.targetAmount || 0),
        0
      );

      acc.contractTotal += contractTotal || 0;
      acc.contractItemTotal += contractItemTotal || 0;
      acc.kpiTotal += kpiTotal || 0;

      return acc;
    },
    { contractTotal: 0, contractItemTotal: 0, kpiTotal: 0 }
  );

  return (
    <div className="overflow-x-auto rounded-lg shadow-sm">
      <table className="min-w-full divide-y divide-gray-300 border border-gray-300">
        <thead className="bg-gray-100">
          <tr>
            {columns.map((column, i) => (
              <th
                key={i}
                className="border border-gray-300 px-2 py-1 text-left text-xs font-medium uppercase tracking-wider text-gray-600"
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>

        <tbody className="bg-white">
          {data?.map((vendor, i) => {
            const firstContractItem = Array.isArray(vendor.contractItems)
              ? vendor.contractItems[0]
              : vendor.contractItems;

            return (
              <tr key={i}>
                 <td className="border border-gray-300 px-2 py-1 text-xs text-gray-800"> {vendor.id}</td>
                {/* Vendor Info */}
                <td className="border border-gray-300 px-2 py-1 text-xs text-gray-800">
                  <p>Code: {vendor.vendorCode}</p>
                  <p>Legal Name: {vendor.legalName}</p>
                  <p>Display Name: {vendor.displayName}</p>
                  <p>Status: {vendor.status}</p>
                  <p>Category: {vendor.category}</p>
                  <p>Type: {vendor.type}</p>
                  <p>Credit Limit: {vendor.credit_limit}</p>
                  <p>Approval Status: {vendor.approval_status} </p>
                </td>

                {/* Vendor Info Details */}
                <td className="border border-gray-300 px-2 py-1 text-xs text-gray-800">
                  <p>Phone: {vendor.contact?.phone}</p>
                  <p>Email: {vendor.contact?.email}</p>
                  <p>TIN: {vendor.compliance?.tin || vendor.tin_no}</p>
                  <p>VAT: {vendor.compliance?.vat || vendor.vat_no}</p>
                  <p>BIN: {vendor.compliance?.bin || vendor.bin_no}</p>
                  <p>Trade License: {vendor.compliance?.tradeLicense || vendor.trade_license_no}</p>
                  <p>Currency: {vendor.default_currency}</p>
                  <p>Risk Level: {vendor.risk_level}</p>
                </td>

                {/* Capabilities */}
                <td className="border border-gray-300 px-2 py-1 text-xs text-gray-800">
                  {vendor.capability ? (
                    <div>
                      <p>Level: {vendor.capability.capability_level}</p>
                      <p>Lead Days: {vendor.capability.default_lead_days}</p>
                      <p>MOQ: {vendor.capability.moq}</p>
                    </div>
                  ) : (
                    <p className="text-gray-400">N/A</p>
                  )}
                </td>

                
                {/* Contracts */}
                <td className="border border-gray-300 px-2 py-1 text-xs text-gray-800">
                  {vendor.contracts ? (
                    <div>
                       <p>Contact No: {vendor.contracts.contract_no}</p>
                       <p>Start: {vendor.contracts.start_date}</p>
                       <p>Terms: {vendor.contracts.terms}</p>
                    </div>
                  ) : <p className="text-gray-400">No contract</p>}
                </td>

                {/* Contract Items */}
                <td className="border border-gray-300 px-2 py-1 text-xs text-gray-800">
                  {firstContractItem ? (
                    <div>
                      <p>
                        Product:{" "}
                        {firstContractItem.product_name ||
                          firstContractItem.product_id ||
                          "-"}
                      </p>
                      <p>C.Price: {firstContractItem.contract_price}</p>
                      <p>
                        Rebate:{" "}
                        {firstContractItem.rebate != null
                          ? typeof firstContractItem.rebate === "object"
                            ? JSON.stringify(firstContractItem.rebate)
                            : String(firstContractItem.rebate)
                          : "-"}
                      </p>
                    </div>
                  ) : (
                    <p className="text-gray-400">No contract items</p>
                  )}
                </td>

                {/* KPIs */}
                <td className="border border-gray-300 px-2 py-1 text-xs text-gray-800">
                  {vendor.kpis?.length > 0 ? (
                    vendor.kpis.map((kpi, idx) => (
                      <div key={idx} className={idx > 0 ? "border-t border-gray-300 pt-1" : ""}>
                        <p className="font-semibold">{kpi.kpiName}</p>
                        <p>Target: {kpi.target}</p>
                        <p>Actual: {kpi.actual}</p>
                        <p>Target Amount: {kpi.targetAmount}</p>
                      </div>
                    ))
                  ) : (
                    <span className="text-gray-400">No KPIs</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* Optional Grand Totals */}
      <div className="mt-6 overflow-x-auto rounded-lg border border-gray-300 bg-gray-50">
        <table className="min-w-full">
          <tbody>
            <tr className="bg-gray-100">
              <td
                colSpan={5}
                className="border border-gray-300 px-4 py-3 text-right font-semibold text-gray-700"
              >
                Grand Totals
              </td>

              <td className="border border-gray-300 px-4 py-3">
                <div className="space-y-1 p-2 text-xs">
                  <p className="flex justify-between">
                    <span>Total Contract Amount</span>
                    <span>{grandTotals.contractTotal.toLocaleString()}</span>
                  </p>
                  <p className="flex justify-between">
                    <span>Total Contract Item Amount</span>
                    <span>{grandTotals.contractItemTotal.toLocaleString()}</span>
                  </p>
                  <p className="flex justify-between">
                    <span>Total KPI Amount</span>
                    <span>{grandTotals.kpiTotal.toLocaleString()}</span>
                  </p>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}