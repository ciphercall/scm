import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { chromium } from "playwright";

const FRONTEND_URL = process.env.BATCH15_FRONTEND_URL || "http://127.0.0.1:5173";
const BACKEND_URL = process.env.BATCH15_BACKEND_URL || "http://127.0.0.1:8000";
const LOGIN_EMAIL = process.env.BATCH15_EMAIL || "admin@demo.local";
const LOGIN_PASSWORD = process.env.BATCH15_PASSWORD || "password";
const API_TIMEOUT_MS = Number(process.env.BATCH15_API_TIMEOUT_MS || 30000);
const CAPTURE_UI = process.env.BATCH15_CAPTURE_UI === "1";
const RUN_STAMP = new Date().toISOString().replace(/[TZ:.]/g, "-").replace(/-$/, "");
const ARTIFACT_ROOT = path.resolve("tests", "artifacts", "batch15");
const ARTIFACT_DIR = path.join(ARTIFACT_ROOT, RUN_STAMP);

function logStep(message) {
  console.log(`[batch15-smoke] ${message}`);
}

function unwrapCollection(payload) {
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

function unwrapEntity(payload) {
  if (payload && !Array.isArray(payload) && payload.data && !Array.isArray(payload.data)) {
    return payload.data;
  }

  return payload;
}

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function monthStart() {
  const value = new Date();
  value.setDate(1);
  return value.toISOString().slice(0, 10);
}

async function prepareArtifacts() {
  await fs.mkdir(ARTIFACT_DIR, { recursive: true });
  await fs.writeFile(path.join(ARTIFACT_ROOT, "latest-run.txt"), `${RUN_STAMP}\n`);
}

async function writeArtifact(fileName, payload) {
  await fs.writeFile(path.join(ARTIFACT_DIR, fileName), `${JSON.stringify(payload, null, 2)}\n`);
}

async function apiFetch(apiPath, token, init = {}) {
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

  const payload = text ? JSON.parse(text) : null;

  if (!response.ok) {
    throw new Error(`${apiPath} returned ${response.status}: ${payload?.message || text}`);
  }

  return payload;
}

async function authenticateApi() {
  const loginResponse = await fetch(`${BACKEND_URL}/api/v2/a/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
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

  return { token, user };
}

async function seedBrowserSession(page, session) {
  await page.goto(FRONTEND_URL, { waitUntil: "commit", timeout: 20000 });
  await page.evaluate(({ token, user }) => {
    const sessionTime = Date.now();
    localStorage.setItem("token", token);
    localStorage.setItem("loginTime", String(sessionTime));
    localStorage.setItem("lastActivityTime", String(sessionTime));
    localStorage.setItem("user", JSON.stringify(user));
  }, session);
}

async function screenshot(page, name) {
  await page.screenshot({ path: path.join(ARTIFACT_DIR, name), fullPage: true });
}

async function findReportingCandidate(token) {
  const [companiesPayload, stocksPayload, invoicesPayload] = await Promise.all([
    apiFetch("/api/v2/companies", token),
    apiFetch("/api/v2/stock?per_page=100&availableOnly=1", token),
    apiFetch("/api/v2/supplier-invoices?per_page=100", token),
  ]);

  const companies = unwrapCollection(companiesPayload);
  const stocks = unwrapCollection(stocksPayload);
  const invoices = unwrapCollection(invoicesPayload);

  if (!companies.length) {
    throw new Error("No company is available for Batch 15 smoke.");
  }

  const stock = stocks.find((entry) => Number(entry?.product?.id || entry?.productId) && Number(entry?.sector?.id || entry?.sectorId)) || stocks[0] || null;
  const invoice = invoices.find((entry) => Number(entry?.vendorId) && Array.isArray(entry?.items) && entry.items.some((item) => Number(item?.productId))) || invoices[0] || null;
  const companyId = Number(invoice?.companyId || stock?.companyId || companies[0]?.id);
  const company = companies.find((entry) => Number(entry.id) === companyId) || companies[0];
  const productId = Number(invoice?.items?.find((item) => Number(item?.productId))?.productId || stock?.product?.id || stock?.productId || 0) || null;
  const sectorId = Number(stock?.sector?.id || stock?.sectorId || 0) || null;
  const vendorId = Number(invoice?.vendorId || invoice?.vendor?.id || 0) || null;
  const invoiceStatus = invoice?.status || "approved";

  return {
    companyId: company?.id,
    companyName: company?.nameEn || company?.nameBn || String(company?.id || ""),
    sectorId,
    productId,
    vendorId,
    invoiceStatus,
    startDate: monthStart(),
    endDate: today(),
  };
}

async function captureUi(page, session) {
  await seedBrowserSession(page, session);

  const targets = [
    { url: `${FRONTEND_URL}/scm-dashboard`, name: "scm-dashboard.png", text: "Batch 15 live widgets" },
    { url: `${FRONTEND_URL}/scm-reports`, name: "scm-reports.png", text: "SCM Reports" },
  ];

  const results = [];

  for (const target of targets) {
    try {
      await page.goto(target.url, { waitUntil: "networkidle", timeout: 20000 });
      await page.locator(`text=${target.text}`).first().waitFor({ timeout: 10000 });
      await screenshot(page, target.name);
      results.push({ ...target, status: "captured" });
    } catch (error) {
      results.push({ ...target, status: "failed", error: error.message });
    }
  }

  return results;
}

async function main() {
  await prepareArtifacts();
  const browser = CAPTURE_UI ? await chromium.launch({ headless: true }) : null;
  const page = browser ? await browser.newPage({ viewport: { width: 1440, height: 1200 } }) : null;

  if (page) {
    page.setDefaultTimeout(20000);
    page.setDefaultNavigationTimeout(20000);
  }

  try {
    logStep(`Authenticating against ${BACKEND_URL}`);
    const session = await authenticateApi();
    await writeArtifact("session.json", { email: LOGIN_EMAIL, user: session.user });

    logStep("Selecting a live reporting filter candidate");
    const candidate = await findReportingCandidate(session.token);
    await writeArtifact("candidate.json", candidate);

    const metricsQuery = new URLSearchParams({
      companyId: String(candidate.companyId || ""),
      vendorId: String(candidate.vendorId || ""),
      productId: String(candidate.productId || ""),
      status: String(candidate.invoiceStatus || ""),
      startDate: candidate.startDate,
      endDate: candidate.endDate,
    });

    const complianceQuery = new URLSearchParams({
      companyId: String(candidate.companyId || ""),
      sectorId: String(candidate.sectorId || ""),
      productId: String(candidate.productId || ""),
      status: "approved",
      startDate: candidate.startDate,
      endDate: candidate.endDate,
    });

    logStep("Calling Batch 15 dashboard metrics and filtered report endpoints");
    const [metrics, cycleCountSummary, varianceAnalysis, adjustmentSummary, stockSummary, supplierInvoices] = await Promise.all([
      apiFetch(`/api/v2/compliance-reports/metrics?${metricsQuery.toString()}`, session.token),
      apiFetch(`/api/v2/compliance-reports/reports/cycle-count-summary?${complianceQuery.toString()}`, session.token),
      apiFetch(`/api/v2/compliance-reports/reports/variance-analysis?${complianceQuery.toString()}`, session.token),
      apiFetch(`/api/v2/compliance-reports/reports/adjustment-summary?${complianceQuery.toString()}`, session.token),
      apiFetch(`/api/v2/stock/reports/summary?companyId=${candidate.companyId || ""}&sectorId=${candidate.sectorId || ""}`, session.token),
      apiFetch(`/api/v2/supplier-invoices?companyId=${candidate.companyId || ""}&vendorId=${candidate.vendorId || ""}&productId=${candidate.productId || ""}&status=${candidate.invoiceStatus || ""}&per_page=50`, session.token),
    ]);

    const summary = {
      filters: candidate,
      metrics: {
        accuracy: toNumber(metrics?.accuracy, 0),
        pendingCounts: toNumber(metrics?.pending_counts, 0),
        approvedAdjustments: toNumber(metrics?.approved_adjustments, 0),
        overdueInvoiceAmount: toNumber(metrics?.overdue_invoice_amount, 0),
      },
      cycleCountSummary: cycleCountSummary?.summary || {},
      varianceAnalysis: varianceAnalysis?.summary || {},
      adjustmentSummary: adjustmentSummary?.summary || {},
      stockSummaryRows: unwrapCollection(stockSummary).length,
      supplierInvoiceRows: unwrapCollection(supplierInvoices).length,
    };

    if (CAPTURE_UI) {
      logStep("Capturing SCM dashboard and reports UI state");
      summary.uiCapture = await captureUi(page, session);
      await writeArtifact("ui-capture.json", summary.uiCapture);
    } else {
      summary.uiCapture = { skipped: true, reason: "Set BATCH15_CAPTURE_UI=1 to enable Playwright page screenshots." };
    }

    await writeArtifact("metrics.json", metrics);
    await writeArtifact("cycle-count-summary.json", cycleCountSummary);
    await writeArtifact("variance-analysis.json", varianceAnalysis);
    await writeArtifact("adjustment-summary.json", adjustmentSummary);
    await writeArtifact("stock-summary.json", stockSummary);
    await writeArtifact("supplier-invoices.json", supplierInvoices);
    await writeArtifact("summary.json", summary);

    logStep(`Batch 15 smoke completed: ${JSON.stringify(summary)}`);
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}

main().catch((error) => {
  console.error(`[batch15-smoke] ${error.stack || error.message}`);
  process.exitCode = 1;
});