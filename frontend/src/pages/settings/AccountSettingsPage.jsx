import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Icon from "@/components/ui/Icon";
import ManagementWorkspace from "@/components/admin/ManagementWorkspace";
import ScmFilterBar from "@/components/scm/ScmFilterBar";
import { InputField, SearchableSelect } from "@/components/ui/FromField";

const sections = [
  {
    title: "Chart of Accounts",
    description: "Maintain account classes, groups, sub-groups, and ledger names.",
    links: [
      { label: "Account Class", path: "/acc-class" },
      { label: "Account Group", path: "/acc-groups" },
      { label: "Account SubGroup", path: "/acc-sub-groups" },
      { label: "Ledger Names", path: "/acc-ledger-names" },
    ],
  },
  {
    title: "Banking & Payments",
    description: "Manage bank, payment, and received-payment reporting surfaces.",
    links: [
      { label: "Bank Lists", path: "/bank-lists" },
      { label: "Payment Types", path: "/p-types" },
      { label: "Payment Received", path: "/pr-infos" },
      { label: "Payment Receive Report", path: "/payment-receive-reports" },
      { label: "Payment Payable", path: "/pp-infos" },
    ],
  },
  {
    title: "Commercial Rules",
    description: "Open the currently supported commercial configuration masters.",
    links: [
      { label: "Tax Rules", path: "/tax-rules" },
      { label: "Freight Rules", path: "/fright-rules" },
      { label: "QC Parameters", path: "/qc-para" },
    ],
  },
];

export default function AccountSettingsPage() {
  const [search, setSearch] = useState("");
  const [activeGroup, setActiveGroup] = useState("");
  const groupOptions = useMemo(
    () => sections.map((section) => ({ label: section.title, value: section.title })),
    [],
  );
  const filteredSections = useMemo(() => {
    const lowered = search.trim().toLowerCase();
    return sections
      .filter((section) => !activeGroup || section.title === activeGroup)
      .map((section) => ({
        ...section,
        links: section.links.filter(
          (link) =>
            !lowered ||
            link.label.toLowerCase().includes(lowered) ||
            section.title.toLowerCase().includes(lowered),
        ),
      }))
      .filter((section) => section.links.length > 0);
  }, [search, activeGroup]);
  const totalGroups = sections.length;
  const totalLinks = sections.reduce((count, section) => count + section.links.length, 0);

  return (
    <ManagementWorkspace
      tone="sky"
      eyebrow="Settings"
      title="Account Settings"
      description="Keep accounting, banking, and commercial configuration surfaces grouped in one updated workspace instead of the older placeholder landing screen."
      metrics={[
        { label: "Setup Groups", value: totalGroups },
        { label: "Active Links", value: totalLinks },
        { label: "Coverage", value: "Finance + Commercial" },
      ]}
    >
      <ScmFilterBar
        title="Account Settings Filters"
        description="Find configuration pages quickly with searchable settings groups."
        onSearch={() => {}}
        onReset={() => {
          setSearch("");
          setActiveGroup("");
        }}
      >
        <InputField
          type="text"
          placeholder="Search setting links"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <SearchableSelect
          options={groupOptions}
          value={activeGroup}
          onChange={(event) => setActiveGroup(event.target.value)}
          placeholder="Filter by group"
        />
      </ScmFilterBar>
      <div className="grid gap-4 md:gap-5 xl:grid-cols-3">
        {filteredSections.map((section) => (
          <section
            key={section.title}
            className="rounded-[24px] border border-slate-200/80 bg-white/95 p-4 shadow-[0_24px_55px_-36px_rgba(15,23,42,0.45)] sm:p-5 dark:border-slate-700/80 dark:bg-slate-900/90"
          >
            <div className="inline-flex rounded-full bg-sky-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-sky-700 dark:bg-sky-950/50 dark:text-sky-300">
              {section.links.length} entries
            </div>
            <h2 className="mt-4 text-lg font-semibold text-slate-900 dark:text-slate-100">
              {section.title}
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
              {section.description}
            </p>
            <div className="mt-4 grid gap-2">
              {section.links.map((link) => (
                <Link
                  key={link.path}
                  to={link.path}
                  className="flex min-h-[60px] items-center justify-between gap-3 rounded-2xl border border-slate-200 px-4 py-3 text-sm font-medium text-slate-700 transition hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700 dark:border-slate-700 dark:text-slate-200 dark:hover:border-sky-500/40 dark:hover:bg-slate-800"
                >
                  <span className="pr-2">{link.label}</span>
                  <Icon icon="heroicons:arrow-up-right" className="shrink-0 text-base" />
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    </ManagementWorkspace>
  );
}