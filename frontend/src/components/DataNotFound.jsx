import { FaceFrownIcon } from "@heroicons/react/24/outline";

export const DataNotFound = () => {
  return (
    <div className="flex flex-col items-center justify-center py-10">
      <FaceFrownIcon className="mx-auto h-16 w-16 text-slate-400" />
      <p className="mt-2 text-center text-slate-500">No records found.</p>
    </div>
  );
};
