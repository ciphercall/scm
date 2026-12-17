import React, { useCallback, useMemo } from "react";
import { NavLink } from "react-router-dom";
import { useRoutePrefetch } from "@/prefetch/RoutePrefetchContext";
import {
  getScmRoutePrefetchEntry,
  normalizePrefetchPath,
} from "@/prefetch/scmRouteManifest";

export default function PrefetchNavLink({
  to,
  prefetchPath,
  onMouseEnter,
  onFocus,
  onPointerDown,
  onClick,
  children,
  ...rest
}) {
  const { warmRoute } = useRoutePrefetch();
  const normalizedPath = useMemo(
    () => normalizePrefetchPath(prefetchPath || (typeof to === "string" ? to : to?.pathname || "")),
    [prefetchPath, to],
  );
  const canWarm = Boolean(getScmRoutePrefetchEntry(normalizedPath));

  const warmFromIntent = useCallback((source) => {
    if (!canWarm) {
      return;
    }

    warmRoute(normalizedPath, { source }).catch(() => {
      // Navigation still falls back to the normal route request path.
    });
  }, [canWarm, normalizedPath, warmRoute]);

  return (
    <NavLink
      to={to}
      onMouseEnter={(event) => {
        warmFromIntent("hover");
        onMouseEnter?.(event);
      }}
      onFocus={(event) => {
        warmFromIntent("focus");
        onFocus?.(event);
      }}
      onPointerDown={(event) => {
        warmFromIntent("pointerdown");
        onPointerDown?.(event);
      }}
      onClick={(event) => {
        warmFromIntent("click");
        onClick?.(event);
      }}
      {...rest}
    >
      {children}
    </NavLink>
  );
}