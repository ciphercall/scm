import { lazy } from "react";

export function createLazyRoute(loader) {
  let loadPromise;

  const preload = () => {
    if (!loadPromise) {
      loadPromise = Promise.resolve().then(loader);
    }

    return loadPromise;
  };

  const LazyRouteComponent = lazy(preload);
  LazyRouteComponent.preload = preload;

  return LazyRouteComponent;
}

export default createLazyRoute;