import { chromium } from "playwright";
import { addDays, createSmokeContext, toNumber, unwrapCollection, unwrapEntity } from "./smoke-common.mjs";

const smoke = createSmokeContext({ batchKey: "batch05", envPrefix: "BATCH05" });
const PURCHASE_REQUISITION_PERMISSIONS = ["purchase_requisition.read"];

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
    throw new Error(`No ${label} records are available for Batch 05 smoke.`);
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
      name: `Batch 05 Smoke Department ${Date.now()}`,
      description: "Seeded for Batch 05 requisition smoke",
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

  return {
    companyId: company.id,
    sectorId: sector.id,
    departmentId: department.id,
    products: (scopedProducts.length ? scopedProducts : products).slice(0, 2),
  };
}

function makeProductRequestPayload(candidate) {
  return {
    requestType: "consumption",
    priority: "medium",
    requiredDate: addDays(4),
    reason: "Batch 05 source request",
    justification: "Batch 05 requisition conversion source",
    companyId: candidate.companyId,
    sectorId: candidate.sectorId,
    departmentId: candidate.departmentId,
    items: candidate.products.slice(0, 1).map((product) => ({
      productId: product.id,
      requestedQty: 4,
      unit: getUnitName(product),
      estimatedUnitPrice: getUnitPrice(product),
      remarks: "Batch 05 source request line",
      status: "pending",
    })),
  };
}

async function createProductRequest(token, payload) {
  return unwrapEntity(await smoke.apiFetch("/api/v2/product-requests", token, {
    method: "POST",
    body: JSON.stringify(payload),
  }));
}

async function submitProductRequest(token, id) {
  return unwrapEntity(await smoke.apiFetch(`/api/v2/product-requests/${id}/submit`, token, { method: "POST" }));
}

async function approveProductRequest(token, id) {
  return unwrapEntity(await smoke.apiFetch(`/api/v2/product-requests/${id}/approve`, token, {
    method: "POST",
    body: JSON.stringify({ comments: "Batch 05 source request approval" }),
  }));
}

function makeRequisitionPayload(candidate, overrides = {}) {
  return {
    companyId: candidate.companyId,
    sectorId: candidate.sectorId,
    departmentId: candidate.departmentId,
    prType: "standard",
    priority: "medium",
    prDate: new Date().toISOString().slice(0, 10),
    requiredDate: addDays(7),
    title: "Batch 05 manual requisition",
    justification: "Batch 05 manual requisition justification",
    termsConditions: "Batch 05 terms",
    note: "Batch 05 note",
    items: candidate.products.map((product, index) => ({
      productId: product.id,
      quantity: index === 0 ? 6 : 2,
      orderedQty: 0,
      uom: getUnitName(product),
      estimatedPrice: getUnitPrice(product),
      taxRate: 0,
      specifications: `Batch 05 manual item ${index + 1}`,
      remarks: `Batch 05 manual line ${index + 1}`,
      status: "pending",
    })),
    ...overrides,
  };
}

async function createRequisition(token, payload) {
  return unwrapEntity(await smoke.apiFetch("/api/v2/purchase-requisitions", token, {
    method: "POST",
    body: JSON.stringify(payload),
  }));
}

async function updateRequisition(token, id, payload) {
  return unwrapEntity(await smoke.apiFetch(`/api/v2/purchase-requisitions/${id}`, token, {
    method: "PUT",
    body: JSON.stringify(payload),
  }));
}

async function getRequisition(token, id) {
  return unwrapEntity(await smoke.apiFetch(`/api/v2/purchase-requisitions/${id}`, token));
}

async function submitRequisition(token, id) {
  return unwrapEntity(await smoke.apiFetch(`/api/v2/purchase-requisitions/${id}/submit`, token, {
    method: "POST",
    body: JSON.stringify({ comments: "Batch 05 requisition submit" }),
  }));
}

