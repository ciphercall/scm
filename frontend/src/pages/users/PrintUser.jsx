import { useState, useEffect } from "react";
import Card from "@/components/ui/Card";
import Th from "@/components/ui/print-table/Th";
import Td from "@/components/ui/print-table/Td";

// Services
import UserService from "@/services/UserService";
import { Link, useSearchParams } from "react-router-dom";
import Button from "@/components/ui/Button";
import LetterHead from "@/components/encaps/print/LetterHead";
import EmployeeService from "@/services/EmployeeService";

const columns = [
  "ID",
  "Name",
  "Username",
  "Email",
  "Sup Admin",
  "Admin",
  "Banned",
  "U Type",
  "Emp Name",
  "Company",
  "Department",
  "Designation",
  "Sectors",
  "Roles",
  "Status",
];

const PrintUser = () => {
  const [users, setUsers] = useState([]);

  // This gets the params from URL
  const [searchParams] = useSearchParams();

  async function getAll(sp = null) {
    try {
      let filterUserName, filterEmail, filterEmployee;

      // if sp exists then take the values conditionally
      if (sp) {
        filterUserName = sp.get("filterUserName");
        filterEmail = sp.get("filterEmail");
        filterEmployee = sp.get("filterEmployee");
      }
      const data = await new UserService().getAll(
        filterUserName,
        filterEmail,
        filterEmployee,
      );
      setUsers(data);
    } catch (err) {
      console.log(err);
    }
  }

  function print() {
    window.print();
  }

  // Runs once, to get data
  useEffect(() => {
    // Call with params from URL
    getAll(searchParams);
  }, []);

  return (
    <div>
      <LetterHead />

      <div className="flex gap-4 print:hidden">
        <Button
          onClick={() => print()}
          text={"print"}
          icon={"heroicons:printer"}
          className="btn-sm bg-success-600"
          textColor="text-black"
        />
        <Link to="/users">
          <Button
            text={"Go Back"}
            icon={"heroicons:arrow-left"}
            className="btn-sm bg-primary-600"
            textColor="text-black"
          />
        </Link>
      </div>

      <table className="mt-4 min-w-full table-fixed border-collapse border border-slate-600 dark:border-slate-700">
        <thead>
          <tr>
            {columns.map((column, i) => (
              <Th key={i}>{column}</Th>
            ))}
          </tr>
        </thead>
        <tbody className="bg-white">
          {users.map((usr, i) => (
            <tr key={i}>
              <Td>{usr.id}</Td>
              <Td>{usr.name}</Td>
              <Td>{usr.username}</Td>
              <Td>{usr.email}</Td>
              <Td>{usr.isSuperAdmin ? "Yes" : "No"}</Td>
              <Td>{usr.isAdmin ? "Yes" : "No"}</Td>
              <Td>{usr.isBanned ? "Yes" : "No"}</Td>
              <Td>{usr?.employeeId ? "Employee" : "System Administrator"}</Td>
              <Td>{usr?.employeeName || "Na"}</Td>
              <Td>{usr?.employee?.company?.name || "N/A"}</Td>
              <Td>{usr?.employee?.department?.name || "N/A"}</Td>
              <Td>{usr?.employee?.designation?.name || "N/A"}</Td>
              <Td>{usr.sectors.map((sector) => sector.name).join(", ")}</Td>
              <Td>
                {usr?.roles?.map((role) => role.roleName).join(", ") || "N/A"}
              </Td>
              {/* <Td>{usr?.status}</Td> */}
              <Td>{!!Number(usr?.status) ? "Active" : "Inactive"}</Td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default PrintUser;
