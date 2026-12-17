import React from "react";
import KeyValuePair from "@/components/ui/KeyValuePair";
import Loading from "@/components/Loading";
import PermissionsList from "./PermissionsList";
import ApprovalCapabilitiesList from "@/components/common/ApprovalCapabilitiesList";
import { Link, useParams } from 'react-router-dom';
import Button from '@/components/ui/Button';

const RoleDetails = ({ details }) => {
  if (!details) {
    return <Loading />;
  }
  return (<>
   
    <div className="text-left">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-4">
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
      <div className="mt-6">
        <h6 className="mb-3 text-sm font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
          Approval Capabilities
        </h6>
        <ApprovalCapabilitiesList assignments={details?.approvalCapabilities || []} />
      </div>
    </div>
    </>);
};

export default RoleDetails;
