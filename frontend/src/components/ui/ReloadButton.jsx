import { ArrowPathIcon } from "@heroicons/react/16/solid";
import clsx from "clsx";

export default function ReloadButton({ reloading, onClick, className }) {
  return (
    <button type="button" onClick={onClick} disabled={reloading}>
      <ArrowPathIcon
        className={clsx(
          "h-8 w-8 text-amber-500 hover:text-amber-600",
          className,
          reloading && "animate-spin",
        )}
      />
    </button>
  );
}
