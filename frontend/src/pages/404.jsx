import React from "react";
import { Link, useNavigate } from "react-router-dom";

import ErrorImage from "@/assets/images/all-img/404-2.svg";

function Error() {
  const navigate = useNavigate();

  return (
    <div className="flex min-h-screen flex-col items-center justify-center py-20 text-center dark:bg-slate-900">
      <img src={ErrorImage} alt="" />
      <div className="mx-auto mt-12 w-full max-w-[546px]">
        <h4 className="mb-4 text-slate-900">Page not found</h4>
        <div className="mb-10 text-base font-normal dark:text-white">
          The page you are looking for might have been removed had its name
          changed or is temporarily unavailable.
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-[300px] gap-3">
        {/* 🔙 Back Button */}
        <button
          onClick={() => navigate(-2)}
          className="btn btn-outline block w-full text-center dark:border-white dark:text-white"
        >
          Go Back
        </button>

        {/* 🏠 Home Button */}
        <Link
          to="/"
          className="btn btn-dark block w-full text-center dark:bg-slate-800"
        >
          Home
        </Link>
      </div>
    </div>
  );
}

export default Error;
