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
const ProductDetails = ({ details }) => {
  if (!details) {
    return <div>Loading...</div>;
  }
  return (
    <div className="text-left">
      <CompanyImage imageUrl={details?.image} />
      <KeyValuePair name={"Product Id"} value={details?.productId} />
      <KeyValuePair name={"Product Name"} value={details?.productName} />
      <KeyValuePair name={"Category"} value={details?.category?.name} />
      <KeyValuePair name={"Supplier"} value={details?.supplier?.supplierName} />
      <KeyValuePair name={"Price"} value={details?.price} />
      <KeyValuePair name={"Quantity"} value={details?.quantity} />
      <KeyValuePair name={"Description"} value={details?.description} />
      <KeyValuePair value={details?.crBy} name='Created By' />
      <KeyValuePair value={details?.appBy} name='Approved By' />
      <KeyValuePair name={"Status"} value={details?.status} />
    </div>
  );
};

export default ProductDetails;
