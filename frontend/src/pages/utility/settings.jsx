import React from "react";
import Icon from "@/components/ui/Icon";
import { Link } from "react-router-dom";

const sections = [
  {
    eyebrow: "Workspace",
    title: "Core Masters",
    description: "Open the live organization and master-data settings used across the system.",
    accent: "from-sky-500/20 via-cyan-500/10 to-white",
    icon: "heroicons:building-office-2",
    links: [
      { label: "Sales Point", path: "/sectors" },
      { label: "Companies", path: "/companies" },
      { label: "Departments", path: "/departments" },
      { label: "Designations", path: "/designations" },
    ],
  },
  {
    eyebrow: "Commercial",
    title: "Operational Settings",
    description: "Jump into the active finance and sales setup hubs instead of the older placeholder tiles.",
    accent: "from-emerald-500/20 via-teal-500/10 to-white",
    icon: "heroicons:cog-6-tooth",
    links: [
      { label: "Account Setting", path: "/accsetting" },
      { label: "Sales Setting", path: "/salesetting" },
      { label: "Tax Rules", path: "/tax-rules" },
      { label: "Freight Rules", path: "/fright-rules" },
    ],
  },
  {
    eyebrow: "Administration",
    title: "Access & Governance",
    description: "Reach the user, role, permission, and activity surfaces from one updated settings page.",
    accent: "from-violet-500/20 via-indigo-500/10 to-white",
    icon: "heroicons:shield-check",
    links: [
      { label: "Permissions", path: "/permissions" },
      { label: "Roles", path: "/roles" },
      { label: "Users", path: "/users" },
      { label: "Log Activity", path: "/log-activity" },
    ],
  },
];

const Settings = () => {
  return (
    <div className="space-y-6 p-6">
      <section className="relative overflow-hidden rounded-[32px] border border-slate-200/80 bg-[radial-gradient(circle_at_top_left,_rgba(14,165,233,0.18),_transparent_28%),radial-gradient(circle_at_bottom_right,_rgba(16,185,129,0.16),_transparent_24%),linear-gradient(135deg,_rgba(255,255,255,0.98),_rgba(248,250,252,0.95))] p-6 shadow-[0_24px_70px_-44px_rgba(15,23,42,0.45)] dark:border-slate-700/80 dark:bg-[radial-gradient(circle_at_top_left,_rgba(14,165,233,0.14),_transparent_26%),radial-gradient(circle_at_bottom_right,_rgba(16,185,129,0.12),_transparent_22%),linear-gradient(135deg,_rgba(15,23,42,0.97),_rgba(30,41,59,0.94))] sm:p-8">
        <div className="relative max-w-3xl">
          <div className="inline-flex rounded-full bg-white/80 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-sky-700 shadow-sm ring-1 ring-slate-200/70 backdrop-blur dark:bg-slate-900/75 dark:text-sky-300 dark:ring-slate-700/70">
            Settings Workspace
          </div>
          <h1 className="mt-4 text-3xl font-black tracking-tight text-slate-900 dark:text-white sm:text-4xl">
            Configure the live masters, access rules, and setup hubs without the old placeholder cards.
          </h1>
          <p className="mt-3 text-sm leading-7 text-slate-600 dark:text-slate-300">
            This page now points to mounted routes only and groups operational, accounting, and governance areas in a clearer structure.
          </p>
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-3">
        {sections.map((section) => (
          <div
            key={section.title}
            className={`rounded-[28px] border border-slate-200/80 bg-gradient-to-br ${section.accent} p-5 shadow-[0_22px_55px_-40px_rgba(15,23,42,0.55)] dark:border-slate-700/80 dark:from-slate-900 dark:via-slate-900 dark:to-slate-800`}
          >
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-sm dark:bg-slate-100 dark:text-slate-900">
                <Icon icon={section.icon} className="text-xl" />
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                  {section.eyebrow}
                </div>
                <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                  {section.title}
                </h2>
              </div>
            </div>
            <p className="mt-4 text-sm leading-6 text-slate-600 dark:text-slate-300">
              {section.description}
            </p>
            <div className="mt-5 space-y-2">
              {section.links.map((link) => (
                <Link
                  key={link.path}
                  to={link.path}
                  className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white/80 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:-translate-y-0.5 hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-200 dark:hover:border-sky-500/40"
                >
                  <span>{link.label}</span>
                  <Icon icon="heroicons:arrow-up-right" className="text-base" />
                </Link>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default Settings;
