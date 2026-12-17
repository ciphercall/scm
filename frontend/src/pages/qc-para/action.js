import permissions from "@/constant/permissions";

export const actions = [
  {
    name: "status",
    icon: "heroicons-outline:cog",
    value: "status",
    // permission: permissions.qcpara.status,
  },
  {
    name: "edit",
    icon: "heroicons:pencil-square",
    value: "edit",
    // permission: permissions.qcpara.update,
  },
  {
    name: "view",
    icon: "heroicons-outline:eye",
    value: "view",
    // permission: permissions.qcpara.read,
  },
  {
    name: "delete",
    icon: "heroicons-outline:trash",
    value: "delete",
    // permission: permissions.qcpara.delete,
  },
];
