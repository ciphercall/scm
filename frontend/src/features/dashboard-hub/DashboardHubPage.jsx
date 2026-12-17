import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { ScmAccessScopeNotice } from "@/components/scm";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import { DashboardFilterProvider } from "./context/DashboardFilterContext";
import DashboardFilterBar from "./components/DashboardFilterBar";
import DashboardTabNav from "./components/DashboardTabNav";
import DashboardTabPanel from "./components/DashboardTabPanel";
import useDashboardMeta from "./hooks/useDashboardMeta";
import { TAB_ICONS } from "./config/tabLayouts";

export default function DashboardHubPage() {
  const { user } = useSelector((state) => state.auth);
  const [searchParams, setSearchParams] = useSearchParams();
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canShowAny([
    permissions.dashboardHub.read,
    permissions.scmDashboard.read,
    permissions.stockManagement.read,
    permissions.accDashboard.read,
    permissions.scmReport.read,
  ]);
  const { meta, loading, error } = useDashboardMeta();
  const tabs = meta?.tabs || [];
  const [activeTab, setActiveTab] = useState(searchParams.get("tab") || "");

  useEffect(() => {
    if (!tabs.length) {
      return;
    }
    const queryTab = searchParams.get("tab");
    const resolved = tabs.find((tab) => tab.key === queryTab)?.key || tabs[0]?.key;
    if (resolved && resolved !== activeTab) {
      setActiveTab(resolved);
    }
  }, [tabs, searchParams, activeTab]);

  const handleTabChange = (tabKey) => {
    setActiveTab(tabKey);
    setSearchParams({ tab: tabKey });
  };

  const activeTabMeta = tabs.find((tab) => tab.key === activeTab) || tabs[0];

  if (!canRead) {
    return <ScmAccessScopeNotice title="Dashboard Hub" message="You do not have permission to view the dashboard." />;
  }

  if (loading) {
    return <p className="p-6 text-slate-400">Loading dashboard…</p>;
  }

  if (error) {
    return <p className="p-6 text-rose-300">{error}</p>;
  }

  if (!tabs.length) {
    return (
      <ScmAccessScopeNotice
        title="Dashboard Hub"
        message="No dashboard tabs are assigned to your role. Contact an administrator."
      />
    );
  }

  return (
    <DashboardFilterProvider defaultRange={meta?.defaultRange}>
      <div className="space-y-5 rounded-3xl  shadow-2xl md:p-6
     border border-slate-200 bg-white p-4 dark:border-slate-700/60 dark:bg-slate-900/50
      ">
        <DashboardFilterBar
          title={`${activeTabMeta?.label || "SCM"} Dashboard`}
          icon={activeTabMeta?.icon || TAB_ICONS[activeTabMeta?.key]}
        />
        <DashboardTabNav tabs={tabs} activeTab={activeTabMeta?.key} onChange={handleTabChange} />
        <DashboardTabPanel tab={activeTabMeta?.key} sections={activeTabMeta?.sections} />
      </div>
    </DashboardFilterProvider>
  );
}
