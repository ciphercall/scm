import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { chromium } from "playwright";

const FRONTEND_URL = process.env.BATCH14_FRONTEND_URL || "http://127.0.0.1:5173";
const BACKEND_URL = process.env.BATCH14_BACKEND_URL || "http://127.0.0.1:8000";
const LOGIN_EMAIL = process.env.BATCH14_EMAIL || "admin@demo.local";
const LOGIN_PASSWORD = process.env.BATCH14_PASSWORD || "password";
const API_TIMEOUT_MS = Number(process.env.BATCH14_API_TIMEOUT_MS || 30000);
const CAPTURE_UI = process.env.BATCH14_CAPTURE_UI === "1";
const RUN_STAMP = new Date().toISOString().replace(/[TZ:.]/g, "-").replace(/-$/, "");
const ARTIFACT_ROOT = path.resolve("tests", "artifacts", "batch14");
const ARTIFACT_DIR = path.join(ARTIFACT_ROOT, RUN_STAMP);

function logStep(message) {
  console.log(`[batch14-smoke] ${message}`);
}

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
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

async function prepareArtifacts() {
  await fs.mkdir(ARTIFACT_DIR, { recursive: true });
  await fs.writeFile(path.join(ARTIFACT_ROOT, "latest-run.txt"), `${RUN_STAMP}\n`);
}

async function writeArtifact(fileName, payload) {
  await fs.writeFile(path.join(ARTIFACT_DIR, fileName), `${JSON.stringify(payload, null, 2)}\n`);
}

