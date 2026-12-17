import React from "react";

const Signature = ({ name, className }) => {
  return (
    <div
      className={`min-h-[100px] flex flex-col justify-end items-center ${className}`}
    >
      <span className="border-t border-black-500 pt-1 text-center w-1/2">
        {name}
      </span>
    </div>
  );
};

export default Signature;
