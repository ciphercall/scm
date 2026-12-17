import React from "react";

export const KeyValuePair = ({ name, value }) => {
  return (
    <div className="grid grid-cols-2 px-4 py-2">
      <div className="font-bold">{name}</div>
      <div className="">{value}</div>
    </div>
  );
};

const CategoryDetails = ({ details }) => {
  if (!details) {
    return <div>Loading...</div>;
  }
  return (
    <div className="text-left">
      <KeyValuePair value={details?.name} name="Category Name" />
      <KeyValuePair value={details?.cPrefix} name="Category Prefix" />
      <KeyValuePair value={details?.company?.nameEn} name="Company" />
      <KeyValuePair value={details?.note} name="Note" />
      <KeyValuePair value={details?.crBy} name="Created By" />
      <KeyValuePair value={details?.appBy} name="Approved By" />
      <KeyValuePair value={details?.status} name="Status" />
    </div>
  );
};

export default CategoryDetails;
