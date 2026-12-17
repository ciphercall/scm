const DEBUG_STORAGE_KEY = "scm.prefetch.debug";
const MAX_RECENT_EVENTS = 80;
const LOGIN_IMMEDIATE_WARM_LIMIT = 4;
const LOGIN_IDLE_BATCH_SIZE = 2;
const LOGIN_IDLE_DELAY_MS = 1600;
const LOGIN_IDLE_TIMEOUT_MS = 5000;
const BACKGROUND_PREFETCH_SOURCES = new Set(["background", "idle", "login-background", "login-idle"]);
const SOURCE_PRIORITY_BOOSTS = {
  "action-button": 900,
  "workflow-action": 900,
  "row-click": 850,
  click: 800,
  navigation: 750,
  hover: 600,
  "pagination-threshold": 300,
  "login-primary": 250,
  "login-immediate": 150,
  manual: 100,
  "login-idle": -25,
  "login-background": -25,
};

function canUseWindow() {
  return typeof window !== "undefined";
}

function readStorageFlag(key) {
  if (!canUseWindow() || !window.localStorage) {
    return false;
  }

  try {
    const value = window.localStorage.getItem(key);
    return ["1", "true", "yes", "on"].includes(String(value || "").toLowerCase());
  } catch {
    return false;
  }
}

export function isPrefetchDebugEnabled() {
  return Boolean(import.meta.env.DEV && readStorageFlag(DEBUG_STORAGE_KEY));
}

export function getPrefetchDeviceHints() {
  if (typeof navigator === "undefined") {
    return {
      effectiveType: "unknown",
      saveData: false,
      downlink: null,
      rtt: null,
      deviceMemory: null,
      hardwareConcurrency: null,
      online: true,
    };
  }

  const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection || {};

  return {
    effectiveType: connection.effectiveType || "unknown",
    saveData: Boolean(connection.saveData),
    downlink: Number.isFinite(Number(connection.downlink)) ? Number(connection.downlink) : null,
    rtt: Number.isFinite(Number(connection.rtt)) ? Number(connection.rtt) : null,
    deviceMemory: Number.isFinite(Number(navigator.deviceMemory)) ? Number(navigator.deviceMemory) : null,
    hardwareConcurrency: Number.isFinite(Number(navigator.hardwareConcurrency)) ? Number(navigator.hardwareConcurrency) : null,
    online: navigator.onLine !== false,
  };
}

export function isSlowPrefetchConnection(deviceHints = {}) {
  const effectiveType = String(deviceHints.effectiveType || "").toLowerCase();
  const downlink = Number(deviceHints.downlink);
  const rtt = Number(deviceHints.rtt);

  return Boolean(
    deviceHints.saveData
      || effectiveType === "slow-2g"
      || effectiveType === "2g"
      || (Number.isFinite(downlink) && downlink > 0 && downlink < 1.5)
      || (Number.isFinite(rtt) && rtt >= 600),
  );
}

export function isLowResourcePrefetchDevice(deviceHints = {}) {
  const deviceMemory = Number(deviceHints.deviceMemory);
  const hardwareConcurrency = Number(deviceHints.hardwareConcurrency);

  return Boolean(
    (Number.isFinite(deviceMemory) && deviceMemory > 0 && deviceMemory <= 4)
      || (Number.isFinite(hardwareConcurrency) && hardwareConcurrency > 0 && hardwareConcurrency <= 4),
  );
}

export function resolvePrefetchMaxConcurrentJobs(deviceHints = {}, requestedMaxConcurrentJobs = 3) {
  const requestedMax = Math.max(1, Number(requestedMaxConcurrentJobs) || 3);

  if (deviceHints.online === false || deviceHints.saveData) {
    return 1;
  }

  if (isSlowPrefetchConnection(deviceHints)) {
    return 1;
  }

  if (isLowResourcePrefetchDevice(deviceHints)) {
    return Math.min(requestedMax, 2);
  }

  return requestedMax;
}

export function resolveBackgroundMaxConcurrentJobs(deviceHints = {}, maxConcurrentJobs = 3) {
  const safeMaxConcurrentJobs = Math.max(1, Number(maxConcurrentJobs) || 1);

  if (safeMaxConcurrentJobs <= 1) {
    return 1;
  }

  if (isSlowPrefetchConnection(deviceHints) || isLowResourcePrefetchDevice(deviceHints)) {
    return 1;
  }

  return Math.min(2, safeMaxConcurrentJobs - 1);
}

export function isBackgroundPrefetchSource(source = "") {
  const normalizedSource = String(source || "").toLowerCase();

  return BACKGROUND_PREFETCH_SOURCES.has(normalizedSource)
    || normalizedSource.endsWith("-background")
    || normalizedSource.endsWith("-idle");
}

export function resolvePrefetchJobPriority(priority = 0, source = "manual") {
  const basePriority = Number(priority) || 0;
  const normalizedSource = String(source || "manual").toLowerCase();
  const sourceBoost = SOURCE_PRIORITY_BOOSTS[normalizedSource] || 0;

  return basePriority + sourceBoost;
}

export function canStartPrefetchJob(job = {}, { activeBackgroundJobs = 0, policy = {} } = {}) {
  if (!isBackgroundPrefetchSource(job.source)) {
    return true;
  }

  const backgroundMaxConcurrentJobs = Math.max(1, Number(policy.backgroundMaxConcurrentJobs) || 1);
  return activeBackgroundJobs < backgroundMaxConcurrentJobs;
}

