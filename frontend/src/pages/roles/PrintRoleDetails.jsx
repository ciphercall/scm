import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Icon from "@/components/ui/Icon";
import Card from "@/components/ui/Card";
import BasicArea from "../chart/appex-chart/BasicArea";
import Button from "../../components/ui/Button";
import dayjs from "dayjs";
import RoleService from "@/services/RoleService";
import KeyValuePair from "@/components/ui/KeyValuePair";
import LetterHead from "@/components/encaps/print/LetterHead";
import PermissionsList from "@/components/encaps/roles/PermissionsList";

const PrintRoleDetails = () => {
  const params = useParams();
  const { id } = params;

  function print() {
    window.print();
  }
  // const [role, setRole] = useState(null);
  const [details, setDetails] = useState(null);

  async function getOne(id) {
    try {
      const data = await new RoleService().getOne(id);
      setDetails(data);
    } catch (err) {
      console.log(err);
    }
  }

  useEffect(() => {
    getOne(id);
  }, []);

  return (
    <>
      <div className="text-left">
        <LetterHead />
        <div className="flex gap-4 print:hidden">
          <Button
            onClick={() => print()}
            text={"print"}
            icon={"heroicons:printer"}
            className="btn-sm bg-success-600"
            textColor="text-black"
          />
          <Link to="/roles">
            <Button
              text="Back"
              icon="heroicons:arrow-left"
              className="btn-sm bg-primary-600"
              textColor="text-black"
            />
          </Link>
        </div>
        <br />
        <div className="text-left">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-2">
            <div className="col-span-1">
              <KeyValuePair name={"Name"} value={details?.roleName} />
              <KeyValuePair
                name={"Description"}
                value={details?.description || "No description provided."}
              />
            </div>
          </div>
          <div className="">
            <PermissionsList
              permissions={details?.permissions?.map((perm) => ({
                permissionId: Number(perm?.permissionId),
                permissionName: perm?.permissionName,
              }))}
            />
          </div>
        </div>{" "}
      </div>
    </>
  );
};

export default PrintRoleDetails;
