import { chromium } from "playwright";
import { addDays, createSmokeContext, toNumber, unwrapCollection, unwrapEntity } from "./smoke-common.mjs";

const smoke = createSmokeContext({ batchKey: "batch04", envPrefix: "BATCH04" });
const PRODUCT_REQUEST_PERMISSIONS = ["product_request.read"];

function getUnitName(product = {}) {
  if (typeof product?.unit?.name === "string" && product.unit.name.trim()) {
    return product.unit.name;
  }

  if (typeof product?.unitName === "string" && product.unitName.trim()) {
    return product.unitName;
  }

  if (typeof product?.unit === "string" && product.unit.trim()) {
    return product.unit;
  }

  return "pcs";
}

function getUnitPrice(product = {}) {
  return toNumber(product?.basePrice || product?.averagePurchasePrice || product?.lastPurchasePrice, 1);
}

async function fetchCollection(token, apiPath, label) {
  const payload = await smoke.apiFetch(apiPath, token);
  const records = unwrapCollection(payload);

  if (!records.length) {
    throw new Error(`No ${label} records are available for Batch 04 smoke.`);
  }

  return records;
}

async function ensureDepartments(token) {
  const payload = await smoke.apiFetch("/api/v2/departments", token);
  const records = unwrapCollection(payload);

  if (records.length) {
    return records;
  }

  const created = unwrapEntity(await smoke.apiFetch("/api/v2/departments", token, {
    method: "POST",
    body: JSON.stringify({
      name: `Batch 04 Smoke Department ${Date.now()}`,
      description: "Seeded for Batch 04 product request smoke",
      depLocation: "Main Office",
    }),
  }));

  return [created];
}

async function findCandidate(token, user) {
  const [companies, sectors, departments, products] = await Promise.all([
    fetchCollection(token, "/api/v2/companies?per_page=50", "company"),
    fetchCollection(token, "/api/v2/sectors?per_page=50", "sector"),
    ensureDepartments(token),
    fetchCollection(token, "/api/v2/products?limit=100", "product"),
  ]);

  const company = companies.find((entry) => Number(entry.id) === Number(user?.companyId)) || companies[0];
  const sector = sectors.find((entry) => Number(entry.companyId || entry.company_id) === Number(company.id)) || sectors[0];
  const department = departments.find((entry) => Number(entry.companyId || entry.company?.id || company.id) === Number(company.id)) || departments[0];
  const scopedProducts = products.filter((entry) => Number(entry.companyId || entry.company?.id || company.id) === Number(company.id));
  const usableProducts = scopedProducts.length ? scopedProducts : products;

  return {
    companyId: company.id,
    sectorId: sector.id,
    departmentId: department.id,
    companyName: company.nameEn || company.nameBn || String(company.id),
    sectorName: sector.name || sector.salesPointName || String(sector.id),
    departmentName: department.name || department.departmentName || String(department.id),
    products: usableProducts.slice(0, 2),
  };
}

function makeRequestPayload(candidate, overrides = {}) {
  const products = candidate.products.length ? candidate.products : [];
  const items = products.map((product, index) => ({
    productId: product.id,
    requestedQty: index === 0 ? 5 : 3,
    unit: getUnitName(product),
    estimatedUnitPrice: getUnitPrice(product),
    remarks: `Batch 04 request line ${index + 1}`,
    specifications: `Batch 04 spec ${index + 1}`,
    status: "pending",
  }));

  return {
    requestType: "consumption",
    priority: "medium",
    requiredDate: addDays(5),
    reason: "Batch 04 smoke demand",
    justification: "Batch 04 smoke justification",
    companyId: candidate.companyId,
    sectorId: candidate.sectorId,
    departmentId: candidate.departmentId,
    items,
    ...overrides,
  };
}

async function createRequest(token, payload) {
  return unwrapEntity(await smoke.apiFetch("/api/v2/product-requests", token, {
    method: "POST",
    body: JSON.stringify(payload),
  }));
}

async function updateRequest(token, id, payload) {
  return unwrapEntity(await smoke.apiFetch(`/api/v2/product-requests/${id}`, token, {
    method: "PUT",
    body: JSON.stringify(payload),
  }));
}

async function getRequest(token, id) {
  return unwrapEntity(await smoke.apiFetch(`/api/v2/product-requests/${id}`, token));
}

async function getApprovalHistory(token, id) {
  return unwrapCollection(await smoke.apiFetch(`/api/v2/product-requests/${id}/approval-history`, token));
}

async function submitRequest(token, id) {
  return unwrapEntity(await smoke.apiFetch(`/api/v2/product-requests/${id}/submit`, token, { method: "POST" }));
}

async function approveRequest(token, id) {
  return unwrapEntity(await smoke.apiFetch(`/api/v2/product-requests/${id}/approve`, token, {
    method: "POST",
    body: JSON.stringify({ comments: "Batch 04 smoke approval" }),
  }));
}

async function rejectRequest(token, id) {
  return unwrapEntity(await smoke.apiFetch(`/api/v2/product-requests/${id}/reject`, token, {
    method: "POST",
    body: JSON.stringify({ reason: "Batch 04 smoke rejection reason" }),
  }));
}

async function cancelRequest(token, id) {
  return unwrapEntity(await smoke.apiFetch(`/api/v2/product-requests/${id}/cancel`, token, { method: "POST" }));
}