export function createPrefetchRuntimePolicy({ maxConcurrentJobs = 3 } = {}) {
  const deviceHints = getPrefetchDeviceHints();
  const adaptiveMaxConcurrentJobs = resolvePrefetchMaxConcurrentJobs(deviceHints, maxConcurrentJobs);

  return {
    requestedMaxConcurrentJobs: maxConcurrentJobs,
    maxConcurrentJobs: adaptiveMaxConcurrentJobs,
    backgroundMaxConcurrentJobs: resolveBackgroundMaxConcurrentJobs(deviceHints, adaptiveMaxConcurrentJobs),
    debugEnabled: isPrefetchDebugEnabled(),
    deviceHints,
    createdAt: Date.now(),
  };
}

export function createLoginWarmupPlan(paths = [], { immediateLimit = LOGIN_IMMEDIATE_WARM_LIMIT } = {}) {
  const uniquePaths = Array.from(new Set(paths.filter(Boolean)));
  const safeImmediateLimit = Math.max(1, Number(immediateLimit) || LOGIN_IMMEDIATE_WARM_LIMIT);
  const clampedImmediateLimit = Math.min(uniquePaths.length, safeImmediateLimit);

  return {
    immediatePaths: uniquePaths.slice(0, clampedImmediateLimit),
    idlePaths: uniquePaths.slice(clampedImmediateLimit),
    totalPaths: uniquePaths.length,
    immediateLimit: clampedImmediateLimit,
    idleBatchSize: LOGIN_IDLE_BATCH_SIZE,
    idleDelayMs: LOGIN_IDLE_DELAY_MS,
    idleTimeoutMs: LOGIN_IDLE_TIMEOUT_MS,
  };
}

export function getLoginIdleWarmupBatchSize() {
  return LOGIN_IDLE_BATCH_SIZE;
}

export function schedulePrefetchIdleTask(callback, { timeout = LOGIN_IDLE_TIMEOUT_MS, delayMs = LOGIN_IDLE_DELAY_MS } = {}) {
  if (!canUseWindow()) {
    return {
      cancel() {},
    };
  }

  if (typeof window.requestIdleCallback === "function") {
    const idleId = window.requestIdleCallback(callback, { timeout });

    return {
      cancel() {
        if (typeof window.cancelIdleCallback === "function") {
          window.cancelIdleCallback(idleId);
        }
      },
    };
  }

  const timeoutId = window.setTimeout(() => {
    callback({
      didTimeout: true,
      timeRemaining: () => 0,
    });
  }, delayMs);

  return {
    cancel() {
      window.clearTimeout(timeoutId);
    },
  };
}

export function cancelPrefetchIdleTask(handle) {
  if (handle && typeof handle.cancel === "function") {
    handle.cancel();
  }
}

export function createPrefetchMetricState(policy = {}) {
  const now = Date.now();

  return {
    policy,
    queue: {
      maxConcurrentJobs: policy.maxConcurrentJobs || 0,
      backgroundMaxConcurrentJobs: policy.backgroundMaxConcurrentJobs || 0,
      activeJobs: 0,
      activeBackgroundJobs: 0,
      queuedJobs: 0,
      enqueuedJobs: 0,
      completedJobs: 0,
      rejectedJobs: 0,
    },
    routes: {
      started: 0,
      completed: 0,
      completedWithWarnings: 0,
      failed: 0,
      reusedInFlight: 0,
      skippedFresh: 0,
      skippedMissing: 0,
    },
    pageWindows: {
      started: 0,
      completed: 0,
      completedWithWarnings: 0,
      skipped: 0,
    },
    sources: {},
    recentEvents: [],
    createdAt: now,
    lastUpdatedAt: now,
  };
}

export function snapshotPrefetchMetrics(metrics = {}) {
  return {
    ...metrics,
    policy: { ...(metrics.policy || {}) },
    queue: { ...(metrics.queue || {}) },
    routes: { ...(metrics.routes || {}) },
    pageWindows: { ...(metrics.pageWindows || {}) },
    sources: { ...(metrics.sources || {}) },
    recentEvents: [...(metrics.recentEvents || [])],
  };
}

export function publishPrefetchDebugMetrics(metrics) {
  if (!isPrefetchDebugEnabled() || !canUseWindow()) {
    return;
  }

  window.__SCM_PREFETCH_METRICS__ = snapshotPrefetchMetrics(metrics);
}

export function recordPrefetchMetricEvent(metrics, type, payload = {}) {
  if (!metrics) {
    return null;
  }

  const event = {
    type,
    at: Date.now(),
    ...payload,
  };

  metrics.lastUpdatedAt = event.at;
  metrics.recentEvents.push(event);

  if (metrics.recentEvents.length > MAX_RECENT_EVENTS) {
    metrics.recentEvents.splice(0, metrics.recentEvents.length - MAX_RECENT_EVENTS);
  }

  publishPrefetchDebugMetrics(metrics);

  if (isPrefetchDebugEnabled()) {
    console.info("[SCM prefetch]", type, event);
  }

  return event;
}

export function notePrefetchSource(metrics, source = "manual") {
  if (!metrics) {
    return;
  }

  const key = source || "manual";
  metrics.sources[key] = (metrics.sources[key] || 0) + 1;
}
