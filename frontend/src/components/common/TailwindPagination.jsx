import { ChevronLeftIcon, ChevronRightIcon } from "@heroicons/react/20/solid";

const TailwindPagination = ({ pagination, loadDeliveries }) => {
  const { first, rows, page, totalRecords } = pagination;

  // Calculate page numbers (1-based for display, 0-based in state)
  const currentPage = page + 1;
  const totalPages = Math.ceil(totalRecords / rows);
  const startRecord = Math.min(first + 1, totalRecords);
  const endRecord = Math.min(first + rows, totalRecords);

  // Generate page numbers to display
  const getPageNumbers = () => {
    const pages = [];
    const maxVisiblePages = 5;

    let startPage = Math.max(1, currentPage - Math.floor(maxVisiblePages / 2));
    let endPage = Math.min(totalPages, startPage + maxVisiblePages - 1);

    // Adjust if we're near the end
    if (endPage - startPage + 1 < maxVisiblePages) {
      startPage = Math.max(1, endPage - maxVisiblePages + 1);
    }

    for (let i = startPage; i <= endPage; i++) {
      pages.push(i);
    }

    return pages;
  };

  const handlePageChange = (newPage) => {
    if (newPage < 1 || newPage > totalPages || newPage === currentPage) return;

    loadDeliveries(newPage, rows);
  };

  const handleRowsChange = (newRows) => {
    loadDeliveries(1, newRows); // Always go to first page when changing rows per page
  };

  if (totalRecords === 0) return null;

  return (
    <div className="flex items-center justify-between border-t border-gray-200 bg-white px-4 py-3 dark:border-white/10 dark:bg-transparent sm:px-6">
      {/* Mobile view */}
      <div className="flex flex-1 justify-between sm:hidden">
        <button
          onClick={() => handlePageChange(currentPage - 1)}
          disabled={currentPage === 1}
          className="relative inline-flex items-center rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/10 dark:bg-white/5 dark:text-gray-200 dark:hover:bg-white/10"
        >
          Previous
        </button>
        <button
          onClick={() => handlePageChange(currentPage + 1)}
          disabled={currentPage === totalPages}
          className="relative ml-3 inline-flex items-center rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/10 dark:bg-white/5 dark:text-gray-200 dark:hover:bg-white/10"
        >
          Next
        </button>
      </div>

      {/* Desktop view */}
      <div className="hidden sm:flex sm:flex-1 sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div>
            <p className="text-sm text-gray-700 dark:text-gray-300">
              Showing <span className="font-medium">{startRecord}</span> to{" "}
              <span className="font-medium">{endRecord}</span> of{" "}
              <span className="font-medium">{totalRecords}</span> results
            </p>
          </div>

          {/* Rows per page selector */}
          <div className="flex items-center gap-2">
            <label
              htmlFor="rowsPerPage"
              className="text-sm text-gray-700 dark:text-gray-300"
            >
              Rows per page:
            </label>
            <select
              id="rowsPerPage"
              value={rows}
              onChange={(e) => handleRowsChange(Number(e.target.value))}
              className="rounded border border-gray-300 bg-white px-2 py-1 text-sm dark:border-white/10 dark:bg-gray-600 dark:text-gray-200"
            >
              <option value={10}>10</option>
              <option value={30}>30</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>
        </div>

        <div>
          <nav
            aria-label="Pagination"
            className="shadow-xs isolate inline-flex -space-x-px rounded-md dark:shadow-none"
          >
            {/* Previous button */}
            <button
              onClick={() => handlePageChange(currentPage - 1)}
              disabled={currentPage === 1}
              className="inset-ring inset-ring-gray-300 dark:inset-ring-gray-700 relative inline-flex items-center rounded-l-md px-2 py-2 text-gray-400 hover:bg-gray-50 focus:z-20 focus:outline-offset-0 disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-white/5"
            >
              <span className="sr-only">Previous</span>
              <ChevronLeftIcon aria-hidden="true" className="size-5" />
            </button>

            {/* Page numbers */}
            {getPageNumbers().map((pageNum) => (
              <button
                key={pageNum}
                onClick={() => handlePageChange(pageNum)}
                aria-current={pageNum === currentPage ? "page" : undefined}
                className={`relative inline-flex items-center px-4 py-2 text-sm font-semibold focus:z-20 focus-visible:outline-2 focus-visible:outline-offset-2 ${
                  pageNum === currentPage
                    ? "z-10 bg-indigo-600 text-white focus-visible:outline-indigo-600 dark:bg-indigo-500 dark:focus-visible:outline-indigo-500"
                    : "inset-ring inset-ring-gray-300 dark:inset-ring-gray-700 text-gray-900 hover:bg-gray-50 focus:outline-offset-0 dark:text-gray-200 dark:hover:bg-white/5"
                }`}
              >
                {pageNum}
              </button>
            ))}

            {/* Ellipsis for large page sets */}
            {totalPages > 5 && currentPage < totalPages - 2 && (
              <span className="inset-ring inset-ring-gray-300 dark:inset-ring-gray-700 relative inline-flex items-center px-4 py-2 text-sm font-semibold text-gray-700 focus:outline-offset-0 dark:text-gray-400">
                ...
              </span>
            )}

            {/* Last page if not in visible range */}
            {totalPages > 5 && currentPage < totalPages - 1 && (
              <button
                onClick={() => handlePageChange(totalPages)}
                className="inset-ring inset-ring-gray-300 dark:inset-ring-gray-700 relative inline-flex items-center px-4 py-2 text-sm font-semibold text-gray-900 hover:bg-gray-50 focus:z-20 focus:outline-offset-0 dark:text-gray-200 dark:hover:bg-white/5"
              >
                {totalPages}
              </button>
            )}

            {/* Next button */}
            <button
              onClick={() => handlePageChange(currentPage + 1)}
              disabled={currentPage === totalPages}
              className="inset-ring inset-ring-gray-300 dark:inset-ring-gray-700 relative inline-flex items-center rounded-r-md px-2 py-2 text-gray-400 hover:bg-gray-50 focus:z-20 focus:outline-offset-0 disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-white/5"
            >
              <span className="sr-only">Next</span>
              <ChevronRightIcon aria-hidden="true" className="size-5" />
            </button>
          </nav>
        </div>
      </div>
    </div>
  );
};

export default TailwindPagination;
