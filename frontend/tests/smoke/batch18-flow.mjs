import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { chromium } from "playwright";

const FRONTEND_URL = process.env.BATCH18_FRONTEND_URL || "http://127.0.0.1:5173";
const BACKEND_URL = process.env.BATCH18_BACKEND_URL || "http://127.0.0.1:8000";
const LOGIN_EMAIL = process.env.BATCH18_EMAIL || "admin@demo.local";
const LOGIN_PASSWORD = process.env.BATCH18_PASSWORD || "password";
const API_TIMEOUT_MS = Number(process.env.BATCH18_API_TIMEOUT_MS || 30000);
const CAPTURE_UI = process.env.BATCH18_CAPTURE_UI === "1";
const RUN_STAMP = new Date().toISOString().replace(/[TZ:.]/g, "-").replace(/-$/, "");
const ARTIFACT_ROOT = path.resolve("tests", "artifacts", "batch18");
const ARTIFACT_DIR = path.join(ARTIFACT_ROOT, RUN_STAMP);

function logStep(message) {
  console.log(`[batch18-smoke] ${message}`);
}

function unwrapEntity(payload) {
  if (payload && !Array.isArray(payload) && payload.data && !Array.isArray(payload.data)) {
    return payload.data;
  }

  return payload;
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

async function recordProgress(step, data = {}) {
  logStep(step);
  await writeArtifact("progress.json", { runStamp: RUN_STAMP, step, ...data });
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

async function fetchCollection(token, apiPath, label) {
  const payload = await apiFetch(apiPath, token);
  const records = unwrapCollection(payload);

  if (!records.length) {
    throw new Error(`No ${label} records are available for Batch 18 smoke seeding.`);
  }

  return records;
}

async function resolveReferences(token, user) {
  const companies = await fetchCollection(token, "/api/v2/companies?per_page=50", "company");
  const company = companies.find((entry) => Number(entry.id) === Number(user?.companyId)) || companies[0];

  const sectors = await fetchCollection(token, "/api/v2/sectors?per_page=50", "sector");
  const sector = sectors.find((entry) => Number(entry.companyId || entry.company_id) === Number(company.id)) || sectors[0];

  const vendors = await fetchCollection(token, `/api/v2/vendors?company_id=${company.id}`, "vendor");
  const vendor = vendors.find((entry) => Number(entry.company_id || entry.companyId) === Number(company.id)) || vendors[0];

  return { company, sector, vendor };
}

async function createProduct(token, companyId) {
  const stamp = Date.now();
  const payload = unwrapEntity(await apiFetch("/api/v2/products", token, {
    method: "POST",
    body: JSON.stringify({
      productId: `B18-PRD-${stamp}`,
      productName: `Batch 18 Coverage ${stamp}`,
      companyId,
      basePrice: 10,
      reorderLevel: 10,
      maxQuantity: 40,
      safetyStock: 4,
      leadTimeDays: 5,
        hasBatchTracking: 0,
        hasExpiryTracking: 0,
        hasSerialTracking: 0,
        qcRequired: 0,
          hasWarranty: 0,
          isConsumable: 0,
          isAsset: 0,
          isService: 0,
    }),
  }));

  if (!payload?.id) {
    throw new Error("Product creation did not return an id.");
  }

  return payload;
}

async function createPurchaseOrder(token, references, product, userId) {
  const quantity = 12;
  const unitPrice = 10;
  const stamp = Date.now();

  return unwrapEntity(await apiFetch("/api/v2/purchase-orders", token, {
    method: "POST",
    body: JSON.stringify({
      vendorId: references.vendor.id,
      companyId: references.company.id,
      sectorId: references.sector.id,
      poNo: `B18-PO-${stamp}`,
      poDate: today(),
      expectedDeliveryDate: addDays(5),
      currency: "BDT",
      exchangeRate: 1,
      paymentTerms: "Net 30",
      paymentTermDays: 30,
      deliveryTerms: "Batch 18 smoke seed",
      deliveryAddress: "Batch 18 smoke delivery address",
      billingAddress: "Batch 18 smoke billing address",
      note: "Auto-generated by Batch 18 smoke",
      createdBy: userId,
      items: [
        {
          productId: product.id,
          quantity,
          uom: product?.uom || "EA",
          unitPrice,
          taxRate: 0,
          discount: 0,
          remarks: "Batch 18 smoke seed item",
        },
      ],
    }),
  }));
}

async function approvePurchaseOrder(token, purchaseOrder) {
  await apiFetch(`/api/v2/purchase-orders/${purchaseOrder.id}/submit`, token, { method: "POST" });

  return unwrapEntity(await apiFetch(`/api/v2/purchase-orders/${purchaseOrder.id}/approve`, token, {
    method: "POST",
    body: JSON.stringify({ comments: "Batch 18 smoke approval" }),
  }));
}

async function createAndReceiveGrn(token, purchaseOrder, userId) {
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
      receivedBy: userId,
      requiresQc: false,
      directPutaway: false,
      receivingRemarks: "Batch 18 smoke seed GRN",
      note: "Auto-generated by Batch 18 smoke",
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
        remarks: "Batch 18 smoke GRN line",
      }),
    });
  }

  await apiFetch(`/api/v2/grn/${grn.id}/receive`, token, { method: "POST" });
  await apiFetch(`/api/v2/grn/${grn.id}/verify`, token, { method: "POST" });

  return unwrapEntity(await apiFetch(`/api/v2/grn/${grn.id}`, token));
}

