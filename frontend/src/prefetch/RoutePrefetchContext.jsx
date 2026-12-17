import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSelector } from "react-redux";
import {
  buildPrefetchWindowPages,
  getScmRoutePrefetchEntry,
  matchScmRoutePrefetchEntryByRequestPath,
  normalizePrefetchPath,
} from "@/prefetch/scmRouteManifest";
import {
  extractObservedRequestDetails,
  subscribeToObservedGetRequests,
} from "@/prefetch/routeRequestTracker";
import {
  canStartPrefetchJob,
  createPrefetchMetricState,
  createPrefetchRuntimePolicy,
  isBackgroundPrefetchSource,
  notePrefetchSource,
  recordPrefetchMetricEvent,
  resolvePrefetchJobPriority,
  snapshotPrefetchMetrics,
} from "@/prefetch/prefetchPolicy";

const MAX_CONCURRENT_PREFETCH_JOBS = 3;
const ROUTE_WARM_FRESH_MS = 15 * 1000;

const RoutePrefetchContext = createContext(null);

function serializeError(error) {
  if (!error) {
    return "Route warmup failed.";
  }

  return error?.message || String(error);
}

export function RoutePrefetchProvider({ children }) {
  const { user } = useSelector((state) => state.auth);
  const [routeStates, setRouteStates] = useState({});
  const routeStateRef = useRef(new Map());
  const queuedJobsRef = useRef([]);
  const activeJobsRef = useRef(0);
  const activeBackgroundJobsRef = useRef(0);
  const sequenceRef = useRef(0);
  const inFlightRoutesRef = useRef(new Map());
  const lastObservedRequestsRef = useRef(new Map());
  const runtimePolicyRef = useRef(null);
  const prefetchMetricsRef = useRef(null);

  if (!runtimePolicyRef.current) {
    runtimePolicyRef.current = createPrefetchRuntimePolicy({
      maxConcurrentJobs: MAX_CONCURRENT_PREFETCH_JOBS,
    });
  }

  if (!prefetchMetricsRef.current) {
    prefetchMetricsRef.current = createPrefetchMetricState(runtimePolicyRef.current);
  }

  const updateQueueMetrics = useCallback(() => {
    const metrics = prefetchMetricsRef.current;

    if (!metrics) {
      return;
    }

    metrics.queue.activeJobs = activeJobsRef.current;
    metrics.queue.activeBackgroundJobs = activeBackgroundJobsRef.current;
    metrics.queue.queuedJobs = queuedJobsRef.current.length;
    metrics.queue.maxConcurrentJobs = runtimePolicyRef.current?.maxConcurrentJobs || MAX_CONCURRENT_PREFETCH_JOBS;
    metrics.queue.backgroundMaxConcurrentJobs = runtimePolicyRef.current?.backgroundMaxConcurrentJobs || 1;
    metrics.lastUpdatedAt = Date.now();
  }, []);

  const recordPrefetchEvent = useCallback((type, payload = {}) => {
    updateQueueMetrics();
    recordPrefetchMetricEvent(prefetchMetricsRef.current, type, payload);
  }, [updateQueueMetrics]);

  const setRouteState = useCallback((path, patch) => {
    const normalizedPath = normalizePrefetchPath(path);
    const current = routeStateRef.current.get(normalizedPath) || {};
    const next = { ...current, ...patch };

    routeStateRef.current.set(normalizedPath, next);
    setRouteStates((previous) => ({
      ...previous,
      [normalizedPath]: next,
    }));
  }, []);

  const pumpQueue = useCallback(() => {
    const maxConcurrentJobs = runtimePolicyRef.current?.maxConcurrentJobs || MAX_CONCURRENT_PREFETCH_JOBS;

    while (activeJobsRef.current < maxConcurrentJobs && queuedJobsRef.current.length > 0) {
      queuedJobsRef.current.sort((left, right) => {
        if (right.priority !== left.priority) {
          return right.priority - left.priority;
        }

        return left.sequence - right.sequence;
      });

      const nextJobIndex = queuedJobsRef.current.findIndex((job) => canStartPrefetchJob(job, {
        activeBackgroundJobs: activeBackgroundJobsRef.current,
        policy: runtimePolicyRef.current,
      }));

      if (nextJobIndex < 0) {
        break;
      }

      const [nextJob] = queuedJobsRef.current.splice(nextJobIndex, 1);
      const isBackgroundJob = isBackgroundPrefetchSource(nextJob.source);
      activeJobsRef.current += 1;
      activeBackgroundJobsRef.current += isBackgroundJob ? 1 : 0;
      recordPrefetchEvent("job:started", {
        basePriority: nextJob.basePriority,
        priority: nextJob.priority,
        sequence: nextJob.sequence,
        source: nextJob.source,
      });

      Promise.resolve()
        .then(nextJob.job)
        .then((value) => {
          prefetchMetricsRef.current.queue.completedJobs += 1;
          recordPrefetchEvent("job:completed", {
            basePriority: nextJob.basePriority,
            priority: nextJob.priority,
            sequence: nextJob.sequence,
            source: nextJob.source,
          });
          nextJob.resolve(value);
        })
        .catch((error) => {
          prefetchMetricsRef.current.queue.rejectedJobs += 1;
          recordPrefetchEvent("job:rejected", {
            basePriority: nextJob.basePriority,
            priority: nextJob.priority,
            sequence: nextJob.sequence,
            source: nextJob.source,
            error: serializeError(error),
          });
          nextJob.reject(error);
        })
        .finally(() => {
          activeJobsRef.current -= 1;
          activeBackgroundJobsRef.current -= isBackgroundJob ? 1 : 0;
          recordPrefetchEvent("job:settled", {
            basePriority: nextJob.basePriority,
            priority: nextJob.priority,
            sequence: nextJob.sequence,
            source: nextJob.source,
          });
          pumpQueue();
        });
    }
  }, [recordPrefetchEvent]);

  const enqueueJob = useCallback((job, options = {}) => {
    const source = options?.source || "unknown";
    const basePriority = Number(options?.priority) || 0;
    const priority = resolvePrefetchJobPriority(basePriority, source);

    return new Promise((resolve, reject) => {
      queuedJobsRef.current.push({
        job,
        resolve,
        reject,
        basePriority,
        priority,
        source,
        sequence: sequenceRef.current++,
      });
      prefetchMetricsRef.current.queue.enqueuedJobs += 1;
      recordPrefetchEvent("job:queued", {
        basePriority,
        priority,
        source,
      });

      pumpQueue();
    });
  }, [pumpQueue, recordPrefetchEvent]);

  const enqueueJobs = useCallback((jobs = [], options = {}) => {
    return Promise.allSettled(jobs.map((job) => enqueueJob(job, options)));
  }, [enqueueJob]);

  const getLastObservedRequest = useCallback((path) => {
    return lastObservedRequestsRef.current.get(normalizePrefetchPath(path)) || null;
  }, []);

  const getPrefetchMetrics = useCallback(() => {
    updateQueueMetrics();
    return snapshotPrefetchMetrics(prefetchMetricsRef.current);
  }, [updateQueueMetrics]);

  const warmRoute = useCallback(async (path, options = {}) => {
    const normalizedPath = normalizePrefetchPath(path);
    const entry = getScmRoutePrefetchEntry(normalizedPath);
    const source = options.source || "manual";

    if (!entry) {
      prefetchMetricsRef.current.routes.skippedMissing += 1;
      notePrefetchSource(prefetchMetricsRef.current, source);
      recordPrefetchEvent("route:skipped", {
        path: normalizedPath,
        source,
        reason: "missing-manifest-entry",
      });
      return null;
    }

    const existingPromise = inFlightRoutesRef.current.get(normalizedPath);

    if (existingPromise) {
      prefetchMetricsRef.current.routes.reusedInFlight += 1;
      notePrefetchSource(prefetchMetricsRef.current, source);
      recordPrefetchEvent("route:reused-in-flight", {
        path: normalizedPath,
        source,
      });
      return existingPromise;
    }

    const currentState = routeStateRef.current.get(normalizedPath);
    const freshnessAge = currentState?.lastCompletedAt
      ? Date.now() - currentState.lastCompletedAt
      : Number.POSITIVE_INFINITY;

    if (!options.force && freshnessAge < ROUTE_WARM_FRESH_MS) {
      prefetchMetricsRef.current.routes.skippedFresh += 1;
      notePrefetchSource(prefetchMetricsRef.current, source);
      recordPrefetchEvent("route:skipped", {
        path: normalizedPath,
        source,
        reason: "fresh",
        freshnessAge,
      });
      return currentState;
    }

    const startedAt = Date.now();

    setRouteState(normalizedPath, {
      status: "warming",
      error: "",
      lastStartedAt: Date.now(),
      source,
    });

    const routeParams = entry.getPathParams ? entry.getPathParams(normalizedPath) : {};

    const context = {
      user,
      routePath: normalizedPath,
      routeParams,
      params: options.params || {},
      perPage: options.perPage,
      startPage: options.startPage || 1,
      warmPageWindow: options.warmPageWindow === true,
      source,
    };
    const jobs = entry.buildWarmupJobs(context);
    prefetchMetricsRef.current.routes.started += 1;
    notePrefetchSource(prefetchMetricsRef.current, source);
    recordPrefetchEvent("route:started", {
      path: normalizedPath,
      source,
      priority: entry.priority,
      jobs: jobs.length,
    });

    const promise = enqueueJobs(jobs, { priority: entry.priority, source })
      .then((results) => {
        const rejected = results.filter((result) => result.status === "rejected");
        const elapsedMs = Date.now() - startedAt;

        if (rejected.length === results.length && rejected.length > 0) {
          throw rejected[0].reason;
        }

        if (rejected.length) {
          prefetchMetricsRef.current.routes.completedWithWarnings += 1;
        } else {
          prefetchMetricsRef.current.routes.completed += 1;
        }

        recordPrefetchEvent("route:completed", {
          path: normalizedPath,
          source,
          jobs: jobs.length,
          rejectedJobs: rejected.length,
          elapsedMs,
        });

        setRouteState(normalizedPath, {
          status: rejected.length ? "ready_with_warnings" : "ready",
          error: rejected.length ? serializeError(rejected[0].reason) : "",
          lastCompletedAt: Date.now(),
          lastDurationMs: elapsedMs,
        });

        return routeStateRef.current.get(normalizedPath) || null;
      })
      .catch((error) => {
        const elapsedMs = Date.now() - startedAt;
        prefetchMetricsRef.current.routes.failed += 1;
        recordPrefetchEvent("route:failed", {
          path: normalizedPath,
          source,
          elapsedMs,
          error: serializeError(error),
        });

        setRouteState(normalizedPath, {
          status: "error",
          error: serializeError(error),
          lastFailedAt: Date.now(),
          lastDurationMs: elapsedMs,
        });

        throw error;
      })
      .finally(() => {
        inFlightRoutesRef.current.delete(normalizedPath);
      });

    inFlightRoutesRef.current.set(normalizedPath, promise);
    return promise;
  }, [enqueueJobs, recordPrefetchEvent, setRouteState, user]);

  const prefetchPageWindow = useCallback(async (path, options = {}) => {
    const normalizedPath = normalizePrefetchPath(path);
    const entry = getScmRoutePrefetchEntry(normalizedPath);
    const source = options.source || "pagination";

    if (!entry?.pagination?.enabled) {
      prefetchMetricsRef.current.pageWindows.skipped += 1;
      recordPrefetchEvent("page-window:skipped", {
        path: normalizedPath,
        source,
        reason: "pagination-disabled",
      });
      return [];
    }

    const requestState = options.requestState || getLastObservedRequest(normalizedPath);

    if (!requestState) {
      prefetchMetricsRef.current.pageWindows.skipped += 1;
      recordPrefetchEvent("page-window:skipped", {
        path: normalizedPath,
        source,
        reason: "missing-observed-request",
      });
      return [];
    }

    const pages = Array.isArray(options.pages) && options.pages.length
      ? options.pages
      : buildPrefetchWindowPages(options.startPage || 1, entry.pagination.windowSize || 3);
    const boundedPages = Number.isFinite(Number(requestState.lastPage)) && Number(requestState.lastPage) > 0
      ? pages.filter((page) => Number(page) <= Number(requestState.lastPage))
      : pages;

    if (!boundedPages.length) {
      prefetchMetricsRef.current.pageWindows.skipped += 1;
      recordPrefetchEvent("page-window:skipped", {
        path: normalizedPath,
        source,
        reason: "no-pages",
      });
      return [];
    }

    const jobs = entry.buildPageJobs({
      user,
      params: requestState.params,
      perPage: requestState.perPage,
      pages: boundedPages,
      source,
    });

    prefetchMetricsRef.current.pageWindows.started += 1;
    notePrefetchSource(prefetchMetricsRef.current, source);
    recordPrefetchEvent("page-window:started", {
      path: normalizedPath,
      source,
      pages: boundedPages,
      jobs: jobs.length,
    });

    return enqueueJobs(jobs, { priority: entry.priority, source })
      .then((results) => {
        const rejected = results.filter((result) => result.status === "rejected");

        if (rejected.length) {
          prefetchMetricsRef.current.pageWindows.completedWithWarnings += 1;
        } else {
          prefetchMetricsRef.current.pageWindows.completed += 1;
        }

        recordPrefetchEvent("page-window:completed", {
          path: normalizedPath,
          source,
          pages: boundedPages,
          rejectedJobs: rejected.length,
        });

        return results;
      });
  }, [enqueueJobs, getLastObservedRequest, recordPrefetchEvent, user]);

  const notifyPageNavigation = useCallback((path, page) => {
    const normalizedPath = normalizePrefetchPath(path);
    const entry = getScmRoutePrefetchEntry(normalizedPath);

    if (!entry?.pagination?.enabled) {
      return;
    }

    const windowSize = entry.pagination.windowSize || 3;
    const numericPage = Number(page);

    if (!Number.isFinite(numericPage) || numericPage < 1 || numericPage % windowSize !== 0) {
      return;
    }

    const nextPages = buildPrefetchWindowPages(numericPage + 1, windowSize);

    prefetchPageWindow(normalizedPath, {
      pages: nextPages,
      source: "pagination-threshold",
    }).catch(() => {
      // Ignore route warmup failures here; the page still owns the normal request path.
    });
  }, [prefetchPageWindow]);

  useEffect(() => {
    return subscribeToObservedGetRequests((payload) => {
      const details = extractObservedRequestDetails(payload);
      const entry = matchScmRoutePrefetchEntryByRequestPath(details.pathname);

      if (!entry) {
        return;
      }

      lastObservedRequestsRef.current.set(entry.routePath, {
        params: details.params,
        currentPage: details.currentPage,
        perPage: details.perPage,
        lastPage: details.lastPage,
        total: details.total,
        observedAt: Date.now(),
      });
    });
  }, []);

  const value = useMemo(() => ({
    routeStates,
    warmRoute,
    prefetchPageWindow,
    notifyPageNavigation,
    getLastObservedRequest,
    getPrefetchMetrics,
  }), [getLastObservedRequest, getPrefetchMetrics, notifyPageNavigation, prefetchPageWindow, routeStates, warmRoute]);

  return (
    <RoutePrefetchContext.Provider value={value}>
      {children}
    </RoutePrefetchContext.Provider>
  );
}

export function useRoutePrefetch() {
  const context = useContext(RoutePrefetchContext);

  if (!context) {
    throw new Error("useRoutePrefetch must be used within a RoutePrefetchProvider");
  }

  return context;
}