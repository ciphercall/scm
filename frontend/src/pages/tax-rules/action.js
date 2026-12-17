import permissions from "@/constant/permissions";

export const actions = [
  {
    name: "status",
    icon: "heroicons-outline:cog",
    value: "status",
    // permission: permissions.tax.status,
  },
  {
    name: "edit",
    icon: "heroicons:pencil-square",
    value: "edit",
    // permission: permissions.tax.update,
  },
  {
    name: "view",
    icon: "heroicons-outline:eye",
    value: "view",
    // permission: permissions.tax.read,
  },
  {
    name: "delete",
    icon: "heroicons-outline:trash",
    value: "delete",
    // permission: permissions.tax.delete,
  },

  
];