async function putAwayStock(token, grn) {
  const putaway = unwrapEntity(await apiFetch(`/api/v2/putaways/grn/${grn.id}`, token, { method: "POST" }));
  await apiFetch(`/api/v2/putaways/${putaway.id}/start`, token, { method: "POST" });

  const detail = unwrapEntity(await apiFetch(`/api/v2/putaways/${putaway.id}`, token));
  const items = Array.isArray(detail?.items) ? detail.items : [];

  if (!items.length) {
    throw new Error(`Putaway ${putaway.id} did not return any items to confirm.`);
  }

  for (const item of items) {
    await apiFetch(`/api/v2/putaways/${putaway.id}/items/${item.id}/confirm`, token, {
      method: "POST",
      body: JSON.stringify({
        stockId: item.stockId || null,
        productId: item.productId,
        grnItemId: item.grnItemId,
        qcInspectionId: item.qcInspectionId || null,
        putwayId: putaway.id,
        quantity: Number(item.quantity || item.putawayQty || 0),
        putawayQty: Number(item.quantity || item.putawayQty || 0),
      }),
    });
  }

  await apiFetch(`/api/v2/putaways/${putaway.id}/complete`, token, { method: "POST" });

  return unwrapEntity(await apiFetch(`/api/v2/putaways/${putaway.id}`, token));
}

async function findStockForProduct(token, productId, sectorId) {
  const payload = await apiFetch(`/api/v2/stock/product/${productId}`, token);
  const stocks = unwrapCollection(payload?.data?.stocks || payload?.data?.stocks?.data || payload?.data || payload);

  const stock = stocks.find((entry) => Number(entry?.sector?.id || entry?.sectorId) === Number(sectorId)) || stocks[0];

  if (!stock?.id) {
    throw new Error(`No stock record was created for product ${productId}.`);
  }

  return stock;
}

async function adjustStockIntoLowBand(token, stock) {
  return unwrapEntity(await apiFetch(`/api/v2/stock/${stock.id}/adjust`, token, {
    method: "POST",
    body: JSON.stringify({
      quantity: -9,
      referenceNo: `B18-ADJ-${Date.now()}`,
      transactionDate: today(),
      remarks: "Batch 18 smoke low-stock adjustment",
    }),
  }));
}

async function createReorderPolicy(token, companyId, productId, sectorId) {
  return unwrapEntity(await apiFetch("/api/v2/reorder-policies", token, {
    method: "POST",
    body: JSON.stringify({
      companyId,
      productId,
      sectorId,
      dailyDemandRate: 2,
      leadTimeDays: 5,
      safetyStockQty: 4,
      reorderPointQty: 10,
      preferredOrderQty: 14,
      isActive: true,
      remarks: "Batch 18 smoke policy",
    }),
  }));
}

