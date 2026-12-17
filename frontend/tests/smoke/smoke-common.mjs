import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";

function safeJsonParse(text) {
  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function today() {
  return new Date().toISOString().slice(0, 10);
}

export function addDays(days) {
  const value = new Date();
  value.setDate(value.getDate() + days);
  return value.toISOString().slice(0, 10);
}

export function unwrapEntity(payload) {
  if (payload && !Array.isArray(payload) && payload.data && !Array.isArray(payload.data)) {
    return payload.data;
  }

  return payload;
}

export function unwrapCollection(payload) {
  if (Array.isArray(payload)) {
    return payload;
  }

  if (Array.isArray(payload?.data?.data)) {
    return payload.data.data;
  }

  if (Array.isArray(payload?.data)) {
    return payload.data;
  }

  if (Array.isArray(payload?.items)) {
    return payload.items;
  }

  return [];
}

export function createSmokeContext(options) {
  const {
    batchKey,
    envPrefix,
    defaultFrontendUrl = "http://127.0.0.1:5173",
    defaultBackendUrl = "http://127.0.0.1:8000",
    defaultEmail = "admin@demo.local",
    defaultPassword = "password",
    defaultApiTimeoutMs = 30000,
  } = options;

  const FRONTEND_URL = process.env[`${envPrefix}_FRONTEND_URL`] || defaultFrontendUrl;
  const BACKEND_URL = process.env[`${envPrefix}_BACKEND_URL`] || defaultBackendUrl;
  const API_TOKEN = process.env[`${envPrefix}_TOKEN`] || "";
  const LOGIN_EMAIL = process.env[`${envPrefix}_EMAIL`] || defaultEmail;
  const LOGIN_PASSWORD = process.env[`${envPrefix}_PASSWORD`] || defaultPassword;
  const API_TIMEOUT_MS = Number(process.env[`${envPrefix}_API_TIMEOUT_MS`] || defaultApiTimeoutMs);
  const CAPTURE_UI = process.env[`${envPrefix}_CAPTURE_UI`] === "1";
  const RUN_STAMP = new Date().toISOString().replace(/[TZ:.]/g, "-").replace(/-$/, "");
  const ARTIFACT_ROOT = path.resolve("tests", "artifacts", batchKey);
  const ARTIFACT_DIR = path.join(ARTIFACT_ROOT, RUN_STAMP);

  function logStep(message) {
    console.log(`[${batchKey}-smoke] ${message}`);
  }

  async function prepareArtifacts() {
    await fs.mkdir(ARTIFACT_DIR, { recursive: true });
    await fs.writeFile(path.join(ARTIFACT_ROOT, "latest-run.txt"), `${RUN_STAMP}\n`);
  }

  async function writeArtifact(fileName, payload) {
    await fs.writeFile(path.join(ARTIFACT_DIR, fileName), `${JSON.stringify(payload, null, 2)}\n`);
  }

  async function apiFetchDetailed(apiPath, token, init = {}) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

    let response;
    let text;

    try {
      response = await fetch(`${BACKEND_URL}${apiPath}`, {
        ...init,
        signal: controller.signal,
        headers: {
          Accept: "application/json",
          Connection: "close",
          ...(init.body ? { "Content-Type": "application/json" } : {}),
          ...(init.headers || {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });

      text = await response.text();
    } catch (error) {
      if (error.name === "AbortError") {
        throw new Error(`${apiPath} timed out after ${API_TIMEOUT_MS}ms`);
      }

      throw error;
    } finally {
      clearTimeout(timeoutId);
    }

    return {
      ok: response.ok,
      status: response.status,
      payload: safeJsonParse(text),
      text,
    };
  }

  async function apiFetch(apiPath, token, init = {}) {
    const response = await apiFetchDetailed(apiPath, token, init);

    if (!response.ok) {
      throw new Error(`${apiPath} returned ${response.status}: ${response.payload?.message || response.text}`);
    }

    return response.payload;
  }

  async function authenticateApi() {
    if (API_TOKEN) {
      const userPayload = await apiFetch("/api/v2/get-my-info", API_TOKEN);
      const user = userPayload?.user || userPayload || null;

      if (!user) {
        throw new Error(`Token auth failed for ${envPrefix}: /api/v2/get-my-info did not return a user payload.`);
      }

      return { token: API_TOKEN, user, authMode: "token" };
    }

    const loginResponse = await fetch(`${BACKEND_URL}/api/v2/a/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Connection: "close",
      },
      body: JSON.stringify({ email: LOGIN_EMAIL, password: LOGIN_PASSWORD }),
    });

    const loginPayload = await loginResponse.json();

    if (!loginResponse.ok || !loginPayload?.token) {
      throw new Error(`Login failed: ${loginPayload?.message || loginResponse.status}`);
    }

    const token = loginPayload.token;
    const userPayload = await apiFetch("/api/v2/get-my-info", token);
    const user = userPayload?.user || userPayload || null;

    return { token, user, authMode: "credentials" };
  }

  async function seedBrowserSession(page, session, options = {}) {
    await page.goto(FRONTEND_URL, { waitUntil: "commit", timeout: 20000 });
    await page.evaluate(({ token, user, config }) => {
      const sessionTime = Date.now();
      const basePermissions = Array.isArray(user?.permissions) ? user.permissions : [];
      const nextPermissions = config.replacePermissions
        ? (config.permissions || [])
        : Array.from(new Set([...basePermissions, ...(config.permissions || [])]));
      const nextUser = {
        ...(user || {}),
        ...(config.userOverrides || {}),
        permissions: nextPermissions,
      };

      localStorage.setItem("token", token);
      localStorage.setItem("loginTime", String(sessionTime));
      localStorage.setItem("lastActivityTime", String(sessionTime));
      localStorage.setItem("user", JSON.stringify(nextUser));
    }, { token: session.token, user: session.user, config: options });
  }

  async function screenshot(page, name) {
    await page.screenshot({ path: path.join(ARTIFACT_DIR, name), fullPage: true });
  }

  return {
    FRONTEND_URL,
    BACKEND_URL,
    API_TOKEN,
    LOGIN_EMAIL,
    LOGIN_PASSWORD,
    API_TIMEOUT_MS,
    CAPTURE_UI,
    RUN_STAMP,
    ARTIFACT_ROOT,
    ARTIFACT_DIR,
    logStep,
    prepareArtifacts,
    writeArtifact,
    apiFetch,
    apiFetchDetailed,
    authenticateApi,
    seedBrowserSession,
    screenshot,
  };
}