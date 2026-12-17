import ScmStatusBadge from "@/components/scm/ScmStatusBadge";

export default function StatusBadge({ status, options, onClick, className = "" }) {
  const label = options?.find?.((opt) => opt.value === status)?.label;

  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex cursor-pointer border-0 bg-transparent p-0 ${className}`}
    >
      <ScmStatusBadge status={status} label={label} />
    </button>
  );
}
