import clsx from "clsx";

const TABLE = ({ children, className }) => {
  return (
    <div className="overflow-x-auto rounded-lg border border-gray-200 shadow-sm dark:border-green-500">
      <table
        className={clsx(
          "min-w-full table-fixed border-collapse border border-gray-300 dark:border-gray-600",
          className,
        )}
      >
        {children}
      </table>
    </div>
  );
};

const THEAD = ({ children, className }) => {
  return (
    <thead
      className={clsx(
        "bg-gradient-to-tl from-green-300 via-teal-400 to-green-300 dark:from-emerald-700 dark:via-green-500/80 dark:to-emerald-800",
        className,
      )}
    >
      {children}
    </thead>
  );
};

const TH = ({ children, className }) => {
  return (
    <th
      className={clsx(
        "border border-gray-300 px-4 py-4 text-left text-sm font-medium uppercase tracking-wider text-gray-50 dark:border-gray-600",
        className || "text-xs",
      )}
    >
      {children}
    </th>
  );
};

const TBODY = ({ children, className }) => {
  return (
    <tbody
      className={clsx(
        "divide-y divide-gray-200 bg-white dark:divide-gray-700 dark:bg-gray-900",
        className,
      )}
    >
      {children}
    </tbody>
  );
};

const HTR = ({ children, className }) => {
  return <tr className={className}>{children}</tr>;
};

const BTR = ({ children, className, onClick }) => {
  return (
    <tr
      className={clsx(
        "transition-colors duration-150 hover:bg-gray-50 dark:hover:bg-gray-800",
        className,
      )}
        onClick={onClick}
    >
      {children}
    </tr>
  );
};

const TD = ({ children, className }) => {
  return (
    <td
      className={clsx(
        "whitespace-nowrap border border-gray-300 px-2 text-sm text-gray-700 dark:border-gray-600 dark:text-gray-300",
        className || "py-4",
      )}
    >
      {children}
    </td>
  );
};

export { TABLE, THEAD, TH, TBODY, BTR, TD, HTR };
