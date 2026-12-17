import React from "react";

const Receipt = React.forwardRef(function Receipt({ data, selectedSector, poweredBy }, ref) {
  if (!selectedSector) return null;
  
  // Destructure variables collected from our form object container
  const { title, company, sector, date, columns } = selectedSector;
  const printItems = Array.isArray(data) ? data : [];

  return (
    <div ref={ref} className="w-full bg-white p-8 text-black font-sans text-xs leading-relaxed print:p-4">
      
      {/* 📋 Elegant Header Section (Matched from your uploaded sketch references) */}
      <div className="text-center border-b-2 border-double border-gray-400 pb-4 mb-6">
        <h1 className="text-xl font-bold uppercase tracking-wider text-gray-900">{company}</h1>
        <p className="text-sm font-semibold text-gray-700 mt-1">{sector}</p>
        <div className="mt-3 inline-block bg-gray-100 border border-gray-300 rounded px-4 py-1">
          <h2 className="text-sm font-bold uppercase text-gray-800 tracking-wide">{title}</h2>
        </div>
        <p className="text-right text-[10px] font-mono text-gray-500 mt-2">Statement Date: {date}</p>
      </div>

      {/* 📊 Print Layout Data Table Matrix */}
      <table className="w-full border-collapse border border-gray-400 text-left my-4">
        <thead>
          <tr className="bg-gray-100 text-gray-800 uppercase font-bold text-[10px] tracking-tight">
            <th className="border border-gray-400 px-2 py-2"># Sl</th>
            {columns?.map((col, idx) => (
              <th key={idx} className="border border-gray-400 px-2 py-2">{col}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {printItems.length === 0 ? (
            <tr>
              <td colSpan={columns?.length + 1} className="border border-gray-400 text-center py-8 font-medium text-gray-500 italic">
                No inventory report ledger records found.
              </td>
            </tr>
          ) : (
            printItems.map((item, index) => (
              <tr key={item.id || index} className="even:bg-gray-50 text-gray-900 font-mono text-[11px]">
                <td className="border border-gray-400 px-2 py-1.5 text-center font-sans">{index + 1}</td>
<td className="border border-gray-400 px-2 py-1.5 font-sans font-medium">
  {item.product || item.productName || item.productDescription || "-"}
</td>                <td className="border border-gray-400 px-2 py-1.5 text-center font-sans">{item.uom || "pcs"}</td>
                <td className="border border-gray-400 px-2 py-1.5 text-right">{item.systemQty || item.quantity || "0.00"}</td>
                <td className="border border-gray-400 px-2 py-1.5 text-right">{item.countedQty || "0.00"}</td>
                <td className="border border-gray-400 px-2 py-1.5 text-right">{item.varianceQty || "0.00"}</td>
                <td className="border border-gray-400 px-2 py-1.5 text-right font-semibold text-gray-900">{item.varianceValue || "0.00"}</td>
                <td className="border border-gray-400 px-2 py-1.5 text-center font-sans text-[10px] uppercase">{item.status || "Verified"}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      {/* ✒️ Sign-off Authorization Verification Blocks (Matched from picture mark sections) */}
      <div className="mt-16 grid grid-cols-3 gap-8 pt-12 text-center text-xs font-semibold text-gray-800">
        <div>
          <div className="border-t border-gray-400 mx-auto w-40 pt-1">Prepared By</div>
          <p className="text-[9px] text-gray-400 font-normal font-mono mt-0.5">SCM Officer Ledger</p>
        </div>
        <div>
          <div className="border-t border-gray-400 mx-auto w-40 pt-1">Verified By</div>
          <p className="text-[9px] text-gray-400 font-normal font-mono mt-0.5">Inventory Controller</p>
        </div>
        <div>
          <div className="border-t border-gray-400 mx-auto w-40 pt-1">Authorized Approval</div>
          <p className="text-[9px] text-gray-400 font-normal font-mono mt-0.5">Plant Operations Manager</p>
        </div>
      </div>

      {/* 🇧🇩 Footer Tracker */}
      <div className="mt-12 text-center text-[9px] text-gray-400 border-t border-gray-100 pt-2 font-mono">
        Report Generated via the SCM Automated Framework System • Engine Reference Type: {poweredBy}
      </div>
    </div>
  );
});

export default Receipt;