async function openAndAssert(page, target) {
  await page.goto(target.url, { waitUntil: "domcontentloaded", timeout: 25000 });
  await page.locator("body").waitFor({ timeout: 15000 });
  await page.locator(`text=${target.text}`).first().waitFor({ timeout: 30000 });

  if (smoke.CAPTURE_UI) {
    await smoke.screenshot(page, target.screenshot);
  }
}

async function main() {
  await smoke.prepareArtifacts();
  smoke.logStep("Authenticating and selecting Batch 04 request candidates");

  const session = await smoke.authenticateApi();
  const candidate = await findCandidate(session.token, session.user);
  await smoke.writeArtifact("candidate.json", candidate);

  smoke.logStep("Creating and updating a draft product request");
  const initialDraft = await createRequest(session.token, makeRequestPayload(candidate));
  const updatedDraft = await updateRequest(session.token, initialDraft.id, makeRequestPayload(candidate, {
    reason: "Batch 04 smoke updated demand",
    justification: "Batch 04 smoke updated justification",
    items: makeRequestPayload(candidate).items.map((item, index) => ({
      ...item,
      requestedQty: index === 0 ? 7 : item.requestedQty,
    })),
  }));

  smoke.logStep("Verifying submit and approve flow");
  const approveCandidate = await createRequest(session.token, makeRequestPayload(candidate, {
    priority: "high",
    reason: "Batch 04 approvable request",
  }));
  smoke.logStep(`Submitting approve candidate ${approveCandidate.id}`);
  await submitRequest(session.token, approveCandidate.id);
  smoke.logStep(`Loading approval history for ${approveCandidate.id}`);
  const approvalHistory = await getApprovalHistory(session.token, approveCandidate.id);
  if (!approvalHistory.length) {
    throw new Error("Batch 04 submission did not create approval-history entries.");
  }
  smoke.logStep(`Approving request ${approveCandidate.id}`);
  await approveRequest(session.token, approveCandidate.id);
  smoke.logStep(`Reloading approved request ${approveCandidate.id}`);
  const approvedRecord = await getRequest(session.token, approveCandidate.id);

  smoke.logStep("Verifying reject flow");
  const rejectCandidate = await createRequest(session.token, makeRequestPayload(candidate, {
    reason: "Batch 04 rejectable request",
  }));
  smoke.logStep(`Submitting reject candidate ${rejectCandidate.id}`);
  await submitRequest(session.token, rejectCandidate.id);
  smoke.logStep(`Rejecting request ${rejectCandidate.id}`);
  await rejectRequest(session.token, rejectCandidate.id);
  smoke.logStep(`Reloading rejected request ${rejectCandidate.id}`);
  const rejectedRecord = await getRequest(session.token, rejectCandidate.id);

  smoke.logStep("Verifying cancel flow");
  const cancelCandidate = await createRequest(session.token, makeRequestPayload(candidate, {
    reason: "Batch 04 cancellable request",
  }));
  smoke.logStep(`Cancelling request ${cancelCandidate.id}`);
  await cancelRequest(session.token, cancelCandidate.id);
  smoke.logStep(`Reloading cancelled request ${cancelCandidate.id}`);
  const cancelledRecord = await getRequest(session.token, cancelCandidate.id);

  const browser = await chromium.launch({ headless: true });

  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1200 } });
    await smoke.seedBrowserSession(page, session, { permissions: PRODUCT_REQUEST_PERMISSIONS });

    smoke.logStep("Opening product request index UI");

    await openAndAssert(page, {
      url: `${smoke.FRONTEND_URL}/product-requests`,
      text: "Product Requests",
      screenshot: "product-request-index.png",
    });

    smoke.logStep("Opening product request detail UI");

    await openAndAssert(page, {
      url: `${smoke.FRONTEND_URL}/product-request-details/${approvedRecord.id}`,
      text: approvedRecord.requestNo,
      screenshot: "product-request-details.png",
    });

    smoke.logStep("Finished Batch 04 UI checks");
  } finally {
    await browser.close();
  }

  const summary = {
    runStamp: smoke.RUN_STAMP,
    draftRequestId: updatedDraft.id,
    updatedDraftFirstQty: updatedDraft.items?.[0]?.requestedQty || null,
    approvedRequestId: approvedRecord.id,
    approvedStatus: approvedRecord.status,
    approvalHistoryCount: approvalHistory.length,
    rejectedRequestId: rejectedRecord.id,
    rejectedStatus: rejectedRecord.status,
    cancelledRequestId: cancelledRecord.id,
    cancelledStatus: cancelledRecord.status,
  };

  if (summary.approvedStatus !== "approved") {
    throw new Error(`Expected approved request status, received ${summary.approvedStatus || "null"}.`);
  }

  if (summary.rejectedStatus !== "rejected") {
    throw new Error(`Expected rejected request status, received ${summary.rejectedStatus || "null"}.`);
  }

  if (summary.cancelledStatus !== "cancelled") {
    throw new Error(`Expected cancelled request status, received ${summary.cancelledStatus || "null"}.`);
  }

  await smoke.writeArtifact("summary.json", summary);
  smoke.logStep(`Batch 04 smoke completed: ${JSON.stringify(summary)}`);
}

main().catch(async (error) => {
  await smoke.prepareArtifacts();
  await smoke.writeArtifact("failure.json", {
    runStamp: smoke.RUN_STAMP,
    message: error.message,
    stack: error.stack,
  });
  console.error(error);
  process.exitCode = 1;
});