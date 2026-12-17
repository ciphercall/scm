import ScmFoundationService from "@/services/ScmFoundationService";
import { getScmRoutePrefetchEntry, normalizePrefetchPath } from "@/prefetch/scmRouteManifest";
import { createLoginWarmupPlan } from "@/prefetch/prefetchPolicy";
import { describeError } from "@/lib/errorEnvelope";
import { notifyError } from "@/lib/toast";

let foundationPackPromise = null;

export function prefetchFoundationPack() {
  if (foundationPackPromise) {
    return foundationPackPromise;
  }

  const service = new ScmFoundationService();
  foundationPackPromise = service
    .getFoundationPack()
    .catch((error) => {
      // Master data drives every dropdown; a silent failure looks like an empty
      // app. Report it once instead of swallowing it.
      const described = describeError(error, { action: "load master data" });
      if (described.kind !== "auth") {
        notifyError(
          `Master data could not be loaded (${described.message}). Some filters and dropdowns will be empty.`,
          { id: "foundation-pack" },
        );
      }
      return null;
    })
    .finally(() => {
    foundationPackPromise = null;
  });

  return foundationPackPromise;
}

export function preloadTopRouteModules(paths = [], { excludePath = "" } = {}) {
  const normalizedExclude = normalizePrefetchPath(excludePath);
  const plan = createLoginWarmupPlan(
    paths.filter((path) => normalizePrefetchPath(path) !== normalizedExclude),
    { immediateLimit: 3 },
  );

  plan.immediatePaths.forEach((path) => {
    const entry = getScmRoutePrefetchEntry(path);

    if (!entry?.preloadModule) {
      return;
    }

    entry.preloadModule().catch(() => {
      // Background preload should never block navigation.
    });
  });

  return plan;
}
