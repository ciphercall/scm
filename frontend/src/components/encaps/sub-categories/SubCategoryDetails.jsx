import React from "react";
import { KeyValuePair } from "../employees/EmployeeDetails";

const SubCategoryDetails = ({ details }) => {
  if (!details) {
    return <div>Loading...</div>;
  }
  return (
    <div className="text-left">
      <KeyValuePair
        name={"SubCategory Name"}
        value={details?.subCategoryName}
      />
      <KeyValuePair name={"SubCategory Prefix"} value={details?.sPrefix} />
      <KeyValuePair name={"Category"} value={details?.category?.name} />
      <KeyValuePair name={"Description"} value={details?.description} />
      <KeyValuePair value={details?.crBy} name="Created By" />
      <KeyValuePair value={details?.appBy} name="Approved By" />
      <KeyValuePair value={details?.status} name="Status" />
    </div>
  );
};

export default SubCategoryDetails;
