import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { chromium } from "playwright";

const FRONTEND_URL = process.env.BATCH17_FRONTEND_URL || "http://127.0.0.1:5173";
const BACKEND_URL = process.env.BATCH17_BACKEND_URL || "http://127.0.0.1:8000";
const LOGIN_EMAIL = process.env.BATCH17_EMAIL || "admin@demo.local";
const LOGIN_PASSWORD = process.env.BATCH17_PASSWORD || "password";
const API_TIMEOUT_MS = Number(process.env.BATCH17_API_TIMEOUT_MS || 30000);
const CAPTURE_UI = process.env.BATCH17_CAPTURE_UI === "1";
const RUN_STAMP = new Date().toISOString().replace(/[TZ:.]/g, "-").replace(/-$/, "");
const ARTIFACT_ROOT = path.resolve("tests", "artifacts", "batch17");
const ARTIFACT_DIR = path.join(ARTIFACT_ROOT, RUN_STAMP);

function logStep(message) {
  console.log(`[batch17-smoke] ${message}`);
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

function today() {
  return new Date().toISOString().slice(0, 10);
}

function addDays(days) {
  const value = new Date();
  value.setDate(value.getDate() + days);
  return value.toISOString().slice(0, 10);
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
    payload: text ? JSON.parse(text) : null,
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

async function fetchSeedReference(token, apiPath, label) {
  const payload = await apiFetch(`${apiPath}?per_page=50`, token);
  const records = unwrapCollection(payload);

  if (!records.length) {
    throw new Error(`No ${label} records are available for Batch 17 smoke seeding.`);
  }

  return records[0];
}

async function createSeedPurchaseOrder(token) {
  const [vendor, company, sector, product, session] = await Promise.all([
    fetchSeedReference(token, "/api/v2/vendors", "vendor"),
    fetchSeedReference(token, "/api/v2/companies", "company"),
    fetchSeedReference(token, "/api/v2/sectors", "sector"),
    fetchSeedReference(token, "/api/v2/products", "product"),
    apiFetch("/api/v2/get-my-info", token),
  ]);

  const userId = session?.user?.id || session?.id;

  if (!userId) {
    throw new Error("Authenticated user details are unavailable for Batch 17 purchase-order seeding.");
  }

  const quantity = 5;
  const unitPrice = 100;
  const stamp = Date.now();

  const purchaseOrder = unwrapEntity(await apiFetch("/api/v2/purchase-orders", token, {
    method: "POST",
    body: JSON.stringify({
      vendorId: vendor.id,
      companyId: company.id,
      sectorId: sector.id,
      poNo: `B17-PO-${stamp}`,
      poDate: today(),
      expectedDeliveryDate: addDays(7),
      currency: "BDT",
      exchangeRate: 1,
      paymentTerms: "Net 30",
      paymentTermDays: 30,
      deliveryTerms: "Batch 17 smoke seed",
      deliveryAddress: "Batch 17 smoke seed delivery address",
      billingAddress: "Batch 17 smoke seed billing address",
      note: "Auto-generated by Batch 17 smoke",
      createdBy: userId,
      items: [
        {
          productId: product.id,
          quantity,
          uom: product?.uom || "EA",
          unitPrice,
          taxRate: 0,
          discount: 0,
          remarks: "Batch 17 smoke seed item",
        },
      ],
    }),
  }));

  return { company, product, purchaseOrder, userId };
}

async function ensureApprovedPurchaseOrder(token, purchaseOrder) {
  await apiFetch(`/api/v2/purchase-orders/${purchaseOrder.id}/submit`, token, { method: "POST" });
  return unwrapEntity(await apiFetch(`/api/v2/purchase-orders/${purchaseOrder.id}/approve`, token, {
    method: "POST",
    body: JSON.stringify({ comments: "Batch 17 smoke seed approval" }),
  }));
}

async function createSeedGrnFromPurchaseOrder(token, purchaseOrder) {
  const poDetail = unwrapEntity(await apiFetch(`/api/v2/purchase-orders/${purchaseOrder.id}`, token));
  const poItems = Array.isArray(poDetail?.items) ? poDetail.items : [];

  if (!poItems.length) {
    throw new Error(`Purchase order ${purchaseOrder.id} has no items for GRN seeding.`);
  }

  const grn = unwrapEntity(await apiFetch("/api/v2/grn/from-po", token, {
    method: "POST",
    body: JSON.stringify({
      poId: purchaseOrder.id,
      grnDate: today(),
      deliveryDate: today(),
      receivedBy: purchaseOrder?.createdBy || undefined,
      requiresQc: true,
      directPutaway: false,
      receivingRemarks: "Batch 17 smoke seed GRN",
      note: "Auto-generated by Batch 17 smoke",
    }),
  }));

  for (const item of poItems) {
    const receivedQty = Number(item?.pendingQty || item?.quantity || 0);

    if (receivedQty <= 0) {
      continue;
    }

    await apiFetch(`/api/v2/grn/${grn.id}/items`, token, {
      method: "POST",
      body: JSON.stringify({
        poItemId: item.id,
        productId: item.productId,
        orderedQty: Number(item?.quantity || receivedQty),
        receivedQty,
        unitPrice: Number(item?.unitPrice || 0),
        uom: item?.uom || "EA",
        remarks: "Batch 17 smoke seed GRN line",
      }),
    });
  }

  await apiFetch(`/api/v2/grn/${grn.id}/receive`, token, { method: "POST" });
  await apiFetch(`/api/v2/grn/${grn.id}/verify`, token, { method: "POST" });

  return unwrapEntity(await apiFetch(`/api/v2/grn/${grn.id}`, token));
}

async function seedInspectionContext(token) {
  const { company, product, purchaseOrder, userId } = await createSeedPurchaseOrder(token);
  const approvedPurchaseOrder = await ensureApprovedPurchaseOrder(token, purchaseOrder);
  const grn = await createSeedGrnFromPurchaseOrder(token, approvedPurchaseOrder);
  const grnItem = Array.isArray(grn?.items) ? grn.items[0] : null;

  if (!grnItem?.id) {
    throw new Error(`GRN ${grn?.id || "unknown"} did not return a seeded item for QC inspection.`);
  }

  return { company, product, grn, grnItem, userId };
}

async function createQcParameter(token, productId) {
  return unwrapEntity(await apiFetch("/api/v2/qc-parameters", token, {
    method: "POST",
    body: JSON.stringify({
      parameterName: `Batch 17 Moisture ${Date.now()}`,
      productId,
      dataType: "numeric",
      minValue: 80,
      maxValue: 100,
      unit: "%",
      tolerance: 0,
      isMandatory: true,
      failOnOutOfRange: true,
      isActive: true,
    }),
  }));
}

async function createQcStandard(token, companyId, productId, parameter) {
  return unwrapEntity(await apiFetch("/api/v2/qc-standards", token, {
    method: "POST",
    body: JSON.stringify({
      standardCode: `B17-QCS-${Date.now()}`,
      standardName: "Batch 17 QC Warning Contract",
      companyId,
      productId,
      isActive: true,
      description: "Batch 17 smoke verification standard",
      details: [
        {
          parameterId: parameter.id,
          parameterName: parameter.parameterName || parameter.name || "Batch 17 parameter",
          unit: parameter.unit || "%",
          minValue: "80",
          maxValue: "100",
          toleranceValue: "0",
          isMandatory: true,
        },
      ],
    }),
  }));
}

async function createQcInspection(token, context) {
  return unwrapEntity(await apiFetch("/api/v2/qc-inspections", token, {
    method: "POST",
    body: JSON.stringify({
      grnId: context.grn.id,
      grnItemId: context.grnItem.id,
      productId: context.product.id,
      companyId: context.company.id,
      sectorId: context.grn.sectorId || context.company.sectorId || null,
      receivedQty: Number(context.grnItem.receivedQty || context.grnItem.quantity || 0),
      sampleQty: Number(context.grnItem.receivedQty || context.grnItem.quantity || 0),
      createdBy: context.userId,
    }),
  }));
}

async function startInspection(token, inspectionId) {
  return unwrapEntity(await apiFetch(`/api/v2/qc-inspections/${inspectionId}/start`, token, { method: "POST" }));
}

async function recordWarningResult(token, inspectionId, parameter, actualValue, note) {
  return unwrapEntity(await apiFetch(`/api/v2/qc-inspections/${inspectionId}/record-results`, token, {
    method: "POST",
    body: JSON.stringify({
      remarks: note,
      details: [
        {
          parameterId: parameter.id,
          parameterName: parameter.parameterName || parameter.name || "Batch 17 parameter",
          unit: parameter.unit || "%",
          actualValue: String(actualValue),
          remarks: note,
        },
      ],
    }),
  }));
}

async function getWarnings(token, inspectionId) {
  const payload = await apiFetch(`/api/v2/qc-inspections/${inspectionId}/warnings`, token);
  return unwrapCollection(payload);
}

async function resolveWarning(token, warningId, resolutionStatus, resolutionNote) {
  return unwrapEntity(await apiFetch(`/api/v2/qc-warnings/${warningId}/resolve`, token, {
    method: "POST",
    body: JSON.stringify({ resolutionStatus, resolutionNote }),
  }));
}

async function completeInspection(token, inspectionId, payload) {
  return unwrapEntity(await apiFetch(`/api/v2/qc-inspections/${inspectionId}/complete`, token, {
    method: "POST",
    body: JSON.stringify(payload),
  }));
}

async function attemptCompletion(token, inspectionId, payload) {
  return apiFetchDetailed(`/api/v2/qc-inspections/${inspectionId}/complete`, token, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

async function verifyEscalatedFlow(token, parameter, context) {
  const inspection = await createQcInspection(token, context);
  await startInspection(token, inspection.id);
  await recordWarningResult(token, inspection.id, parameter, 75, "Batch 17 escalated warning seed");

  const warnings = await getWarnings(token, inspection.id);
  const warning = warnings[0];

  if (!warning?.id) {
    throw new Error(`Inspection ${inspection.id} did not produce a QC warning.`);
  }

  const escalated = await resolveWarning(token, warning.id, "escalated", "Supervisor review requested by Batch 17 smoke.");
  const blockedAttempt = await attemptCompletion(token, inspection.id, { result: "failed" });

  if (blockedAttempt.ok || blockedAttempt.status !== 422) {
    throw new Error(`Escalated warning on inspection ${inspection.id} did not block completion as expected.`);
  }

  const completed = await completeInspection(token, inspection.id, {
    result: "failed",
    overrideWarnings: true,
    resolutionNote: "Batch 17 smoke explicit override after escalation.",
  });

  const completedWarnings = await getWarnings(token, inspection.id);

  return {
    inspectionId: inspection.id,
    warningId: warning.id,
    warningStatusBeforeOverride: escalated?.resolutionStatus || null,
    blockedStatusCode: blockedAttempt.status,
    blockedMessage: blockedAttempt.payload?.errors?.warnings || blockedAttempt.payload?.message || null,
    completionStatus: completed?.status || null,
    completionResult: completed?.result || null,
    warningStatusAfterOverride: completedWarnings[0]?.resolutionStatus || null,
  };
}

async function verifyRejectedFlow(token, parameter, context) {
  const inspection = await createQcInspection(token, context);
  await startInspection(token, inspection.id);
  await recordWarningResult(token, inspection.id, parameter, 75, "Batch 17 rejected warning seed");

  const warnings = await getWarnings(token, inspection.id);
  const warning = warnings[0];

  if (!warning?.id) {
    throw new Error(`Inspection ${inspection.id} did not produce a QC warning.`);
  }

  const rejected = await resolveWarning(token, warning.id, "rejected", "Batch 17 smoke confirms the lot must fail.");
  const blockedPassedAttempt = await attemptCompletion(token, inspection.id, { result: "passed" });

  if (blockedPassedAttempt.ok || blockedPassedAttempt.status !== 422) {
    throw new Error(`Rejected warning on inspection ${inspection.id} did not block passed completion as expected.`);
  }

  const completed = await completeInspection(token, inspection.id, { result: "failed" });
  const completedWarnings = await getWarnings(token, inspection.id);

  return {
    inspectionId: inspection.id,
    warningId: warning.id,
    warningStatusBeforeCompletion: rejected?.resolutionStatus || null,
    blockedPassedStatusCode: blockedPassedAttempt.status,
    blockedPassedMessage: blockedPassedAttempt.payload?.errors?.warnings || blockedPassedAttempt.payload?.message || null,
    completionStatus: completed?.status || null,
    completionResult: completed?.result || null,
    warningStatusAfterFailedCompletion: completedWarnings[0]?.resolutionStatus || null,
  };
}

async function captureUi(page, session, inspectionId) {
  await seedBrowserSession(page, session);

  const targets = [
    { url: `${FRONTEND_URL}/qc-inspections`, name: "qc-inspections.png", text: "QC Inspections" },
    { url: `${FRONTEND_URL}/qc-inspection-details/${inspectionId}`, name: "qc-inspection-details.png", text: "Warning Audit Trail" },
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

    logStep("Seeding a GRN-backed QC inspection context");
    const context = await seedInspectionContext(session.token);
    await writeArtifact("seed-context.json", context);

    logStep("Creating a dedicated QC parameter and standard for warning verification");
    const parameter = await createQcParameter(session.token, context.product.id);
    const standard = await createQcStandard(session.token, context.company.id, context.product.id, parameter);
    await writeArtifact("parameter.json", parameter);
    await writeArtifact("standard.json", standard);

    logStep("Verifying escalated warnings remain blocking until an explicit override is recorded");
    const escalatedFlow = await verifyEscalatedFlow(session.token, parameter, context);
    await writeArtifact("escalated-flow.json", escalatedFlow);

    logStep("Verifying rejected warnings block pass completion but allow failed completion");
    const rejectedFlow = await verifyRejectedFlow(session.token, parameter, context);
    await writeArtifact("rejected-flow.json", rejectedFlow);

    const summary = {
      parameterId: parameter.id,
      standardId: standard.id,
      grnId: context.grn.id,
      grnItemId: context.grnItem.id,
      escalatedFlow,
      rejectedFlow,
    };

    if (CAPTURE_UI) {
      logStep("Capturing QC inspection list and detail UI state");
      summary.uiCapture = await captureUi(page, session, rejectedFlow.inspectionId);
      await writeArtifact("ui-capture.json", summary.uiCapture);
    } else {
      summary.uiCapture = { skipped: true, reason: "Set BATCH17_CAPTURE_UI=1 to enable Playwright page screenshots." };
    }

    await writeArtifact("summary.json", summary);
    logStep(`Batch 17 smoke completed: ${JSON.stringify(summary)}`);
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}

main().catch((error) => {
  console.error(`[batch17-smoke] ${error.stack || error.message}`);
  process.exitCode = 1;
});