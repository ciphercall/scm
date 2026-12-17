import { useState, useEffect } from "react";
import Card from "@/components/ui/Card";
import Th from "@/components/ui/print-table/Th";
import Td from "@/components/ui/print-table/Td";

// Services
import { Link, useSearchParams } from "react-router-dom";
import Button from "@/components/ui/Button";
import LetterHead from "@/components/encaps/print/LetterHead";
import ZoneService from "@/services/ZoneService";

const columns = ["ID", "District", "Zone Name", "Zonal InCharge", "Note"];

const PrintZone = () => {
  // zone list
  const [zones, setZones] = useState([]);

  // This gets the params from URL
  const [searchParams] = useSearchParams();

  async function getAll(sp = null) {
    try {
      // Declare variables like this
      let filterZoneName, filterZonalInCharge;
      // if sp exists then take the values conditionally
      if (sp) {
        filterZoneName = sp.get("filterZoneName");
        filterZonalInCharge = sp.get("filterZonalInCharge");
      }
      const data = await new ZoneService().getAll(
        filterZoneName,
        filterZonalInCharge,
      );
      setZones(data);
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
        <Link to="/zones">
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
          {zones.map((zn, i) => (
            <tr key={i}>
              <Td>{zn.id}</Td>
              <Td>{zn?.districts?.map((dis) => dis?.name)?.join(", ")}</Td>
              <Td>{zn.zoneName}</Td>
              <Td>{zn.zonalInCharge}</Td>
              <Td>{zn.note}</Td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default PrintZone;
