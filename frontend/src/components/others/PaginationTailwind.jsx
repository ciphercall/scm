import { ChevronLeftIcon, ChevronRightIcon } from "@heroicons/react/20/solid";

export default function PaginationTailwind({ pagination, loadDeliveries }) {
  const { first, rows, page, totalRecords } = pagination;
  const totalPages = Math.ceil(totalRecords / rows);
  const currentPage = page + 1; // Convert to 1-based for display

  const handlePageChange = (newPage) => {
    // Ensure newPage is within valid range
    newPage = Math.max(1, Math.min(newPage, totalPages));
    loadDeliveries(newPage, rows);
  };

  const getPageNumbers = () => {
    const pages = [];
    const maxVisiblePages = 5;

    // Always show first page
    pages.push(1);

    // Calculate range of pages to show
    let startPage = Math.max(2, currentPage - 1);
    let endPage = Math.min(totalPages - 1, currentPage + 1);

    // Adjust if we're near the start
    if (currentPage <= 3) {
      endPage = Math.min(4, totalPages);
    }

    // Adjust if we're near the end
    if (currentPage >= totalPages - 2) {
      startPage = Math.max(totalPages - 3, 2);
    }

    // Add ellipsis if needed after first page
    if (startPage > 2) {
      pages.push("...");
    }

    // Add middle pages
    for (let i = startPage; i <= endPage; i++) {
      pages.push(i);
    }

    // Add ellipsis if needed before last page
    if (endPage < totalPages - 1) {
      pages.push("...");
    }

    // Always show last page if different from first
    if (totalPages > 1) {
      pages.push(totalPages);
    }

    return pages;
  };

  return (
    <div className="flex items-center justify-between border-t border-white/10 px-4 py-3 sm:px-6">
      {/* Mobile view */}
      <div className="flex flex-1 justify-between sm:hidden">
        <button
          onClick={() => handlePageChange(currentPage - 1)}
          disabled={currentPage === 1}
          className="relative inline-flex items-center rounded-md border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium hover:bg-white/10 disabled:opacity-50 dark:text-gray-200"
        >
          Previous
        </button>
        <button
          onClick={() => handlePageChange(currentPage + 1)}
          disabled={currentPage === totalPages}
          className="relative ml-3 inline-flex items-center rounded-md border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium hover:bg-white/10 disabled:opacity-50 dark:text-gray-200"
        >
          Next
        </button>
      </div>

      {/* Desktop view */}
      <div className="hidden sm:flex sm:flex-1 sm:items-center sm:justify-between">
        <div>
          <p className="text-sm dark:text-gray-300">
            Showing <span className="font-medium">{first + 1}</span> to{" "}
            <span className="font-medium">
              {Math.min(first + rows, totalRecords)}
            </span>{" "}
            of <span className="font-medium">{totalRecords}</span> results
          </p>
        </div>
        <div>
          <select
            value={rows}
            onChange={(e) => {
              loadDeliveries(1, e.target.value);
            }}
            className="rounded-md border border-gray-600 bg-gray-400 px-4 py-2 text-sm font-medium text-white dark:border-white/10 dark:bg-white/5 dark:text-gray-200 dark:hover:bg-white/10"
          >
            <option value={10}>10</option>
            <option value={20}>20</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>
        </div>
      </div>
    </div>
  );
}
