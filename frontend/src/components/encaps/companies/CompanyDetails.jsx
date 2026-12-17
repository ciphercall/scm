import React from "react";
import { KeyValuePair } from "../employees/EmployeeDetails";
import defaultVector from "../../../assets/images/avatar/no-image.svg";


const CompanyImage = ({ imageUrl }) => {
  const handleImageError = (e) => {
    // Set the src to the default vector image URL
    e.target.src = defaultVector;
  };
  return (
    <div className="inline-flex items-center">
      <img
        src={imageUrl}
        className="w-[100px] h-[100px] rounded-full object-cover mb-4 mx-4"
        alt="Notice"
        onError={handleImageError}
      />
    </div>
  );
};
const CompanyDetails = ({ details }) => {
  if (!details) {
    return <div>Loading...</div>;
  }
  return (
    <div className="text-left">
      <CompanyImage imageUrl={details?.image} />
      <KeyValuePair name={"Name (English)"} value={details?.nameEn} />
      <KeyValuePair name={"Name (Bangla)"} value={details?.nameBn} />
      <KeyValuePair name={"Slogan (English)"} value={details?.sloganEn} />
      <KeyValuePair name={"Slogan (Bangla)"} value={details?.sloganBn} />
      <KeyValuePair name={"Mobile"} value={details?.mobile} />
      <KeyValuePair name={"Phone"} value={details?.phone} />
      <KeyValuePair name={"Email"} value={details?.email} />
      <KeyValuePair name={"Website"} value={details?.website} />
      <KeyValuePair name={"TIN"} value={details?.tin} />
      <KeyValuePair name={"BIN"} value={details?.bin} />
      <KeyValuePair name={"Address (English)"} value={details?.addressEn} />
      <KeyValuePair name={"Address (Bangla)"} value={details?.addressBn} />
      <KeyValuePair name={"ComEx"} value={details?.comEx} />
      <KeyValuePair name={"Status"} value={details?.status} />
    </div>
  );
};

export default CompanyDetails;
