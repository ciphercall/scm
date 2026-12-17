import permissions from "@/constant/permissions";

export const actions = [
  {
    name: "status",
    icon: "heroicons-outline:cog",
    value: "status",
    // permission: permissions.vendor.status,
  },
  {
    name: "edit",
    icon: "heroicons:pencil-square",
    value: "edit",
    // permission: permissions.vendor.update,
  },
  {
    name: "view",
    icon: "heroicons-outline:eye",
    value: "view",
    // permission: permissions.vendor.read,
  },
  {
    name: "delete",
    icon: "heroicons-outline:trash",
    value: "delete",
    // permission: permissions.vendor.delete,
  },
];