async function approveRequisition(token, id) {
  return unwrapEntity(await smoke.apiFetch(`/api/v2/purchase-requisitions/${id}/approve`, token, {
    method: "POST",
    body: JSON.stringify({ comments: "Batch 05 requisition approval" }),
  }));
}

async function getApprovalHistory(token, id) {
  return unwrapCollection(await smoke.apiFetch(`/api/v2/purchase-requisitions/${id}/approval-history`, token));
}

async function convertFromRequests(token, payload) {
  return unwrapEntity(await smoke.apiFetch("/api/v2/purchase-requisitions/from-requests", token, {
    method: "POST",
    body: JSON.stringify(payload),
  }));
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
  smoke.logStep("Authenticating and selecting Batch 05 requisition candidates");

  const session = await smoke.authenticateApi();
  const candidate = await findCandidate(session.token, session.user);
  await smoke.writeArtifact("candidate.json", candidate);

  smoke.logStep("Creating, updating, and approving a manual requisition");
  const manualDraft = await createRequisition(session.token, makeRequisitionPayload(candidate));
  const manualUpdated = await updateRequisition(session.token, manualDraft.id, makeRequisitionPayload(candidate, {
    title: "Batch 05 updated requisition",
    items: makeRequisitionPayload(candidate).items.map((item, index) => ({
      ...item,
      quantity: index === 0 ? 8 : item.quantity,
    })),
  }));
  await submitRequisition(session.token, manualUpdated.id);
  const approvalHistory = await getApprovalHistory(session.token, manualUpdated.id);
  if (!approvalHistory.length) {
    throw new Error("Batch 05 requisition submission did not create approval-history entries.");
  }
  await approveRequisition(session.token, manualUpdated.id);
  const manualApproved = await getRequisition(session.token, manualUpdated.id);

  smoke.logStep("Creating an approved product request for conversion");
  const approvedRequest = await createProductRequest(session.token, makeProductRequestPayload(candidate));
  await submitProductRequest(session.token, approvedRequest.id);
  await approveProductRequest(session.token, approvedRequest.id);

  smoke.logStep("Converting the approved product request into a requisition");
  const convertedDraft = await convertFromRequests(session.token, {
    requestIds: [approvedRequest.id],
    companyId: candidate.companyId,
    sectorId: candidate.sectorId,
    prType: "standard",
    priority: "high",
    requiredDate: addDays(6),
    justification: "Batch 05 conversion requisition",
  });
  const convertedRecord = await getRequisition(session.token, convertedDraft.id);

  if (!(convertedRecord.productRequests || []).length) {
    throw new Error("Batch 05 conversion requisition did not retain linked product requests.");
  }

  const browser = await chromium.launch({ headless: true });

  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1200 } });
    await smoke.seedBrowserSession(page, session, { permissions: PURCHASE_REQUISITION_PERMISSIONS });

    await openAndAssert(page, {
      url: `${smoke.FRONTEND_URL}/purchase-requisitions`,
      text: "Purchase Requisitions",
      screenshot: "purchase-requisitions-index.png",
    });

    await openAndAssert(page, {
      url: `${smoke.FRONTEND_URL}/purchase-requisition-details/${manualApproved.id}`,
      text: manualApproved.prNo,
      screenshot: "purchase-requisition-details.png",
    });
  } finally {
    await browser.close();
  }

  const summary = {
    runStamp: smoke.RUN_STAMP,
    manualRequisitionId: manualApproved.id,
    manualStatus: manualApproved.status,
    manualHistoryCount: approvalHistory.length,
    convertedRequisitionId: convertedRecord.id,
    convertedStatus: convertedRecord.status,
    linkedSourceRequestCount: (convertedRecord.productRequests || []).length,
  };

  if (summary.manualStatus !== "approved") {
    throw new Error(`Expected approved manual requisition status, received ${summary.manualStatus || "null"}.`);
  }

  await smoke.writeArtifact("summary.json", summary);
  smoke.logStep(`Batch 05 smoke completed: ${JSON.stringify(summary)}`);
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