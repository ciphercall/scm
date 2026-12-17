import { useState, useEffect } from "react";
import Card from "@/components/ui/Card";
import Th from "@/components/ui/print-table/Th";
import Td from "@/components/ui/print-table/Td";

// Services
import EmployeeService from "@/services/EmployeeService";
import { Link, useSearchParams } from "react-router-dom";
import Button from "@/components/ui/Button";
import Select from "@/components/ui/Select";

import LetterHead from "@/components/encaps/print/LetterHead";

const columns = [
  "ID",
  "Employee ID",
  "Name",
  "Date of Joining",
  "Image",
  "Email",
  "Phone Number",
  "Family Number",
  "NID",
  "Passport",
  "Date of Birth",
  "Gender",
  "Marital Status",
  "Blood Group",
  "Current Address",
  "Permanent Address",
  "Status",
];

const PrintEmployees = () => {
  // Employees list
  const [employees, setEmployees] = useState([]);

  // This gets the params from URL
  const [searchParams] = useSearchParams();

  // Filtering states
  const [status, setStatus] = useState("");

  async function getAll(sp = null) {
    try {
      // Declare variables like this
      let filterEmployeeId,
        filterEmployeeFirstName,
        filterPhoneNumber,
        filterEmail,
        filterStatus,
        start,
        end;
      // if sp exists then take the values conditionally
      if (sp) {
        filterEmployeeId = sp.get("filterEmployeeId");
        filterEmployeeFirstName = sp.get("filterEmployeeFirstName");
        filterPhoneNumber = sp.get("filterPhoneNumber");
        filterEmail = sp.get("filterEmail");
        filterStatus = sp.get("filterStatus");
        start = sp.get("start");
        end = sp.get("end");
      }

      const data = await new EmployeeService().getAll(
        filterEmployeeId,
        filterEmployeeFirstName,
        filterPhoneNumber,
        filterEmail,
        filterStatus,
        start,
        end,
      );
      setEmployees(data);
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
        <Link to="/employees">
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
            { label: "Approved", value: "approved" },
            { label: "Declined", value: "declined" },
            { label: "Pending", value: "pending" },
            { label: "Terminated", value: "terminated" },
          ]}
          className="my-4"
        />
      </div>

      <h4 className="">Employees</h4>
      <table className="mt-4 min-w-full table-fixed border-collapse border border-slate-600 dark:border-slate-700">
        <thead>
          <tr>
            {columns.map((column, i) => (
              <Th key={i}>{column}</Th>
            ))}
          </tr>
        </thead>
        <tbody className="bg-white print:bg-white print:bg-opacity-80">
          {employees
            ?.filter((emp) => filterConditions(emp))
            .map((emp, i) => (
              <tr key={i}>
                <Td>{emp.id}</Td>
                <Td>{emp.emp_id}</Td>
                <Td>
                  {emp.first_name} {emp.last_name}
                </Td>
                <Td>{emp.doj}</Td>
                <Td>
                  <img src={emp.image} />
                </Td>
                <Td>{emp.email}</Td>
                <Td>{emp.phone_number}</Td>
                <Td>{emp.family_number}</Td>
                <Td>{emp.nid}</Td>
                <Td>{emp.passport}</Td>
                <Td>{emp.dob}</Td>
                <Td>{emp.gender}</Td>
                <Td>{emp.marital_status}</Td>
                <Td>{emp.blood_group}</Td>
                <Td>{emp.current_address}</Td>
                <Td>{emp.permanent_address}</Td>
                <Td>{emp.status}</Td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
};

export default PrintEmployees;
