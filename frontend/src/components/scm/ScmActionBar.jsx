import React from "react";
import Icon from "@/components/ui/Icon";

/**
 * Consistent action button row used across all SCM detail/form pages.
 * Renders a flex row of action buttons that adapts to mobile.
 */

function ScmActionButton({
  icon,
  label,
  onClick,
  variant = "primary",
  disabled = false,
  type = "button",
  title,
  ...rest
}) {
  const base =
    "inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium shadow-sm transition-all disabled:cursor-not-allowed disabled:opacity-50";

  const variants = {
    primary:
      "bg-gradient-to-r from-green-500 to-green-600 text-white hover:from-green-600 hover:to-green-700",
    secondary:
      "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-700 dark:text-slate-200 dark:hover:bg-slate-600",
    danger:
      "bg-gradient-to-r from-red-500 to-red-600 text-white hover:from-red-600 hover:to-red-700",
    warning:
      "bg-gradient-to-r from-amber-500 to-amber-600 text-white hover:from-amber-600 hover:to-amber-700",
    info: "bg-gradient-to-r from-sky-500 to-blue-600 text-white hover:from-sky-600 hover:to-blue-700",
  };

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`${base} ${variants[variant] || variants.primary}`}
      {...rest}
    >
      {icon && <Icon icon={icon} className="text-sm" />}
      {/* <span className="hidden sm:inline">{label}</span> */}
      <span>{label}</span>
    </button>
  );
}

export default function ScmActionBar({ children }) {
  return (
    <div className="flex flex-wrap items-center gap-2 ml-3">{children}</div>
  );
}

export { ScmActionButton };
