import { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { getScmRoutePrefetchEntry, normalizePrefetchPath } from "@/prefetch/scmRouteManifest";
import { useRoutePrefetch } from "@/prefetch/RoutePrefetchContext";

function resolvePathTarget(target) {
  if (typeof target === "string") {
    return target;
  }

  return target?.pathname || "";
}

// export default function usePrefetchNavigate() {
//   const navigate = useNavigate();
//   const { warmRoute } = useRoutePrefetch();

//   return useCallback((target, options = {}) => {
//     const prefetchPath = normalizePrefetchPath(options.prefetchPath || resolvePathTarget(target));

//     if (prefetchPath && getScmRoutePrefetchEntry(prefetchPath)) {
//       warmRoute(prefetchPath, {
//         source: options.source || "programmatic-navigation",
//         force: options.force,
//         params: options.params,
//         perPage: options.perPage,
//         startPage: options.startPage,
//       }).catch(() => {
//         // Navigation must continue even if warmup fails.
//       });
//     }

//     navigate(target, options.navigateOptions);
//   }, [navigate, warmRoute]);
// }



export default function usePrefetchNavigate() {
  const navigate = useNavigate();
  const { warmRoute } = useRoutePrefetch();

  return useCallback((target, options = {}) => {
    const path = resolvePathTarget(target);

    const prefetchPath = normalizePrefetchPath(
      options.prefetchPath || path
    );

    if (prefetchPath && getScmRoutePrefetchEntry(prefetchPath)) {
      warmRoute(prefetchPath, {
        source: options.source || "programmatic-navigation",
        force: options.force,
        params: options.params,
        perPage: options.perPage,
        startPage: options.startPage,
      }).catch(() => {});
    }

    if (options.newTab) {
      window.open(path, "_blank");
    } else {
      navigate(target, options.navigateOptions);
    }
  }, [navigate, warmRoute]);
}