import { useState, useEffect } from "react";
import Card from "@/components/ui/Card";
import Th from "@/components/ui/print-table/Th";
import Td from "@/components/ui/print-table/Td";

// Services
import { Link, useSearchParams } from "react-router-dom";
import Button from "@/components/ui/Button";
import Select from "@/components/ui/Select";

import LetterHead from "@/components/encaps/print/LetterHead";
import DealerService from "@/services/DealerService";

const columns = [
  "ID",
  "P Code",
  "Tr Name",
  // 'Trade N',
  // 'Trade N Bn',
  // 'C Person',
  "Contact",
  "O Balance",
  "Address",
  // 'Add Bn',
  // 'Shipp Add',
  // 'Zone',
  // 'Division',
  // 'District',
  // 'Upazila',
  "S Person",
  "Email",
  "Trade No",
  "Due",
  // 'Is DueAble',
  // 'Due Limit',
  "Guarantor",
  // 'Guarantor Per',
  // 'Guarantor By Check',
  "Partner Group",
  "Ref By",
  "Status",
];

const PrintDealers = () => {
  // Employees list
  const [dealers, setDealers] = useState([]);

  // This gets the params from URL
  const [searchParams] = useSearchParams();

  // Filtering states
  const [status, setStatus] = useState("");

  async function getAll(sp = null) {
    try {
      // Declare variables like this
      let filterDealerCode,
        filterTradeName,
        filterPhone,
        filterZone,
        filterDistrict,
        filterDealerType,
        filterDealerGroup,
        filterStatus;

      // if sp exists then take the values conditionally
      if (sp) {
        filterDealerCode = sp.get("filterDealerCode");
        filterTradeName = sp.get("filterTradeName");
        filterPhone = sp.get("filterPhone");
        filterZone = sp.get("filterZone");
        filterDistrict = sp.get("filterDistrict");
        filterDealerType = sp.get("filterDealerType");
        filterDealerGroup = sp.get("filterDealerGroup");
        filterStatus = sp.get("filterStatus");
      }

      //const data = await new DealerService().getAll(
      const response = await new DealerService().getAll(
        filterDealerCode,
        filterTradeName,
        filterPhone,
        filterZone,
        filterDistrict,
        filterDealerType,
        filterDealerGroup,
        filterStatus,
      );
      //setDealers(data);
      setDealers(response.mergedData);
    } catch (err) {
      console.log(err);
    }
  }

  function print() {
    window.print();
  }

  // For filtering
  function filterConditions(item) {
    return item?.status?.toLowerCase()?.includes(status?.toLowerCase());
  }

  // Runs once, to get data
  useEffect(() => {
    // Call with params from URL
    getAll(searchParams);
  }, []);

  return (
    <div>
      {/* <div className='bg-center bg-no-repeat bg-watermark'> */}
      <LetterHead />

      <div className="flex gap-4 print:hidden">
        <Button
          onClick={() => print()}
          text={"print"}
          icon={"heroicons:printer"}
          className="btn-sm bg-success-600"
          textColor="text-black"
        />
        <Link to="/dealers">
          <Button
            text={"Go Back"}
            icon={"heroicons:arrow-left"}
            className="btn-sm bg-primary-600"
            textColor="text-black"
          />
        </Link>
      </div>
      <h6 className="my-4 print:hidden">Filter</h6>
      <div className="grid gap-4 rounded-lg border border-primary-500 px-4 py-2 sm:grid-cols-1 md:grid-cols-4 lg:grid-cols-6 print:hidden">
        <Select
          placeholder="Status"
          label={"Status"}
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          options={[
            { label: "Active", value: "active" },
            { label: "Inactive", value: "inactive" },
            // { label: 'Pending', value: 'pending' },
          ]}
          className="my-4"
        />
      </div>
      <h5 className="text-center">Partner Details</h5>
      <table className="mt-4 min-w-full table-fixed border-collapse border border-slate-600 dark:border-slate-700">
        <thead>
          <tr>
            {columns.map((column, i) => (
              <Th key={i}>{column}</Th>
            ))}
          </tr>
        </thead>
        <tbody className="bg-white print:bg-white print:bg-opacity-80">
          {dealers
            ?.filter((del) => filterConditions(del))
            .map((del, i) => (
              <tr key={i}>
                <Td>{del.id}</Td>
                <Td>{del.dealerCode}</Td>
                <Td>
                  <strong>TN:</strong>
                  {del.tradeName || "N/A"} <br /> <strong>TN(B):</strong>
                  {del.tradeNameBn || "N/A"}
                </Td>
                <Td>
                  <strong>CP:</strong>
                  {del.contactPerson || "N/A"} <br /> <strong>Ph:</strong>
                  {del.phone || "N/A"}
                </Td>
                {/* <Td>{del.employeeName || 'N/A'}</Td> */}
                <Td>{del.openingBalance || "N/A"}</Td>
                <Td>
                  <strong>A:</strong>
                  {del.address || "N/A"} <br /> <strong>A(B):</strong>
                  {del.addressBn || "N/A"} <br /> <strong>SA:</strong>
                  {del.shippingAddress || "N/A"} <br />
                  <strong>Z:</strong>
                  {del?.zone?.zoneName || "N/A"} <br /> <strong>Dv:</strong>
                  {del?.division?.name || "N/A"} <br /> <strong>Ds:</strong>
                  {del?.district?.name || "N/A"} <br /> <strong>Up:</strong>
                  {del?.upazila?.name || "N/A"}
                </Td>
                <Td>{del.employeeName || "N/A"}</Td>
                <Td>{del.email || "N/A"}</Td>
                <Td>{del.tradeLicenseNo || "N/A"}</Td>
                <Td>
                  <strong>D:</strong>
                  {del?.isDueable
                    ? "DueAble"
                    : "Not DueAble" || "N/A"} <br /> <strong>DL:</strong>
                  {del.dueLimit || "N/A"}
                </Td>
                <Td>
                  <strong>G:</strong>
                  {del.guarantor || "N/A"} <br /> <strong>GP:</strong>
                  {del.guarantorPerson || "N/A"} <br /> <strong>Ch-No:</strong>
                  {del?.guarantorByCheck?.checkNumber || "N/A"}
                  <br />
                  <strong>BN:</strong>
                  {del?.guarantorByCheck?.bankName || "N/A"}
                </Td>
                <Td>{del.dealerGroup || "N/A"}</Td>
                <Td>{del.referenceBy || "N/A"}</Td>
                <Td>{del.status || "N/A"}</Td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
};

export default PrintDealers;
