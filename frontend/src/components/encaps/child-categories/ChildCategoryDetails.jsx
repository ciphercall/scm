import React from "react";
import { KeyValuePair } from "../employees/EmployeeDetails";

const ChildCategoryDetails = ({ details }) => {
  if (!details) {
    return <div>Loading...</div>;
  }
  return (
    <div className="text-left">
      <KeyValuePair
        name={"ChildCategory Name"}
        value={details?.childCategoryName}
      />
      <KeyValuePair name={"ChildCategory Prefix"} value={details?.chPrefix} />
      <KeyValuePair
        name={"SubCategory"}
        value={details?.subCategory?.subCategoryName}
      />
      <KeyValuePair name={"Description"} value={details?.description} />
      <KeyValuePair value={details?.crBy} name="Created By" />
      <KeyValuePair value={details?.appBy} name="Approved By" />
      <KeyValuePair value={details?.status} name="Status" />
    </div>
  );
};

export default ChildCategoryDetails;