async function generateLowStockAlert(token, companyId, productId) {
  await apiFetch("/api/v2/stock-alerts/generate", token, {
    method: "POST",
    body: JSON.stringify({ companyId }),
  });

  const payload = await apiFetch(`/api/v2/stock-alerts?per_page=100&alertType=low_stock&productId=${productId}`, token);
  const alerts = unwrapCollection(payload);
  const alert = alerts.find((entry) => Number(entry?.product?.id) === Number(productId)) || alerts[0];

  if (!alert?.id) {
    throw new Error(`Low-stock alert was not generated for product ${productId}.`);
  }

  return alert;
}

async function fetchAlertDetails(token, alertId) {
  return unwrapEntity(await apiFetch(`/api/v2/stock-alerts/${alertId}`, token));
}

async function snoozeAlert(token, alertId) {
  await apiFetch(`/api/v2/stock-alerts/${alertId}/snooze`, token, {
    method: "POST",
    body: JSON.stringify({
      reason: "Buyer waiting on delivery confirmation",
      reviewDate: addDays(2),
      endDate: addDays(2),
    }),
  });

  return fetchAlertDetails(token, alertId);
}

async function reEnableAlert(token, alertId) {
  await apiFetch(`/api/v2/stock-alerts/${alertId}/re-enable`, token, { method: "POST" });
  return fetchAlertDetails(token, alertId);
}

async function getSnoozedAlerts(token) {
  return unwrapCollection(await apiFetch("/api/v2/stock-alerts/snoozed", token));
}

async function runReplenishment(token, companyId) {
  await apiFetch("/api/v2/replenishment/run", token, {
    method: "POST",
    body: JSON.stringify({ companyId }),
  });

  return unwrapCollection(await apiFetch(`/api/v2/replenishment/recommendations?status=open&companyId=${companyId}`, token));
}

async function convertRecommendation(token, recommendationId, sectorId) {
  return unwrapEntity(await apiFetch(`/api/v2/replenishment/recommendations/${recommendationId}/convert-to-request`, token, {
    method: "POST",
    body: JSON.stringify({
      sectorId,
      priority: "high",
      reason: "Batch 18 smoke replenishment conversion",
      justification: "Generated from Batch 18 smoke recommendation.",
    }),
  }));
}

