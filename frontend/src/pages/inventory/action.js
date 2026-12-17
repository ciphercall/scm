import permissions from "@/constant/permissions";

export const actions = [
  {
    name: "status",
    icon: "heroicons-outline:cog",
    value: "status",
    // permission: permissions.sbu.status,
  },
  {
    name: "edit",
    icon: "heroicons:pencil-square",
    value: "edit",
    // permission: permissions.sbu.update,
  },
  {
    name: "view",
    icon: "heroicons-outline:eye",
    value: "view",
    // permission: permissions.sbu.read,
  },
  {
    name: "delete",
    icon: "heroicons-outline:trash",
    value: "delete",
    // permission: permissions.sbu.delete,
  },
];
