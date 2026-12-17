import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { chromium } from "playwright";

const FRONTEND_URL = process.env.BATCH12_FRONTEND_URL || "http://127.0.0.1:5173";
const BACKEND_URL = process.env.BATCH12_BACKEND_URL || "http://127.0.0.1:8000";
const LOGIN_EMAIL = process.env.BATCH12_EMAIL || "admin@demo.local";
const LOGIN_PASSWORD = process.env.BATCH12_PASSWORD || "password";
const API_TIMEOUT_MS = Number(process.env.BATCH12_API_TIMEOUT_MS || 30000);
const RUN_STAMP = new Date().toISOString().replace(/[TZ:.]/g, "-").replace(/-$/, "");
const ARTIFACT_ROOT = path.resolve("tests", "artifacts", "batch12");
const ARTIFACT_DIR = path.join(ARTIFACT_ROOT, RUN_STAMP);
const SMOKE_QTY = Number(process.env.BATCH12_QTY || 1);

function logStep(message) {
  console.log(`[batch12-smoke] ${message}`);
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

async function authenticate(page) {
  return page.evaluate(async ({ backendUrl, email, password }) => {
    const loginResponse = await fetch(`${backendUrl}/api/v2/a/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ email, password }),
    });

    const loginPayload = await loginResponse.json();

    if (!loginResponse.ok || !loginPayload?.token) {
      throw new Error(`Login failed: ${loginPayload?.message || loginResponse.status}`);
    }

    const token = loginPayload.token;
    const sessionTime = Date.now();
    localStorage.setItem("token", token);
    localStorage.setItem("loginTime", String(sessionTime));
    localStorage.setItem("lastActivityTime", String(sessionTime));

    const userResponse = await fetch(`${backendUrl}/api/v2/get-my-info`, {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
    });
    const userPayload = await userResponse.json();

    if (!userResponse.ok) {
      throw new Error(`Failed to load current user: ${userPayload?.message || userResponse.status}`);
    }

    const user = userPayload?.user || userPayload || null;
    localStorage.setItem("user", JSON.stringify(user));

    return { token, user };
  }, {
    backendUrl: BACKEND_URL,
    email: LOGIN_EMAIL,
    password: LOGIN_PASSWORD,
  });
}

async function settleAfterNavigation(page) {
  try {
    await page.waitForLoadState("networkidle", { timeout: 10000 });
  } catch {
    await page.waitForTimeout(1200);
  }
}

async function findStockCandidate(token) {
  const [companies, stocks] = await Promise.all([
    apiFetch("/api/v2/companies", token),
    apiFetch("/api/v2/stock?per_page=200&availableOnly=1", token),
  ]);

  const company = unwrapCollection(companies)[0];
  const stock = unwrapCollection(stocks).find((record) => {
    const available = toNumber(record?.quantities?.available ?? record?.availableQty ?? record?.quantity, 0);
    return available >= SMOKE_QTY && Number(record?.product?.id || record?.productId) && Number(record?.sector?.id || record?.sectorId);
  });

  if (!company?.id) {
    throw new Error("No company is available for Batch 12 smoke.");
  }

  if (!stock) {
    throw new Error("No stock row with available quantity was found for Batch 12 smoke.");
  }

  return {
    companyId: company.id,
    stockId: stock.id || null,
    sectorId: stock?.sector?.id || stock?.sectorId,
    sectorName: stock?.sector?.name || stock?.sector?.salesPointName || null,
    productId: stock?.product?.id || stock?.productId,
    productName: stock?.product?.productName || stock?.product?.name || null,
    availableQty: toNumber(stock?.quantities?.available ?? stock?.availableQty ?? stock?.quantity, 0),
    uom: stock?.uom || "pcs",
    unitCost: toNumber(stock?.unitCost ?? stock?.averageCost ?? 0, 0),
    batchNo: stock?.batchNo || null,
  };
}

async function findVendor(token) {
  const payload = await apiFetch("/api/v2/vendors?limit=50", token);
  const vendor = unwrapCollection(payload)[0];

  if (!vendor?.id) {
    throw new Error("No vendor is available for Batch 12 vendor-return smoke.");
  }

  return vendor;
}

async function findActiveWarranty(token) {
  const payload = await apiFetch("/api/v2/warranties?status=active", token);
  const warranty = unwrapCollection(payload)[0];

  if (!warranty?.id) {
    throw new Error("No active warranty is available for Batch 12 warranty-claim smoke.");
  }

  return warranty;
}

async function createWastage(token, candidate) {
  return unwrapEntity(await apiFetch("/api/v2/wastages", token, {
    method: "POST",
    body: JSON.stringify({
      companyId: candidate.companyId,
      sectorId: candidate.sectorId,
      wastageDate: new Date().toISOString().slice(0, 10),
      wastageType: "damaged",
      reason: "Batch 12 smoke",
      description: "Smoke-created wastage flow",
      remarks: "Batch 12 smoke",
    }),
  }));
}

async function addWastageItem(token, wastageId, candidate) {
  return unwrapEntity(await apiFetch(`/api/v2/wastages/${wastageId}/items`, token, {
    method: "POST",
    body: JSON.stringify({
      productId: candidate.productId,
      stockId: candidate.stockId,
      quantity: SMOKE_QTY,
      uom: candidate.uom,
      unitCost: candidate.unitCost,
      batchNo: candidate.batchNo,
      remarks: "Batch 12 smoke wastage item",
    }),
  }));
}

async function transitionWastage(token, wastageId) {
  await apiFetch(`/api/v2/wastages/${wastageId}/submit`, token, { method: "POST" });
  await apiFetch(`/api/v2/wastages/${wastageId}/approve`, token, { method: "POST" });
  return unwrapEntity(await apiFetch(`/api/v2/wastages/${wastageId}`, token));
}

async function createDisposalFromWastage(token, wastageId) {
  return unwrapEntity(await apiFetch(`/api/v2/wastages/${wastageId}/create-disposal`, token, { method: "POST" }));
}

async function transitionDisposal(token, disposalId) {
  await apiFetch(`/api/v2/disposals/${disposalId}/submit`, token, { method: "POST" });
  await apiFetch(`/api/v2/disposals/${disposalId}/approve`, token, { method: "POST" });
  await apiFetch(`/api/v2/disposals/${disposalId}/complete`, token, {
    method: "POST",
    body: JSON.stringify({
      recoveryValue: 0,
      disposedTo: "Batch 12 Smoke Write-Off",
      remarks: "Batch 12 smoke completion",
    }),
  });

  return unwrapEntity(await apiFetch(`/api/v2/disposals/${disposalId}`, token));
}

async function createVendorReturn(token, candidate, vendor) {
  return unwrapEntity(await apiFetch("/api/v2/vendor-returns", token, {
    method: "POST",
    body: JSON.stringify({
      companyId: candidate.companyId,
      sectorId: candidate.sectorId,
      vendorId: vendor.id,
      returnDate: new Date().toISOString().slice(0, 10),
      returnReason: "quality_issue",
      expectedResolution: "replacement",
      description: "Batch 12 smoke vendor return",
      remarks: "Batch 12 smoke",
    }),
  }));
}

async function addVendorReturnItem(token, returnId, candidate) {
  return unwrapEntity(await apiFetch(`/api/v2/vendor-returns/${returnId}/items`, token, {
    method: "POST",
    body: JSON.stringify({
      productId: candidate.productId,
      quantity: SMOKE_QTY,
      unitPrice: candidate.unitCost,
      batchNo: candidate.batchNo,
      defectDescription: "Batch 12 smoke defect",
    }),
  }));
}

async function transitionVendorReturn(token, returnId) {
  logStep(`Submitting vendor return ${returnId}`);
  await apiFetch(`/api/v2/vendor-returns/${returnId}/submit`, token, { method: "POST" });
  logStep(`Approving vendor return ${returnId}`);
  await apiFetch(`/api/v2/vendor-returns/${returnId}/approve`, token, { method: "POST" });
  logStep(`Shipping vendor return ${returnId}`);
  await apiFetch(`/api/v2/vendor-returns/${returnId}/ship`, token, {
    method: "POST",
    body: JSON.stringify({
      shipmentMethod: "courier",
      trackingNo: `B12-${Date.now()}`,
    }),
  });
  logStep(`Marking vendor return ${returnId} received by vendor`);
  await apiFetch(`/api/v2/vendor-returns/${returnId}/received-by-vendor`, token, { method: "POST" });
  logStep(`Closing vendor return ${returnId}`);
  await apiFetch(`/api/v2/vendor-returns/${returnId}/close`, token, { method: "POST" });

  return unwrapEntity(await apiFetch(`/api/v2/vendor-returns/${returnId}`, token));
}

async function createWarrantyClaim(token, warranty) {
  return unwrapEntity(await apiFetch(`/api/v2/warranties/${warranty.id}/claims`, token, {
    method: "POST",
    body: JSON.stringify({
      issueTitle: "Batch 12 smoke claim",
      issueDescription: "Smoke-created warranty claim flow",
      issueOccurredDate: new Date().toISOString().slice(0, 10),
      claimType: "replacement",
      claimAmount: 0,
      remarks: "Batch 12 smoke",
    }),
  }));
}

async function transitionWarrantyClaim(token, claimId) {
  await apiFetch(`/api/v2/warranty-claims/${claimId}/submit`, token, { method: "POST" });
  await apiFetch(`/api/v2/warranty-claims/${claimId}/acknowledge`, token, {
    method: "POST",
    body: JSON.stringify({
      vendorTicketNo: `WT-${Date.now()}`,
      remarks: "Batch 12 smoke acknowledge",
    }),
  });
  await apiFetch(`/api/v2/warranty-claims/${claimId}/complete`, token, {
    method: "POST",
    body: JSON.stringify({
      resolution: "replaced",
      approvedAmount: 0,
      resolutionDetails: "Batch 12 smoke completion",
    }),
  });

  return unwrapEntity(await apiFetch(`/api/v2/warranty-claims/${claimId}`, token));
}

async function visitCreatePages(page) {
  const checkpoints = [
    { pathName: "/wastage-create", heading: /new wastage entry/i, screenshotName: "01-wastage-create.png" },
    { pathName: "/vendor-return-create", heading: /new vendor return/i, screenshotName: "02-vendor-return-create.png" },
    { pathName: "/warranty-claim-create", heading: /new warranty claim/i, screenshotName: "03-warranty-claim-create.png" },
    { pathName: "/disposal-create", heading: /new disposal decision/i, screenshotName: "04-disposal-create.png" },
  ];

  for (const checkpoint of checkpoints) {
    logStep(`Opening ${checkpoint.pathName}`);
    await page.goto(`${FRONTEND_URL}${checkpoint.pathName}`, { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: checkpoint.heading }).waitFor({ timeout: 30000 });
    await settleAfterNavigation(page);
    await screenshot(page, checkpoint.screenshotName);
  }
}

async function visitDetailPage(page, urlPath, headingText, statusText, screenshotName) {
  await page.goto(`${FRONTEND_URL}${urlPath}`, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: headingText, exact: false }).waitFor({ timeout: 30000 });
  if (statusText) {
    await page.getByText(statusText, { exact: false }).first().waitFor({ timeout: 30000 });
  }
  await settleAfterNavigation(page);
  await screenshot(page, screenshotName);
}

async function main() {
  await prepareArtifacts();

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1200 } });
  const page = await context.newPage();
  const warnings = [];

  try {
    logStep(`Opening login page at ${FRONTEND_URL}`);
    await page.goto(FRONTEND_URL, { waitUntil: "domcontentloaded" });
    await screenshot(page, "00-login.png");

    logStep("Authenticating through API");
    const session = await authenticate(page);
    if (!session?.user?.id) {
      throw new Error("Authenticated user did not include an id for Batch 12 smoke.");
    }

    await page.goto(`${FRONTEND_URL}/dashboard`, { waitUntil: "domcontentloaded" });
    await page.reload({ waitUntil: "domcontentloaded" });
    await settleAfterNavigation(page);
    await screenshot(page, "00-dashboard.png");

    logStep("Selecting live candidates for Batch 12 flows");
    const [stockCandidate, vendor, warranty] = await Promise.all([
      findStockCandidate(session.token),
      findVendor(session.token),
      findActiveWarranty(session.token),
    ]);
    await writeArtifact("candidates.json", {
      stockCandidate,
      vendor: {
        id: vendor.id,
        code: vendor.vendor_code || null,
        name: vendor.display_name || vendor.legal_name || vendor.name || null,
      },
      warranty: {
        id: warranty.id,
        code: warranty.serialNo || warranty.assetTag || null,
        productId: warranty.productId,
        vendorId: warranty.vendorId,
      },
    });
    await writeArtifact("progress.json", { stage: "candidates-selected" });

    logStep("Creating and completing wastage plus disposal workflow");
    const createdWastage = await createWastage(session.token, stockCandidate);
    logStep(`Created wastage ${createdWastage.id}`);
    await addWastageItem(session.token, createdWastage.id, stockCandidate);
    logStep(`Added wastage item to ${createdWastage.id}`);
    const approvedWastage = await transitionWastage(session.token, createdWastage.id);
    logStep(`Approved wastage ${createdWastage.id}`);
    const disposalDraft = await createDisposalFromWastage(session.token, createdWastage.id);
    logStep(`Created disposal ${disposalDraft.id} from wastage ${createdWastage.id}`);
    const completedDisposal = await transitionDisposal(session.token, disposalDraft.id);
    logStep(`Completed disposal ${completedDisposal.id}`);
    const disposedWastage = unwrapEntity(await apiFetch(`/api/v2/wastages/${createdWastage.id}`, session.token));
    await writeArtifact("progress.json", { stage: "wastage-disposal-complete", wastageId: disposedWastage.id, disposalId: completedDisposal.id });

    logStep("Creating and completing vendor-return workflow");
    const createdVendorReturn = await createVendorReturn(session.token, stockCandidate, vendor);
    logStep(`Created vendor return ${createdVendorReturn.id}`);
    await addVendorReturnItem(session.token, createdVendorReturn.id, stockCandidate);
    logStep(`Added vendor-return item to ${createdVendorReturn.id}`);
    await writeArtifact("progress.json", { stage: "vendor-return-draft-ready", vendorReturnId: createdVendorReturn.id });
    const closedVendorReturn = await transitionVendorReturn(session.token, createdVendorReturn.id);
    logStep(`Closed vendor return ${closedVendorReturn.id}`);
    await writeArtifact("progress.json", { stage: "vendor-return-complete", vendorReturnId: closedVendorReturn.id });

    logStep("Creating and completing warranty-claim workflow");
    const createdClaim = await createWarrantyClaim(session.token, warranty);
    logStep(`Created warranty claim ${createdClaim.id}`);
    const completedClaim = await transitionWarrantyClaim(session.token, createdClaim.id);
    logStep(`Completed warranty claim ${completedClaim.id}`);
    await writeArtifact("progress.json", { stage: "warranty-claim-complete", warrantyClaimId: completedClaim.id });

    if (approvedWastage?.status !== "approved" && approvedWastage?.status !== "pending_disposal") {
      throw new Error(`Wastage did not reach an approved state; received ${approvedWastage?.status || "unknown"}.`);
    }

    if (disposedWastage?.status !== "disposed") {
      throw new Error(`Wastage did not finish as disposed; received ${disposedWastage?.status || "unknown"}.`);
    }

    if (completedDisposal?.status !== "completed") {
      throw new Error(`Disposal did not complete; received ${completedDisposal?.status || "unknown"}.`);
    }

    if (closedVendorReturn?.status !== "closed") {
      throw new Error(`Vendor return did not close; received ${closedVendorReturn?.status || "unknown"}.`);
    }

    if (completedClaim?.status !== "completed") {
      throw new Error(`Warranty claim did not complete; received ${completedClaim?.status || "unknown"}.`);
    }

    logStep("Checking Batch 12 create pages in the browser");
    await visitCreatePages(page);
    await writeArtifact("progress.json", { stage: "create-pages-verified" });

    logStep("Checking Batch 12 detail pages in the browser");
    await visitDetailPage(page, `/wastage-details/${disposedWastage.id}`, disposedWastage.wastageNo || disposedWastage.code || `Wastage ${disposedWastage.id}`, /disposed/i, "05-wastage-details.png");
    await visitDetailPage(page, `/disposal-details/${completedDisposal.id}`, completedDisposal.disposalNo || completedDisposal.code || `Disposal ${completedDisposal.id}`, /completed/i, "06-disposal-details.png");
    await visitDetailPage(page, `/vendor-return-details/${closedVendorReturn.id}`, closedVendorReturn.returnNo || closedVendorReturn.code || `Return ${closedVendorReturn.id}`, /closed/i, "07-vendor-return-details.png");
    await visitDetailPage(page, `/warranty-claim-details/${completedClaim.id}`, completedClaim.claimNo || completedClaim.code || `Claim ${completedClaim.id}`, /completed/i, "08-warranty-claim-details.png");
    await writeArtifact("progress.json", { stage: "detail-pages-verified" });

    const summary = {
      status: "passed",
      warnings,
      frontendUrl: FRONTEND_URL,
      backendUrl: BACKEND_URL,
      wastage: {
        id: disposedWastage.id,
        code: disposedWastage.wastageNo || disposedWastage.code || null,
        status: disposedWastage.status,
      },
      disposal: {
        id: completedDisposal.id,
        code: completedDisposal.disposalNo || completedDisposal.code || null,
        status: completedDisposal.status,
      },
      vendorReturn: {
        id: closedVendorReturn.id,
        code: closedVendorReturn.returnNo || closedVendorReturn.code || null,
        status: closedVendorReturn.status,
      },
      warrantyClaim: {
        id: completedClaim.id,
        code: completedClaim.claimNo || completedClaim.code || null,
        status: completedClaim.status,
      },
      artifacts: ARTIFACT_DIR,
    };

    await writeArtifact("result.json", summary);
    console.log(JSON.stringify(summary, null, 2));
  } catch (error) {
    try {
      await writeArtifact("failure.json", {
        status: "failed",
        message: error.message,
        stack: error.stack || null,
      });
    } catch {
      // Ignore artifact failures so the original error is preserved.
    }

    try {
      await screenshot(page, "99-error.png");
    } catch {
      // Ignore artifact failures so the original error is preserved.
    }

    throw error;
  } finally {
    try {
      await context.close();
    } catch {
      // Ignore cleanup errors.
    }

    try {
      await browser.close();
    } catch {
      // Ignore cleanup errors.
    }
  }
}

main().then(() => {
  process.exit(0);
}).catch((error) => {
  console.error(`[batch12-smoke] ${error.stack || error.message}`);
  process.exitCode = 1;
});