async function captureUi(page, session, requestId) {
  await seedBrowserSession(page, session);

  const targets = [
    {
      name: "stock-alerts-page.png",
      url: `${FRONTEND_URL}/stock-alerts`,
    },
    {
      name: "product-request-page.png",
      url: `${FRONTEND_URL}/product-request-details/${requestId}`,
    },
  ];

  const results = [];

  for (const target of targets) {
    try {
      await page.goto(target.url, { waitUntil: "networkidle", timeout: 20000 });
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
  await recordProgress("Authenticating and resolving master references.");

  const session = await authenticateApi();
  const token = session.token;
  const userId = session.user?.id;

  if (!userId) {
    throw new Error("Authenticated user details are unavailable for Batch 18 smoke.");
  }

  await recordProgress("Resolved authenticated user.", { userId });
  const references = await resolveReferences(token, session.user);
  await recordProgress("Resolved reference master data.", { companyId: references.company.id, sectorId: references.sector.id, vendorId: references.vendor.id });
  const product = await createProduct(token, references.company.id);
  await recordProgress("Created product.", { productId: product.id });
  const reorderPolicy = await createReorderPolicy(token, references.company.id, product.id, references.sector.id);
  await recordProgress("Created reorder policy.", { reorderPolicyId: reorderPolicy.id });
  const purchaseOrder = await createPurchaseOrder(token, references, product, userId);
  const approvedPurchaseOrder = await approvePurchaseOrder(token, purchaseOrder);
  await recordProgress("Created and approved purchase order.", { purchaseOrderId: approvedPurchaseOrder.id });
  const grn = await createAndReceiveGrn(token, approvedPurchaseOrder, userId);
  await recordProgress("Created and verified GRN.", { grnId: grn.id });
  const putaway = await putAwayStock(token, grn);
  await recordProgress("Completed putaway.", { putawayId: putaway.id });
  const stockBeforeAdjustment = await findStockForProduct(token, product.id, references.sector.id);
  const adjustedStock = await adjustStockIntoLowBand(token, stockBeforeAdjustment);
  await recordProgress("Adjusted stock into low band.", { stockId: adjustedStock.id });
  const alert = await generateLowStockAlert(token, references.company.id, product.id);
  await recordProgress("Generated low stock alert.", { alertId: alert.id });
  const beforeSnooze = await fetchAlertDetails(token, alert.id);
  const afterSnooze = await snoozeAlert(token, alert.id);
  await recordProgress("Snoozed alert and captured active history.", { alertId: alert.id });
  const snoozedAlerts = await getSnoozedAlerts(token);
  const afterReEnable = await reEnableAlert(token, alert.id);
  await recordProgress("Re-enabled alert and captured history.", { alertId: alert.id });
  const recommendations = await runReplenishment(token, references.company.id);
  await recordProgress("Ran replenishment planning.", { recommendationCount: recommendations.length });
  const recommendation = recommendations.find((entry) => Number(entry?.product?.id || entry?.productId) === Number(product.id));

  if (!recommendation?.id) {
    throw new Error(`No replenishment recommendation was generated for product ${product.id}.`);
  }

  const productRequest = await convertRecommendation(token, recommendation.id, references.sector.id);
  const requestDetail = unwrapEntity(await apiFetch(`/api/v2/product-requests/${productRequest.id}`, token));
  await recordProgress("Converted recommendation to product request.", { productRequestId: productRequest.id });

  const summary = {
    runStamp: RUN_STAMP,
    userId,
    references: {
      companyId: references.company.id,
      sectorId: references.sector.id,
      vendorId: references.vendor.id,
      productId: product.id,
      reorderPolicyId: reorderPolicy.id,
      purchaseOrderId: approvedPurchaseOrder.id,
      grnId: grn.id,
      putawayId: putaway.id,
      stockId: adjustedStock.id,
      stockAlertId: alert.id,
      recommendationId: recommendation.id,
      productRequestId: productRequest.id,
    },
    assertions: {
      preSnoozeHistoryCount: Array.isArray(beforeSnooze.history) ? beforeSnooze.history.length : 0,
      activeSnoozeHistoryState: afterSnooze.history?.[0]?.timelineState || null,
      activeSnoozeReason: afterSnooze.history?.[0]?.reason || null,
      snoozedListContainsAlert: snoozedAlerts.some((entry) => Number(entry.id) === Number(alert.id)),
      reEnabledHistoryState: afterReEnable.history?.[0]?.timelineState || null,
      reEnabledEndedBy: afterReEnable.history?.[0]?.endedBy?.name || null,
      adjustedAvailableQty: adjustedStock?.quantities?.available ?? adjustedStock?.availableQty ?? null,
      requestNo: requestDetail?.requestNo || requestDetail?.request_no || null,
      requestItemCount: Array.isArray(requestDetail?.items) ? requestDetail.items.length : 0,
    },
  };

  if (summary.assertions.activeSnoozeHistoryState !== "active") {
    throw new Error(`Expected active snooze history state, received ${summary.assertions.activeSnoozeHistoryState || "null"}.`);
  }

  if (summary.assertions.reEnabledHistoryState !== "manual_reenabled") {
    throw new Error(`Expected manual_reenabled history state, received ${summary.assertions.reEnabledHistoryState || "null"}.`);
  }

  if (!summary.assertions.snoozedListContainsAlert) {
    throw new Error("Snoozed stock-alert queue did not include the newly snoozed alert.");
  }

  if (!summary.assertions.requestItemCount) {
    throw new Error("Converted product request did not return any request items.");
  }

  if (CAPTURE_UI) {
    const browser = await chromium.launch({ headless: true });

    try {
      const page = await browser.newPage();
      summary.uiCapture = await captureUi(page, session, productRequest.id);
      await writeArtifact("ui-capture.json", summary.uiCapture);
    } finally {
      await browser.close();
    }
  } else {
    summary.uiCapture = { skipped: true, reason: "Set BATCH18_CAPTURE_UI=1 to enable Playwright page screenshots." };
  }

  await writeArtifact("summary.json", summary);
  console.log(JSON.stringify(summary, null, 2));
}

main().catch(async (error) => {
  const payload = {
    runStamp: RUN_STAMP,
    error: error.message,
    stack: error.stack,
  };

  try {
    await prepareArtifacts();
    await writeArtifact("failure.json", payload);
  } catch {
    // Ignore artifact write failures after the primary smoke failure.
  }

  console.error(error);
  process.exitCode = 1;
});