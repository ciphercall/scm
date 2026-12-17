import NameValue from "./NameValue";
import dayjs from "dayjs";

// change prop name to data
const DealerData = ({ data }) => {
  console.log("Expand", data);

  return (
    <div>
      <h1 className="my-4 px-4 text-xl">Dealer Data</h1>

      <div
        className="grid grid-cols-7 border border-gray-300 px-4"
        style={{ fontSize: "smaller" }}
      >
        <NameValue name="Trade Name Bn" value={data?.tradeNameBn} />
        <NameValue name="Contact Person" value={data?.contactPerson} />

        {/* <NameValue
          name='Is Form Farm'
          value={!!Number(data?.isFromFarm) ? 'Farm' : 'Not Farm'}
        /> */}
        <NameValue name="Address" value={data?.address} />
        <NameValue name="Address Bn" value={data?.addressBn} />
        <NameValue name="Shipping Address" value={data?.shippingAddress} />
        <NameValue name="Zone" value={data?.zone} />
        <NameValue name="Division" value={data?.division} />
        <NameValue name="District" value={data?.district} />
        <NameValue name="Upazila" value={data?.upazila} />
        <NameValue name="Guarantor" value={data?.guarantor} />
        <NameValue name="Guarantor Person" value={data?.guarantorPerson} />
        <NameValue name="Partner Type" value={data?.dealerType} />
        <NameValue name="ReferenceBy" value={data?.referenceBy} />
      </div>
    </div>
  );
};

export default DealerData;