async function screenshot(page, name) {
  await page.screenshot({ path: path.join(ARTIFACT_DIR, name), fullPage: true });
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

async function settleAfterNavigation(page) {
  try {
    await page.waitForLoadState("networkidle", { timeout: 10000 });
  } catch {
    await page.waitForTimeout(1200);
  }
}

async function findCycleCountCandidate(token) {
  const [companiesPayload, stocksPayload] = await Promise.all([
    apiFetch("/api/v2/companies", token),
    apiFetch("/api/v2/stock?per_page=200&availableOnly=1", token),
  ]);

  const companies = unwrapCollection(companiesPayload);
  const stocks = unwrapCollection(stocksPayload).filter((record) => Number(record?.sector?.id || record?.sectorId) && Number(record?.product?.id || record?.productId));

  if (!companies.length) {
    throw new Error("No company is available for Batch 14 smoke.");
  }

  if (!stocks.length) {
    throw new Error("No stock rows are available for Batch 14 smoke.");
  }

  const countBySector = stocks.reduce((map, record) => {
    const sectorId = Number(record?.sector?.id || record?.sectorId);
    map.set(sectorId, (map.get(sectorId) || 0) + 1);
    return map;
  }, new Map());

  const stock = [...stocks].sort((left, right) => {
    const leftCount = countBySector.get(Number(left?.sector?.id || left?.sectorId)) || Number.MAX_SAFE_INTEGER;
    const rightCount = countBySector.get(Number(right?.sector?.id || right?.sectorId)) || Number.MAX_SAFE_INTEGER;
    return leftCount - rightCount;
  })[0];

  const companyId = Number(stock?.companyId || stock?.company?.id || companies[0]?.id);
  const company = companies.find((entry) => Number(entry.id) === companyId) || companies[0];

  return {
    companyId: company.id,
    companyName: company.nameEn || company.nameBn || String(company.id),
    sectorId: Number(stock?.sector?.id || stock?.sectorId),
    sectorName: stock?.sector?.name || stock?.sector?.salesPointName || String(stock?.sectorId),
    productId: Number(stock?.product?.id || stock?.productId),
    productName: stock?.product?.productName || stock?.product?.name || String(stock?.productId),
    systemQty: toNumber(stock?.quantity ?? stock?.availableQty ?? stock?.quantities?.available, 0),
    batchNo: stock?.batchNo || null,
  };
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

async function createPlan(token, candidate) {
  return unwrapEntity(await apiFetch("/api/v2/cycle-count-plans", token, {
    method: "POST",
    body: JSON.stringify({
      companyId: candidate.companyId,
      sectorId: candidate.sectorId,
      name: `Batch 14 Smoke ${Date.now()}`,
      countScope: "full",
      frequency: "one_time",
      scheduledDate: today(),
      instructions: "Batch 14 smoke live cycle count",
      remarks: "Batch 14 smoke",
    }),
  }));
}

async function generatePlanItems(token, planId) {
  await apiFetch(`/api/v2/cycle-count-plans/${planId}/generate-items`, token, { method: "POST" });
  return unwrapEntity(await apiFetch(`/api/v2/cycle-count-plans/${planId}`, token));
}

async function getPlanCounts(token, planId) {
  return unwrapCollection(await apiFetch(`/api/v2/cycle-counts/plan/${planId}`, token));
}

async function startPlan(token, planId) {
  return unwrapEntity(await apiFetch(`/api/v2/cycle-count-plans/${planId}/start`, token, { method: "POST" }));
}

async function recordCounts(token, counts, candidate) {
  const results = [];

  for (let index = 0; index < counts.length; index += 1) {
    const count = counts[index];
    const baseQty = toNumber(count?.systemQty, 0);
    const shouldVariance = index === 0 || Number(count?.productId) === Number(candidate.productId);
    const qty = shouldVariance ? baseQty + 1 : baseQty;
    const payload = unwrapEntity(await apiFetch(`/api/v2/cycle-counts/${count.id}/count`, token, {
      method: "POST",
      body: JSON.stringify({ qty }),
    }));
    results.push(payload);
  }

  return results;
}

async function completePlan(token, planId) {
  return unwrapEntity(await apiFetch(`/api/v2/cycle-count-plans/${planId}/complete`, token, { method: "POST" }));
}

async function approveVariances(token, counts) {
  const discrepant = counts.filter((item) => toNumber(item?.varianceQty, 0) !== 0);
  const approved = [];

  for (const item of discrepant) {
    approved.push(unwrapEntity(await apiFetch(`/api/v2/cycle-counts/${item.id}/approve-variance`, token, { method: "POST" })));
  }

  return approved;
}

async function createAdjustmentFromPlan(token, planId) {
  return unwrapEntity(await apiFetch(`/api/v2/count-adjustments/from-plan/${planId}`, token, { method: "POST" }));
}

async function transitionAdjustment(token, adjustmentId) {
  await apiFetch(`/api/v2/count-adjustments/${adjustmentId}/submit`, token, { method: "POST" });
  await apiFetch(`/api/v2/count-adjustments/${adjustmentId}/approve`, token, { method: "POST" });
  return unwrapEntity(await apiFetch(`/api/v2/count-adjustments/${adjustmentId}`, token));
}

async function approvePlan(token, planId) {
  return unwrapEntity(await apiFetch(`/api/v2/cycle-count-plans/${planId}/approve`, token, { method: "POST" }));
}

async function captureUi(page, planId) {
  const targets = [
    { url: `${FRONTEND_URL}/cycle-count`, name: "cycle-count-index.png" },
    { url: `${FRONTEND_URL}/cycle-count-details/${planId}`, name: "cycle-count-details.png" },
    { url: `${FRONTEND_URL}/cycle-count-execution/${planId}`, name: "cycle-count-execution.png" },
    { url: `${FRONTEND_URL}/cycle-count-variance/${planId}`, name: "cycle-count-variance.png" },
  ];

  const results = [];

  for (const target of targets) {
    try {
      await page.goto(target.url, { waitUntil: "commit", timeout: 20000 });
      await page.waitForTimeout(1500);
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

    logStep("Finding stock-backed cycle-count candidate");
    const candidate = await findCycleCountCandidate(session.token);
    await writeArtifact("candidate.json", candidate);

    logStep("Creating cycle-count plan");
    const createdPlan = await createPlan(session.token, candidate);
    await writeArtifact("plan-created.json", createdPlan);

    logStep("Generating cycle-count lines");
    const scheduledPlan = await generatePlanItems(session.token, createdPlan.id);
    await writeArtifact("plan-scheduled.json", scheduledPlan);

    logStep("Loading generated counts");
    const initialCounts = await getPlanCounts(session.token, createdPlan.id);
    await writeArtifact("counts-initial.json", initialCounts);

    if (!initialCounts.length) {
      throw new Error("Batch 14 smoke generated zero cycle-count lines.");
    }

    logStep("Starting cycle-count plan");
    const inProgressPlan = await startPlan(session.token, createdPlan.id);
    await writeArtifact("plan-in-progress.json", inProgressPlan);

    logStep(`Recording ${initialCounts.length} count line(s)`);
    const countedLines = await recordCounts(session.token, initialCounts, candidate);
    await writeArtifact("counts-recorded.json", countedLines);

    logStep("Completing cycle-count plan");
    const completedPlan = await completePlan(session.token, createdPlan.id);
    await writeArtifact("plan-completed.json", completedPlan);

    logStep("Reloading counts for variance approval");
    const completedCounts = await getPlanCounts(session.token, createdPlan.id);
    await writeArtifact("counts-completed.json", completedCounts);

    logStep("Approving count variances");
    const approvedVariances = await approveVariances(session.token, completedCounts);
    await writeArtifact("variances-approved.json", approvedVariances);

    if (!approvedVariances.length) {
      throw new Error("Batch 14 smoke did not produce any discrepancy to validate the variance flow.");
    }

    logStep("Creating count adjustment from approved variances");
    const draftAdjustment = await createAdjustmentFromPlan(session.token, createdPlan.id);
    await writeArtifact("adjustment-draft.json", draftAdjustment);

    logStep("Submitting and approving adjustment without posting stock changes");
    const approvedAdjustment = await transitionAdjustment(session.token, draftAdjustment.id);
    await writeArtifact("adjustment-approved.json", approvedAdjustment);

    const guardedPlan = unwrapEntity(await apiFetch(`/api/v2/cycle-count-plans/${createdPlan.id}`, session.token));
    await writeArtifact("plan-after-adjustment-approval.json", guardedPlan);

    const summary = {
      planId: createdPlan.id,
      planCode: guardedPlan.planNo || guardedPlan.code,
      planStatus: guardedPlan.status,
      totalItems: toNumber(guardedPlan.totalItems, initialCounts.length),
      varianceItems: toNumber(guardedPlan.varianceItems, approvedVariances.length),
      approvedVarianceCount: approvedVariances.length,
      adjustmentId: approvedAdjustment.id,
      adjustmentStatus: approvedAdjustment.status,
      note: "Adjustment posting is intentionally skipped in the live smoke to avoid mutating stock, so the plan remains completed until the posted-adjustment step runs in backend tests.",
    };

    if (CAPTURE_UI) {
      logStep("Capturing UI state for the live Batch 14 flow");
      await seedBrowserSession(page, session);
      const captureResults = await captureUi(page, createdPlan.id);
      await writeArtifact("ui-capture.json", captureResults);
      summary.uiCapture = captureResults;
    } else {
      summary.uiCapture = { skipped: true, reason: "Set BATCH14_CAPTURE_UI=1 to enable Playwright page screenshots." };
    }

    await writeArtifact("summary.json", summary);
    logStep(`Batch 14 smoke completed: ${JSON.stringify(summary)}`);
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}

main().catch((error) => {
  console.error(`[batch14-smoke] ${error.stack || error.message}`);
  process.exitCode = 1;
});