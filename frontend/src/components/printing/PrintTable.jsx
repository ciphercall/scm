import { usePrint } from "@/context/PrintContext";

export default function PrintTable({ data, columns }) {
  const { selectedRows, selectedColumns, setSelectedRows } = usePrint();
  const allRowsSelected =
    selectedRows.length === data.length && data.length > 0;

  const toggleSelectRow = (id) => {
    setSelectedRows((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const toggleSelectAllRows = () => {
    if (allRowsSelected) setSelectedRows([]);
    else setSelectedRows(data.map((row) => row.id));
  };

  return (
    <div className="overflow-x-auto rounded-md border border-gray-300 bg-white shadow-sm">
      <table className="min-w-full text-sm text-gray-700">
        <thead className="bg-gray-100 text-left text-xs uppercase">
          <tr>
            <th className="px-4 py-2">
              <input
                type="checkbox"
                checked={allRowsSelected}
                onChange={toggleSelectAllRows}
                className="h-4 w-4 accent-green-600"
              />
            </th>
            {columns
              .filter((col) => selectedColumns.includes(col.key))
              .map((col) => (
                <th key={col.key} className="px-4 py-2">
                  {col.label}
                </th>
              ))}
          </tr>
        </thead>
        <tbody>
          {data.length > 0 ? (
            data.map((item) => (
              <tr key={item.id} className="border-t hover:bg-gray-50">
                <td className="px-4 py-2">
                  <input
                    type="checkbox"
                    checked={selectedRows.includes(item.id)}
                    onChange={() => toggleSelectRow(item.id)}
                    className="h-4 w-4 accent-green-600"
                  />
                </td>
                {columns
                  .filter((col) => selectedColumns.includes(col.key))
                  .map((col) => (
                    <td key={col.key} className="px-4 py-2">
                      {col.key === "fuelType"
                        ? Array.isArray(item[col.key])
                          ? item[col.key].join(", ")
                          : "N/A"
                        : col.key === "created_at"
                          ? new Date(item[col.key]).toLocaleString()
                          : item[col.key]}
                    </td>
                  ))}
              </tr>
            ))
          ) : (
            <tr>
              <td
                colSpan={selectedColumns.length + 1}
                className="px-4 py-4 text-center text-gray-500"
              >
                No vehicles found
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
