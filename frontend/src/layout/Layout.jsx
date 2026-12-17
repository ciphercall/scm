import React, { useEffect, Suspense, Fragment, useMemo, useRef, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Header from "@/components/partials/header";
import Sidebar from "@/components/partials/sidebar";
import Settings from "@/components/partials/settings";
import useWidth from "@/hooks/useWidth";
import useSidebar from "@/hooks/useSidebar";
import useContentWidth from "@/hooks/useContentWidth";
import useMenulayout from "@/hooks/useMenulayout";
import useMenuHidden from "@/hooks/useMenuHidden";
import Footer from "@/components/partials/footer";
import Breadcrumbs from "@/components/ui/Breadcrumbs";
import MobileMenu from "../components/partials/sidebar/MobileMenu";
import useMobileMenu from "@/hooks/useMobileMenu";
import MobileFooter from "@/components/partials/footer/MobileFooter";
import { ToastContainer } from "react-toastify";
import { useSelector } from "react-redux";
import Loading from "@/components/Loading";
// Phase D3 perf: framer-motion no longer needed in this layout (page transition removed).
import AuthService from "@/services/AuthService";
import { logOut } from "@/store/api/auth/authSlice";
import { useDispatch } from "react-redux";
// import MaintenanceSidebar from "@/components/partials/maintenanceSidebar/index.jsx";
import Renderer from "@/components/ui/authorization/Renderer.jsx";
import permissions from "@/constant/permissions.js";
import QuickSetting from "@/components/partials/QuickSetting/index.jsx";
import AuthorizationService from "@/services/AuthorizationService";
import { menuItems } from "@/constant/data";
import { getScmRoutePrefetchEntry, normalizePrefetchPath } from "@/prefetch/scmRouteManifest";
import { useRoutePrefetch } from "@/prefetch/RoutePrefetchContext";
import { prefetchFoundationPack, preloadTopRouteModules } from "@/prefetch/scmBootstrap";

function collectAccessibleScmWarmPaths(items = [], authorizationService, userPermissions = [], accumulator = new Map()) {
  items.forEach((item) => {
    if (!item) {
      return;
    }

    if (item.child && Array.isArray(item.child)) {
      collectAccessibleScmWarmPaths(item.child, authorizationService, userPermissions, accumulator);
      return;
    }

    if (item.multi_menu && Array.isArray(item.multi_menu)) {
      collectAccessibleScmWarmPaths(item.multi_menu, authorizationService, userPermissions, accumulator);
      return;
    }

    const targetPath = item.childlink || item.link || item.multiLink;

    if (!targetPath) {
      return;
    }

    if (item.permission && !authorizationService.canRender([item.permission], userPermissions)) {
      return;
    }

    const normalizedPath = normalizePrefetchPath(targetPath);

    const warmableEntry = getScmRoutePrefetchEntry(normalizedPath);

    if (warmableEntry) {
      const nextPriority = Number(warmableEntry.priority) || 0;
      const existingPriority = accumulator.get(normalizedPath);

      if (existingPriority === undefined || nextPriority > existingPriority) {
        accumulator.set(normalizedPath, nextPriority);
      }
    }
  });

  return Array.from(accumulator.entries())
    .sort((leftEntry, rightEntry) => rightEntry[1] - leftEntry[1])
    .map(([path]) => path);
}

const Layout = () => {
  const { width, breakpoints } = useWidth();
  const desktopBreakpoint = Number(breakpoints.lg);
  const [collapsed] = useSidebar();
  const location = useLocation();
  const { isAuth, user } = useSelector((state) => state.auth);
  const { warmRoute } = useRoutePrefetch();
  const warmupFingerprintRef = useRef("");

  const dispatch = useDispatch();
  const authorizationService = useMemo(() => new AuthorizationService(), []);

  useEffect(() => {
    if (!new AuthService().validateToken()) {
      dispatch(logOut());
    }
  }, [dispatch]);
  const switchHeaderClass = () => {
    if (menuType === "horizontal" || menuHidden) {
      return "ltr:ml-0 rtl:mr-0";
    } else if (collapsed) {
      return "ltr:ml-[72px] rtl:mr-[72px]";
    } else {
      return "ltr:ml-[248px] rtl:mr-[248px]";
    }
  };
  // content width
  const [contentWidth] = useContentWidth();
  const [menuType] = useMenulayout();
  const [menuHidden] = useMenuHidden();
  // mobile menu
  const [mobileMenu, setMobileMenu] = useMobileMenu();
  const nodeRef = useRef(null);
  const accessibleScmWarmPaths = useMemo(
    () => collectAccessibleScmWarmPaths(menuItems, authorizationService, user?.permissions || []),
    [authorizationService, user?.permissions],
  );
  const accessibleScmWarmPathKey = useMemo(
    () => accessibleScmWarmPaths.join("|"),
    [accessibleScmWarmPaths],
  );

  // Post-login bootstrap (June 2026 cross-tab fast loading):
  // 1) Foundation pack → localStorage for selectors across tabs
  // 2) Landing route warm (login-primary)
  // 3) Top 3 menu routes: module preload + summary only (login-immediate)
  useEffect(() => {
    if (!isAuth || !user?.id) {
      warmupFingerprintRef.current = "";
      return undefined;
    }

    const landingPath = normalizePrefetchPath(location.pathname || "/");
    const fingerprint = `${user.id}:${landingPath}:${accessibleScmWarmPathKey}`;

    if (warmupFingerprintRef.current === fingerprint) {
      return undefined;
    }

    warmupFingerprintRef.current = fingerprint;

    prefetchFoundationPack();

    preloadTopRouteModules(accessibleScmWarmPaths, { excludePath: landingPath });

    const landingEntry = getScmRoutePrefetchEntry(landingPath);

    if (landingEntry) {
      warmRoute(landingPath, { source: "login-primary" }).catch(() => {
        // Background warmups should never block authenticated navigation.
      });
    }

    accessibleScmWarmPaths
      .filter((path) => path !== landingPath)
      .slice(0, 3)
      .forEach((path) => {
        warmRoute(path, { source: "login-immediate" }).catch(() => {
          // Background warmups should never block authenticated navigation.
        });
      });

    return undefined;
  }, [accessibleScmWarmPathKey, accessibleScmWarmPaths, isAuth, location.pathname, user?.id, warmRoute]);

  return (
    <>
      <ToastContainer style={{ zIndex: 100000 }} />
      <Header className={width >= desktopBreakpoint ? switchHeaderClass() : ""} />
      {menuType === "vertical" && width >= desktopBreakpoint && !menuHidden && (
        <Sidebar />
      )}

      <MobileMenu
        className={`${
          width < desktopBreakpoint && mobileMenu
            ? "visible left-0 z-[9999] opacity-100"
            : "invisible left-[-300px] z-[-999] opacity-0"
        }`}
      />
      {/* mobile menu overlay*/}
      {width < desktopBreakpoint && mobileMenu && (
        <div
          className="overlay fixed inset-0 z-[999] bg-slate-900/50 opacity-100 backdrop-blur-sm backdrop-filter"
          onClick={() => setMobileMenu(false)}
        ></div>
      )}
      <Settings />
      <QuickSetting />
      {/* <Renderer
        permissions={
          permissions.maintenance.sideManu
            ? [permissions.maintenance.sideManu]
            : []
        }
      >
        {location.pathname === "/create-maintenance" && <MaintenanceSidebar />}
      </Renderer> */}
      <div
        className={`content-wrapper min-w-0 max-w-full transition-all duration-150 ${
          width > 1280 ? switchHeaderClass() : ""
        }`}
      ></div>
      <div
        className={`content-wrapper min-w-0 max-w-full transition-all duration-150 ${
          width >= desktopBreakpoint ? switchHeaderClass() : ""
        }`}
      >
        {/* md:min-h-screen will h-full*/}
        <div className="page-content page-min-height min-w-0 max-w-full">
          <div
            className={
              contentWidth === "boxed"
                ? "container mx-auto min-w-0 max-w-full"
                : "container-fluid min-w-0 max-w-full"
            }
          >
            <Suspense fallback={<Loading />}>
              {/* Phase D3 perf: dropped framer-motion page transition wrapper.
                  The 50px translate + 500ms ease eased nothing but bundle size
                  and pinned framer-motion in the initial layout chunk. Plain
                  div keeps navigation feeling instant. */}
              <div key={location.pathname} className="min-w-0 max-w-full">
                <Breadcrumbs />
                {<Outlet />}
              </div>
            </Suspense>
          </div>
        </div>
      </div>
      {width < breakpoints.md && <MobileFooter />}
      {width > breakpoints.md && (
        <Footer className={width >= desktopBreakpoint ? switchHeaderClass() : ""} />
      )}
    </>
  );
};

export default Layout;