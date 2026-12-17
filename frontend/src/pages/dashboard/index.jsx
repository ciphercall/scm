import { useEffect, useMemo, useRef } from "react";
import { useSelector } from "react-redux";

import QuarantineDashboard from "@/pages/quarantine-dashboard/index.jsx";
import InventoryStockDashboard from "@/pages/inventory-stock-dashboard/index.jsx";
import ProcurementDashboard from "@/pages/procurement-dashboard/index.jsx";
import OverviewDashboard from "@/pages/overview-dashboard/index.jsx";
import ProductionDashboard from "@/pages/production-dashboard/index.jsx";

import permissions from "@/constant/permissions";
import Renderer from "@/components/ui/authorization/Renderer.jsx";
import AuthorizationService from "@/services/AuthorizationService";
import { useGlobalStore } from "@/store/globalStore.js";
import TabBer from "@/pages/dashboard/TabBer.jsx";
import useSidebar from "@/hooks/useSidebar";

const TAB_CONFIG = [
  {
    value: "overview-dashboard",
    permission: permissions.dashboardHub?.tabOverview,
    component: <OverviewDashboard />,
  },
  {
    value: "procurement-receiving-dashboard",
    permission: permissions.dashboardHub?.tabProcurement,
    component: <ProcurementDashboard />,
  },
  {
    value: "inventory-stock-dashboard",
    permission: permissions.dashboardHub?.tabInventory,
    component: <InventoryStockDashboard />,
  },
  {
    value: "quarantine-dashboard",
    permission: permissions.dashboardHub?.tabRecovery,
    component: <QuarantineDashboard />,
  },
  {
    value: "production-dashboard",
    permission: permissions.dashboardHub?.tabProduction,
    component: <ProductionDashboard />,
  },
  {
    value: "accounts-dashboard",
    permission: permissions.dashboardHub?.tabAccounts,
    component: null,
  },
];

export default function Reports() {
  const activeTab = useGlobalStore((state) => state.activeTab);
  const setActiveTab = useGlobalStore((state) => state.setActiveTab);
  const isFirstRender = useRef(true);

  const [sidebarCollapsed, setSidebarCollapsed] = useSidebar();
  const sidebarCollapsedOnEnterRef = useRef(sidebarCollapsed);

  // ── Real permission source: Redux, same as Renderer.jsx ───────────────────
  const { user } = useSelector((state) => state.auth);
  const authSvc = useMemo(() => new AuthorizationService(), []);

  const hasAccess = (permKey) => {
    if (!permKey) return true;
    return authSvc.canRender([permKey], user?.permissions || []);
  };

  useEffect(() => {
    setSidebarCollapsed(true);
    return () => {
      setSidebarCollapsed(sidebarCollapsedOnEnterRef.current);
    };
  }, []);

  // ── Auto-fallback to first permitted tab if activeTab is unauthorized ─────
  useEffect(() => {
    const accessibleTabs = TAB_CONFIG.filter((tab) => hasAccess(tab.permission));
    const isCurrentTabAllowed = accessibleTabs.some((tab) => tab.value === activeTab);

    if (!isCurrentTabAllowed && accessibleTabs.length > 0) {
      setActiveTab(accessibleTabs[0].value);
    }
  }, [activeTab, user?.permissions, setActiveTab]);

  // ── Scroll to top smoothly on tab change ────────────────────────────
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [activeTab]);

  return (
    <div className="bg-slate-50 dark:bg-slate-900">
      <TabBer />

      <section className="flex-1 md:flex-[76%]">
        <div className="relative w-full px-0 py-3 sm:px-6">
          <div className="mt-6">
            {TAB_CONFIG.map(({ value, permission, component }) => (
              <div
                key={value}
                style={{
                  display: activeTab === value ? "block" : "none",
                }}
              >
                <Renderer permissions={[permission]}>
                  {component}
                </Renderer>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}