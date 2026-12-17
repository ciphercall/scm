import process from "node:process";
import { chromium } from "playwright";

const FRONTEND_URL = process.env.DASHBOARD_HUB_FRONTEND_URL || "http://127.0.0.1:5173";
const BACKEND_URL = process.env.DASHBOARD_HUB_BACKEND_URL || "http://127.0.0.1:8000";
const LOGIN_EMAIL = process.env.DASHBOARD_HUB_EMAIL || "admin@demo.local";
const LOGIN_PASSWORD = process.env.DASHBOARD_HUB_PASSWORD || "password";
const API_TIMEOUT_MS = Number(process.env.DASHBOARD_HUB_API_TIMEOUT_MS || 30000);

function logStep(message) {
  console.log(`[dashboard-hub-smoke] ${message}`);
}

async function apiFetch(apiPath, token, init = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

  try {
    const response = await fetch(`${BACKEND_URL}${apiPath}`, {
      ...init,
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
        ...(init.headers || {}),
      },
      signal: controller.signal,
    });

    const text = await response.text();
    let payload;

    try {
      payload = text ? JSON.parse(text) : {};
    } catch {
      throw new Error(`Non-JSON response (${response.status}) for ${apiPath}`);
    }

    if (!response.ok) {
      throw new Error(payload?.message || `HTTP ${response.status} for ${apiPath}`);
    }

    return payload;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function loginForToken() {
  const response = await fetch(`${BACKEND_URL}/api/v2/login`, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ email: LOGIN_EMAIL, password: LOGIN_PASSWORD }),
  });

  const payload = await response.json();
  const token = payload?.access_token || payload?.data?.access_token || payload?.token;

  if (!token) {
    throw new Error("Login did not return an access token.");
  }

  return token;
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function daysAgo(count) {
  const value = new Date();
  value.setDate(value.getDate() - count);
  return value.toISOString().slice(0, 10);
}

async function main() {
  logStep("Authenticating");
  const token = await loginForToken();
  const rangeQuery = `?start_date=${daysAgo(6)}&end_date=${today()}`;

  logStep("Fetching dashboard hub meta");
  const meta = await apiFetch("/api/v2/dashboard-hub/meta", token);
  const tabs = meta?.data?.tabs || meta?.tabs || [];

  if (!tabs.length) {
    throw new Error("Meta returned zero tabs for admin user.");
  }

  for (const tab of tabs.slice(0, 3)) {
    logStep(`Checking summary cards for tab: ${tab.key}`);
    await apiFetch(`/api/v2/dashboard-hub/${tab.key}/summary-cards${rangeQuery}`, token);
  }

  logStep("Opening dashboard hub in browser");
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  await page.goto(`${FRONTEND_URL}/`, { waitUntil: "domcontentloaded" });
  await page.fill('input[type="text"]', LOGIN_EMAIL);
  await page.fill('input[type="password"]', LOGIN_PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForURL(/dashboard-hub|dashboard/, { timeout: 60000 });

  if (!page.url().includes("dashboard-hub")) {
    await page.goto(`${FRONTEND_URL}/dashboard-hub?tab=overview`, { waitUntil: "networkidle" });
  }

  await page.waitForSelector("text=Dashboard", { timeout: 30000 });
  logStep(`Landed on ${page.url()}`);

  await browser.close();
  logStep("Dashboard hub smoke passed");
}

main().catch((error) => {
  console.error(`[dashboard-hub-smoke] FAILED: ${error.message}`);
  process.exitCode = 1;
});
