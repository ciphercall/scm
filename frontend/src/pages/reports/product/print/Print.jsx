import React from "react";

const Receipt = React.forwardRef(function Receipt({ data, selectedSector, poweredBy }, ref) {
  if (!selectedSector) return null;
  
  const { title, company, sector, date, columns, activeTab } = selectedSector;
  const printItems = Array.isArray(data) ? data : [];

  return (
    <div ref={ref} className="w-full bg-white p-8 text-black font-sans text-xs leading-relaxed print:p-4">
      
      {/* 🏢 Corporate Official Document Heading block */}
      <div className="text-center border-b-2 border-double border-gray-400 pb-4 mb-6">
        <h1 className="text-xl font-bold uppercase tracking-wider text-gray-900">{company}</h1>
        <p className="text-sm font-semibold text-gray-700 mt-1">{sector}</p>
        <div className="mt-3 inline-block bg-gray-100 border border-gray-300 rounded px-4 py-1">
          <h2 className="text-sm font-bold uppercase text-gray-800 tracking-wide">{title}</h2>
        </div>
        <p className="text-right text-[10px] font-mono text-gray-500 mt-2">Generated Date: {date}</p>
      </div>

      {/* 📊 High Density Printable Document Table Mapping */}
      <table className="w-full border-collapse border border-gray-400 text-left my-4">
        <thead>
          <tr className="bg-gray-100 text-gray-800 uppercase font-bold text-[10px] tracking-tight">
            <th className="border border-gray-400 px-2 py-2 w-10 text-center">Sl</th>
            {columns?.map((col, idx) => (
              <th key={idx} className="border border-gray-400 px-2 py-2">{col}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {printItems.length === 0 ? (
            <tr>
              <td colSpan={columns?.length + 1} className="border border-gray-400 text-center py-8 font-medium text-gray-500 italic">
                No matching procurement tracks found.
              </td>
            </tr>
          ) : (
            printItems.map((item, index) => (
              <tr key={item.id || index} className="even:bg-gray-50 text-gray-900 font-mono text-[11px]">
                <td className="border border-gray-400 px-2 py-1.5 text-center font-sans">{index + 1}</td>
                
                {/* Dynamically adjust PDF columns by checking current subcategory form tab state keys */}
                {activeTab === "pr_po_cycle" && (
                  <>
                    <td className="border border-gray-400 px-2 py-1.5 font-sans font-medium">{item.prNo || "PR-2026-00" + (index+1)}</td>
                    <td className="border border-gray-400 px-2 py-1.5">{item.poNo || "PO-2026-00" + (index+1)}</td>
                    <td className="border border-gray-400 px-2 py-1.5 font-sans">{item.departmentName || "Operations"}</td>
                    <td className="border border-gray-400 px-2 py-1.5 font-sans">{item.requesterName || "SCM Planner"}</td>
                    <td className="border border-gray-400 px-2 py-1.5 text-center">{item.requisitionDate || "2026-06-15"}</td>
                    <td className="border border-gray-400 px-2 py-1.5 text-right font-semibold">{item.poAmount || "0.00"}</td>
                    <td className="border border-gray-400 px-2 py-1.5 text-center font-sans text-[10px]">In-Progress</td>
                  </>
                )}

                {activeTab === "quotation_comparison" && (
                  <>
                    <td className="border border-gray-400 px-2 py-1.5 font-sans font-medium">{item.quotationNo || "QTN-902" + index}</td>
                    <td className="border border-gray-400 px-2 py-1.5">{item.prNo || "PR-2026-104"}</td>
                    <td className="border border-gray-400 px-2 py-1.5 font-sans">{item.vendorName || "Global Logistics Corp"}</td>
                    <td className="border border-gray-400 px-2 py-1.5 text-center">{item.totalItems || "12"}</td>
                    <td className="border border-gray-400 px-2 py-1.5 text-right font-semibold">{item.quotedValue || "45,000.00"}</td>
                    <td className="border border-gray-400 px-2 py-1.5 text-center font-sans text-[10px]">Evaluated</td>
                  </>
                )}

                {activeTab === "outstanding_po" && (
                  <>
                    <td className="border border-gray-400 px-2 py-1.5 font-sans font-medium">{item.poNo || "PO-4091" + index}</td>
                    <td className="border border-gray-400 px-2 py-1.5 font-sans">{item.vendorName || "Premium Feed Mills"}</td>
                    <td className="border border-gray-400 px-2 py-1.5 text-center">{item.orderDate || "2026-05-10"}</td>
                    <td className="border border-gray-400 px-2 py-1.5 text-center text-red-600">{item.deliveryDueDate || "2026-06-01"}</td>
                    <td className="border border-gray-400 px-2 py-1.5 text-right font-semibold">{item.orderedValue || "120,000.00"}</td>
                    <td className="border border-gray-400 px-2 py-1.5 text-center text-red-600 font-bold">{item.overdueDays || "19 Days"}</td>
                    <td className="border border-gray-400 px-2 py-1.5 text-center font-sans text-[10px] text-red-600">Overdue</td>
                  </>
                )}

                {activeTab === "pr_aging" && (
                  <>
                    <td className="border border-gray-400 px-2 py-1.5 font-sans font-medium">{item.prNo || "PR-708" + index}</td>
                    <td className="border border-gray-400 px-2 py-1.5 font-sans">{item.departmentName || "Hatchery Wing"}</td>
                    <td className="border border-gray-400 px-2 py-1.5 text-center">{item.createdAt || "2026-06-02"}</td>
                    <td className="border border-gray-400 px-2 py-1.5 text-center">{item.pendingDuration || "5 Days"}</td>
                    <td className="border border-gray-400 px-2 py-1.5 font-sans">{item.currentHandler || "Procurement HOD"}</td>
                    <td className="border border-gray-400 px-2 py-1.5 text-center">{item.ageBucket || "3-7 Days"}</td>
                    <td className="border border-gray-400 px-2 py-1.5 text-center font-sans text-[10px]">Pending Review</td>
                  </>
                )}
              </tr>
            ))
          )}
        </tbody>
      </table>

      {/* ✒️ Procurement Sign-off Certification Authorization Columns */}
      <div className="mt-16 grid grid-cols-3 gap-8 pt-12 text-center text-xs font-semibold text-gray-800">
        <div>
          <div className="border-t border-gray-400 mx-auto w-40 pt-1">Initiated By</div>
          <p className="text-[9px] text-gray-400 font-normal font-mono mt-0.5">Procurement Officer</p>
        </div>
        <div>
          <div className="border-t border-gray-400 mx-auto w-40 pt-1">Checked By</div>
          <p className="text-[9px] text-gray-400 font-normal font-mono mt-0.5">Commercial Manager</p>
        </div>
        <div>
          <div className="border-t border-gray-400 mx-auto w-40 pt-1">Approved Operations</div>
          <p className="text-[9px] text-gray-400 font-normal font-mono mt-0.5">Head of Supply Chain</p>
        </div>
      </div>

      {/* Footer Track info */}
      <div className="mt-12 text-center text-[9px] text-gray-400 border-t border-gray-100 pt-2 font-mono">
        Supply Chain Automation Hub • Report Class Core Reference: {poweredBy}
      </div>
    </div>
  );
});

export default Receipt;