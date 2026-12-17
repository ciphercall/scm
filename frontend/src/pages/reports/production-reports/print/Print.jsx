import React from "react";
const Receipt = React.forwardRef(function Receipt(
  { data, selectedSector, poweredBy, landscape, view, printLevel, badge },
  ref,
) {
  if (!data) return null;

  return (
    <div
      ref={ref}
      id="receipt"
      className="text-md mx-auto w-full border-gray-300 bg-white p-4 text-gray-900"
    >
      {(poweredBy === "ইনভয়েস" || poweredBy === "চালান") && <></>}

      {/* delivery  print */}
      {/*{printLevel && (*/}
      {/*  */}
      {/*)}*/}
    </div>
  );
});

export default Receipt;
