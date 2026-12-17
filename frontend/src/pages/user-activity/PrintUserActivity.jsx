import { useState, useEffect } from "react";
import Card from "@/components/ui/Card";
import Th from "@/components/ui/print-table/Th";
import Td from "@/components/ui/print-table/Td";

// Services
import UserActivityService from "@/services/UserActivityService";
import { Link, useSearchParams } from "react-router-dom";
import Button from "@/components/ui/Button";
import LetterHead from "@/components/encaps/print/LetterHead";

const columns = [
  "ID",
  "U Id",
  "U Name",
  "Module",
  "Message",
  "Created At",
  "Updated At",
];

const PrintUserActivity = () => {
  // User Activity list
  const [useractivities, setUserActivities] = useState([]);

  // This gets the params from URL
  const [searchParams] = useSearchParams();

  async function getAll(sp = null) {
    try {
      // Declare variables like this
      let userId, userName, filterModuleName;
      // if sp exists then take the values conditionally
      if (sp) {
        userId = sp.get("userId");
        userName = sp.get("userName");
        filterModuleName = sp.get("filterModuleName");
      }

      const data = await new UserActivityService().getAll(
        userId,
        userName,
        filterModuleName,
      );
      setUserActivities(data);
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
        <Link to="/user-activity">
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
          {useractivities.map((uap, i) => (
            <tr key={i}>
              <Td>{uap.id}</Td>
              <Td>{uap.user_id}</Td>
              <Td>{uap.user_name}</Td>
              <Td>{uap.module_name}</Td>
              <Td>{uap.message}</Td>
              <Td>{uap.created_at}</Td>
              <Td>{uap.updated_at}</Td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default PrintUserActivity;
