const statusColors = {
  pending: {
    bg: "bg-yellow-500/10 dark:bg-yellow-900/30",
    text: "text-yellow-700 dark:text-yellow-400",
    ring: "ring-1 ring-yellow-500/30",
  },
  completed: {
    bg: "bg-green-500 dark:bg-green-900/30",
    text: "text-white dark:text-green-400",
    ring: "inset-ring-green-500/30",
  },
  delivered: {
    bg: "bg-green-500 dark:bg-green-900/30",
    text: "text-white dark:text-green-400",
    ring: "inset-ring-green-500/30",
  },
  approved: {
    bg: "bg-purple-500 dark:bg-purple-900/30",
    text: "text-white dark:text-purple-400",
    ring: "inset-ring-purple-500/30",
  },
  declined: {
    bg: "bg-red-500 dark:bg-red-900/30",
    text: "text-white dark:text-red-400",
    ring: "inset-ring-red-500/30",
  },
  cancelled: {
    bg: "bg-red-500 dark:bg-red-500/50",
    text: "text-white dark:text-gray-100",
    ring: "inset-ring-gray-500/30",
  },
  default: {
    bg: "bg-gray-500 dark:bg-gray-900/30",
    text: "text-white dark:text-gray-400",
    ring: "inset-ring-gray-500/30",
  },
  due: {
    bg: "bg-red-500 dark:bg-red-900/30",
    text: "text-white dark:text-red-400",
    ring: "inset-ring-red-500/30",
  },
  paid: {
    bg: "bg-green-500 dark:bg-green-900/30",
    text: "text-white dark:text-green-400",
    ring: "inset-ring-green-500/30",
  },
  partial: {
    bg: "bg-yellow-500 dark:bg-yellow-900/30",
    text: "text-white dark:text-yellow-400",
    ring: "inset-ring-yellow-500/30",
  },
  Reject: {
    bg: "bg-red-500 dark:bg-red-900/30",
    text: "text-white dark:text-red-400",
    ring: "inset-ring-red-500/30",
  },
  active: {
    bg: "bg-green-500 dark:bg-green-900/30",
    text: "text-white dark:text-green-400",
    ring: "inset-ring-green-500/30",
  },
  maintenance: {
    bg: "bg-orange-500 dark:bg-orange-900/30",
    text: "text-white dark:text-orange-400",
    ring: "inset-ring-orange-500/30",
  },
  inactive: {
    bg: "bg-gray-400 dark:bg-gray-800/30",
    text: "text-white dark:text-gray-400",
    ring: "inset-ring-gray-400/30",
  },
  retired: {
    bg: "bg-blue-500 dark:bg-blue-900/30",
    text: "text-white dark:text-blue-400",
    ring: "inset-ring-blue-500/30",
  },
  expired: {
    bg: "bg-red-500 dark:bg-red-900/30",
    text: "text-white dark:text-red-400",
    ring: "inset-ring-red-500/30",
  },
  valid: {
    bg: "bg-green-500 dark:bg-green-900/30",
    text: "text-white dark:text-green-400",
    ring: "inset-ring-green-500/30",
  },
  unknown: {
    bg: "bg-gray-500 dark:bg-gray-900/30",
    text: "text-white dark:text-gray-400",
    ring: "inset-ring-gray-500/30",
  },
  open: {
    bg: "bg-blue-500/10 dark:bg-blue-900/30", // Blue for "open"
    text: "text-blue-700 dark:text-blue-400",
    ring: "ring-1 ring-blue-500/30",
  },
  in_progress: {
    bg: "bg-yellow-500/10 dark:bg-yellow-900/30", // Keep yellow but lighter for progress
    text: "text-yellow-700 dark:text-yellow-400",
    ring: "ring-1 ring-yellow-500/30",
  },
  billed: {
    bg: "bg-purple-500/10 dark:bg-purple-900/30", // Purple for billed
    text: "text-purple-700 dark:text-purple-400",
    ring: "ring-1 ring-purple-500/30",
  },
  draft: {
    bg: "bg-teal-500/10 dark:bg-teal-900/30",
    text: "text-teal-700 dark:text-teal-400",
    ring: "ring-1 ring-teal-500/30",
  },
  // draft: {
  //   bg: "bg-amber-500/10 dark:bg-amber-900/30",
  //   text: "text-amber-700 dark:text-amber-400",
  //   ring: "ring-1 ring-amber-500/30",
  // },
  booked: {
    bg: "bg-green-500/10 dark:bg-green-900/30", // Green for booked
    text: "text-green-700 dark:text-green-400",
    ring: "ring-1 ring-green-500/30",
  },
  intransit: {
    bg: "bg-yellow-500/10 dark:bg-yellow-900/30", // Yellow for inTransit
    text: "text-yellow-700 dark:text-yellow-400",
    ring: "ring-1 ring-yellow-500/30",
  },
  archived: {
    bg: "bg-gray-500/10 dark:bg-gray-900/30", // Gray for archived
    text: "text-gray-700 dark:text-gray-400",
    ring: "ring-1 ring-gray-500/30",
  },
};

export default statusColors;
