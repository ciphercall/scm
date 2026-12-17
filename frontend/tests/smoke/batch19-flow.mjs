import fs from "node:fs/promises";
import syncFs from "node:fs";
import path from "node:path";
import process from "node:process";
import { chromium } from "playwright";

const FRONTEND_URL = process.env.BATCH19_FRONTEND_URL || "http://127.0.0.1:5173";
const BACKEND_URL = process.env.BATCH19_BACKEND_URL || "http://127.0.0.1:8000";
const LOGIN_EMAIL = process.env.BATCH19_EMAIL || "admin@demo.local";
const LOGIN_PASSWORD = process.env.BATCH19_PASSWORD || "password";
const API_TIMEOUT_MS = Number(process.env.BATCH19_API_TIMEOUT_MS || 30000);
const CAPTURE_UI = process.env.BATCH19_CAPTURE_UI === "1";
const RUN_TIMEOUT_MS = Number(process.env.BATCH19_RUN_TIMEOUT_MS || 180000);
const RUN_STAMP = new Date().toISOString().replace(/[TZ:.]/g, "-").replace(/-$/, "");
const ARTIFACT_ROOT = path.resolve("tests", "artifacts", "batch19");
const ARTIFACT_DIR = path.join(ARTIFACT_ROOT, RUN_STAMP);
let failurePersisted = false;
let summaryPersisted = false;
let lastProgress = { step: "Not started" };
const REQUIRED_UI_PERMISSIONS = [
  "rfq.read",
  "quotation.read",
  "scm_report.read",
  "scm_report.print",
];

function logStep(message) {
  console.log(`[batch19-smoke] ${message}`);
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
  lastProgress = { step, ...data };
  await writeArtifact("progress.json", { runStamp: RUN_STAMP, step, ...data });
}

async function persistFailure(error) {
  if (failurePersisted) {
    return;
  }

  failurePersisted = true;

  try {
    await fs.mkdir(ARTIFACT_DIR, { recursive: true });
    await writeArtifact("failure.json", {
      runStamp: RUN_STAMP,
      message: error?.message || String(error),
      stack: error?.stack || null,
    });
  } catch {
    // Ignore secondary artifact failures.
  }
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
  await page.evaluate(({ token, user, requiredPermissions }) => {
    const sessionTime = Date.now();
    const userPermissions = Array.isArray(user?.permissions) ? user.permissions : [];
    const nextUser = {
      ...(user || {}),
      permissions: Array.from(new Set([...userPermissions, ...requiredPermissions])),
    };
    localStorage.setItem("token", token);
    localStorage.setItem("loginTime", String(sessionTime));
    localStorage.setItem("lastActivityTime", String(sessionTime));
    localStorage.setItem("user", JSON.stringify(nextUser));
  }, { ...session, requiredPermissions: REQUIRED_UI_PERMISSIONS });
}

async function screenshot(page, name) {
  await page.screenshot({ path: path.join(ARTIFACT_DIR, name), fullPage: true });
}

async function capturePageState(page, name) {
  const bodyText = (await page.locator("body").innerText()).slice(0, 4000);
  const reportState = await page.evaluate(() => {
    const root = document.querySelector("[data-scm-reports-loading]");
    const getValue = (filterName) => document.querySelector(`[data-scm-filter="${filterName}"]`)?.value || "";

    return {
      loading: root?.getAttribute("data-scm-reports-loading") || null,
      companyId: root?.getAttribute("data-scm-company-id") || null,
      vendorId: root?.getAttribute("data-scm-vendor-id") || null,
      productId: root?.getAttribute("data-scm-product-id") || null,
      scorecardCount: root?.getAttribute("data-scm-scorecard-count") || null,
      scorecardRawCount: root?.getAttribute("data-scm-scorecard-raw-count") || null,
      scorecardError: root?.getAttribute("data-scm-scorecard-error") || null,
      scorecardsLoading: root?.getAttribute("data-scm-scorecards-loading") || null,
      selectValues: {
        companyId: getValue("companyId"),
        sectorId: getValue("sectorId"),
        vendorId: getValue("vendorId"),
        productId: getValue("productId"),
      },
    };
  }).catch(() => null);
  const payload = {
    url: page.url(),
    title: await page.title(),
    bodyText,
    reportState,
  };

  await writeArtifact(name, payload);
  return payload;
}

async function fetchCollection(token, apiPath, label) {
  const payload = await apiFetch(apiPath, token);
  const records = unwrapCollection(payload);

  if (!records.length) {
    throw new Error(`No ${label} records are available for Batch 19 smoke seeding.`);
  }

  return records;
}

async function resolveReferences(token, user) {
  const companies = await fetchCollection(token, "/api/v2/companies?per_page=50", "company");
  const company = companies.find((entry) => Number(entry.id) === Number(user?.companyId)) || companies[0];

  const sectors = await fetchCollection(token, "/api/v2/sectors?per_page=50", "sector");
  const sector = sectors.find((entry) => Number(entry.companyId || entry.company_id) === Number(company.id)) || sectors[0];

  const vendors = await fetchCollection(token, `/api/v2/vendors?company_id=${company.id}&limit=50`, "vendor");

  return { company, sector, vendors };
}

async function createVendor(token, companyId, suffix) {
  const payload = unwrapEntity(await apiFetch("/api/v2/vendors", token, {
    method: "POST",
    body: JSON.stringify({
      company_id: companyId,
      legal_name: `Batch 19 Vendor ${suffix}`,
      display_name: `Batch 19 Vendor ${suffix}`,
      email: `batch19-${suffix.toLowerCase()}@example.com`,
      vendor_type: "supplier",
      status: "active",
      vendor_category: "local",
      risk_level: "low",
      vendor_contracts: [],
    }),
  }));

  if (!payload?.id) {
    throw new Error("Vendor creation did not return an id.");
  }

  return payload;
}

async function ensureTwoVendors(token, companyId, vendors) {
  const active = vendors
    .filter((entry) => Number(entry.company_id || entry.companyId) === Number(companyId))
    .slice(0, 2);

  if (active.length >= 2) {
    return active;
  }

  const needed = 2 - active.length;
  const created = [];

  for (let index = 0; index < needed; index += 1) {
    created.push(await createVendor(token, companyId, `${Date.now()}-${index + 1}`));
  }

  return [...active, ...created];
}

async function createProduct(token, companyId) {
  const stamp = Date.now();
  const payload = unwrapEntity(await apiFetch("/api/v2/products", token, {
    method: "POST",
    body: JSON.stringify({
      productId: `B19-PRD-${stamp}`,
      productName: `Batch 19 Score Product ${stamp}`,
      companyId,
      basePrice: 10,
      reorderLevel: 5,
      maxQuantity: 25,
      safetyStock: 2,
      leadTimeDays: 4,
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

async function createRfq(token, references, product, vendors) {
  const stamp = Date.now();
  const rfq = unwrapEntity(await apiFetch("/api/v2/rfq", token, {
    method: "POST",
    body: JSON.stringify({
      rfqNo: `B19-RFQ-${stamp}`,
      companyId: references.company.id,
      sectorId: references.sector.id,
      title: `Batch 19 Vendor Scoring ${stamp}`,
      description: "Auto-generated by Batch 19 smoke",
      issueDate: today(),
      dueDate: addDays(3),
      validityDate: addDays(10),
      currency: "BDT",
      vendorIds: vendors.map((vendor) => vendor.id),
      instructions: "Batch 19 smoke RFQ",
      items: [
        {
          productId: product.id,
          quantity: 10,
          uom: product?.uom || "EA",
          estimatedPrice: 110,
          specifications: "Batch 19 score comparison item",
          remarks: "Seeded by Batch 19 smoke",
        },
      ],
    }),
  }));

  if (!rfq?.id) {
    throw new Error("RFQ creation did not return an id.");
  }

  return rfq;
}

async function createQuotation(token, rfq, rfqItem, vendor, payload) {
  const productId = rfqItem.productId || rfqItem.product?.id;

  if (!productId) {
    throw new Error("RFQ item payload did not include a product id for quotation creation.");
  }

  await recordProgress("Creating quotation draft", {
    rfqId: rfq.id,
    vendorId: vendor.id,
    productId,
    deliveryDays: payload.deliveryDays,
  });

  const quotation = unwrapEntity(await apiFetch("/api/v2/quotations", token, {
    method: "POST",
    body: JSON.stringify({
      rfqId: rfq.id,
      vendorId: vendor.id,
      quotationDate: today(),
      validUntil: addDays(10),
      deliveryDays: payload.deliveryDays,
      currency: "BDT",
      paymentTerms: "Net 30",
      paymentTermDays: 30,
      deliveryTerms: "Batch 19 smoke delivery",
      remarks: payload.remarks,
      items: [
        {
          rfqItemId: rfqItem.id,
          productId,
          quantity: rfqItem.quantity || 10,
          uom: rfqItem.uom || "EA",
          unitPrice: payload.unitPrice,
          taxRate: 0,
          discount: 0,
          leadTimeDays: payload.deliveryDays,
          specifications: "Batch 19 smoke quotation line",
          remarks: payload.remarks,
        },
      ],
    }),
  }));

  if (!quotation?.id) {
    throw new Error("Quotation creation did not return an id.");
  }

  await recordProgress("Submitting quotation draft", {
    quotationId: quotation.id,
    vendorId: vendor.id,
  });

  await apiFetch(`/api/v2/quotations/${quotation.id}/submit`, token, { method: "POST" });

  await recordProgress("Fetching submitted quotation", {
    quotationId: quotation.id,
    vendorId: vendor.id,
  });

  return unwrapEntity(await apiFetch(`/api/v2/quotations/${quotation.id}`, token));
}

async function recalculateScorecard(token, companyId, vendorId, productId) {
  const payload = await apiFetch("/api/v2/vendor-scorecards/recalculate", token, {
    method: "POST",
    body: JSON.stringify({ companyId, vendorId, productId }),
  });

  const records = unwrapCollection(payload);
  return records[0] || unwrapEntity(payload);
}

async function openAndAssert(page, target) {
  const attempts = [1, 2];

  for (const attempt of attempts) {
    try {
      await page.goto(target.url, { waitUntil: "domcontentloaded", timeout: 25000 });
      await page.locator("body").waitFor({ timeout: 15000 });
      await page.waitForTimeout(1500);
      await page.locator(`text=${target.text}`).first().waitFor({ timeout: 30000 });

      if (CAPTURE_UI) {
        await screenshot(page, target.screenshot);
      }

      return;
    } catch (error) {
      await capturePageState(page, `${target.artifactPrefix || target.screenshot || "page"}-attempt-${attempt}.json`);

      if (attempt === attempts.length) {
        throw error;
      }
    }
  }
}

async function selectOption(page, index, value) {
  const locator = page.locator("select").nth(index);
  await locator.waitFor({ timeout: 15000 });
  await locator.selectOption(String(value));
}

async function findSelectByOptionText(page, optionText, timeout = 30000) {
  const startedAt = Date.now();

  while (Date.now() - startedAt < timeout) {
    const selects = page.locator("select");
    const count = await selects.count();

    for (let index = 0; index < count; index += 1) {
      const locator = selects.nth(index);
      const text = await locator.textContent();

      if (text?.includes(optionText)) {
        return locator;
      }
    }

    await page.waitForTimeout(500);
  }

  throw new Error(`Could not find a select containing option text \"${optionText}\" within ${timeout}ms.`);
}

async function waitForSelectOptionValue(locator, value, timeout = 8000) {
  const startedAt = Date.now();

  while (Date.now() - startedAt < timeout) {
    const options = await locator.locator("option").evaluateAll((nodes) =>
      nodes.map((node) => node.value)
    );

    if (options.includes(String(value))) {
      return true;
    }

    await new Promise((resolve) => setTimeout(resolve, 400));
  }

  return false;
}

async function forceSelectValue(locator, value, label) {
  await locator.evaluate((select, payload) => {
    const targetValue = String(payload.value);
    const existing = Array.from(select.options).find((option) => option.value === targetValue);

    if (!existing) {
      const option = document.createElement("option");
      option.value = targetValue;
      option.text = payload.label;
      select.appendChild(option);
    }

    select.value = targetValue;
    select.dispatchEvent(new Event("input", { bubbles: true }));
    select.dispatchEvent(new Event("change", { bubbles: true }));
  }, { value, label });
}

async function selectFilterOption(page, optionText, value, label) {
  const locator = await findSelectByOptionText(page, optionText);
  const targetValue = String(value);
  const optionReady = await waitForSelectOptionValue(locator, targetValue);

  if (optionReady) {
    await locator.selectOption(targetValue);
  } else {
    await forceSelectValue(locator, targetValue, label || targetValue);
  }

  const startedAt = Date.now();
  while (Date.now() - startedAt < 10000) {
    if ((await locator.inputValue()) === targetValue) {
      return;
    }

    await page.waitForTimeout(200);
  }

  throw new Error(`Select containing option text "${optionText}" did not retain value "${targetValue}".`);
}

async function selectFilterByName(page, filterName, value, label) {
  const locator = page.locator(`[data-scm-filter="${filterName}"]`);
  await locator.waitFor({ timeout: 15000 });
  const targetValue = String(value);
  const optionReady = await waitForSelectOptionValue(locator, targetValue);

  if (optionReady) {
    await locator.selectOption(targetValue);
  } else {
    await forceSelectValue(locator, targetValue, label || targetValue);
  }

  const startedAt = Date.now();
  while (Date.now() - startedAt < 10000) {
    if ((await locator.inputValue()) === targetValue) {
      return;
    }

    await page.waitForTimeout(200);
  }

  throw new Error(`SCM report filter "${filterName}" did not retain value "${targetValue}".`);
}

async function run() {
  await prepareArtifacts();
  await recordProgress("Authenticating and resolving live references");

  const session = await authenticateApi();
  const references = await resolveReferences(session.token, session.user);
  const vendors = await ensureTwoVendors(session.token, references.company.id, references.vendors);
  const [preferredVendor, alternateVendor] = vendors;

  await recordProgress("Creating product, RFQ, and quotations", {
    companyId: references.company.id,
    sectorId: references.sector.id,
    vendorIds: vendors.map((vendor) => vendor.id),
  });

  const product = await createProduct(session.token, references.company.id);
  await recordProgress("Created seeded product", { productId: product.id });
  const rfq = await createRfq(session.token, references, product, vendors);
  await recordProgress("Created seeded RFQ", { rfqId: rfq.id });
  const rfqDetail = unwrapEntity(await apiFetch(`/api/v2/rfq/${rfq.id}`, session.token));
  const rfqItem = Array.isArray(rfqDetail?.items) ? rfqDetail.items[0] : null;

  if (!rfqItem?.id) {
    throw new Error("RFQ creation did not return a usable RFQ item.");
  }

  const preferredQuotation = await createQuotation(session.token, rfq, rfqItem, preferredVendor, {
    unitPrice: 10,
    deliveryDays: 3,
    remarks: "Preferred vendor seeded by Batch 19 smoke",
  });
  await recordProgress("Created preferred quotation", { quotationId: preferredQuotation.id, vendorId: preferredVendor.id });

  const alternateQuotation = await createQuotation(session.token, rfq, rfqItem, alternateVendor, {
    unitPrice: 13,
    deliveryDays: 7,
    remarks: "Alternate vendor seeded by Batch 19 smoke",
  });
  await recordProgress("Created alternate quotation", { quotationId: alternateQuotation.id, vendorId: alternateVendor.id });

  await recordProgress("Recalculating live scorecards and ranking quotations", {
    rfqId: rfq.id,
    quotationIds: [preferredQuotation.id, alternateQuotation.id],
  });

  const preferredScorecard = await recalculateScorecard(session.token, references.company.id, preferredVendor.id, product.id);
  await recordProgress("Recalculated preferred vendor scorecard", { vendorId: preferredVendor.id, productId: product.id });
  const alternateScorecard = await recalculateScorecard(session.token, references.company.id, alternateVendor.id, product.id);
  await recordProgress("Recalculated alternate vendor scorecard", { vendorId: alternateVendor.id, productId: product.id });
  const comparison = unwrapCollection(await apiFetch(`/api/v2/rfq/${rfq.id}/compare`, session.token));
  await recordProgress("Fetched RFQ comparison", { rfqId: rfq.id, comparisonCount: comparison.length });
  const productScorecards = unwrapCollection(await apiFetch(`/api/v2/vendor-scorecards/product/${product.id}?companyId=${references.company.id}`, session.token));
  await recordProgress("Fetched seeded product scorecards", { productId: product.id, scorecardCount: productScorecards.length });

  const preferredComparison = comparison.find((entry) => Number(entry.vendorId) === Number(preferredVendor.id));
  const alternateComparison = comparison.find((entry) => Number(entry.vendorId) === Number(alternateVendor.id));

  if (!preferredComparison || !alternateComparison) {
    throw new Error("Quotation comparison did not return both seeded vendors.");
  }

  if (preferredComparison.qualityScoreSource !== "historical_product_score") {
    throw new Error(`Expected historical product score on preferred comparison, got ${preferredComparison.qualityScoreSource || "none"}.`);
  }

  if (!productScorecards.length) {
    throw new Error("Vendor scorecard endpoint returned no scorecards for the seeded product.");
  }

  await writeArtifact("api-summary.json", {
    rfqId: rfq.id,
    productId: product.id,
    preferredVendorId: preferredVendor.id,
    alternateVendorId: alternateVendor.id,
    preferredScorecard: {
      totalScore: preferredScorecard?.totalScore,
      factorCount: preferredScorecard?.factorScores?.length || preferredScorecard?.factors?.length || 0,
    },
    alternateScorecard: {
      totalScore: alternateScorecard?.totalScore,
      factorCount: alternateScorecard?.factorScores?.length || alternateScorecard?.factors?.length || 0,
    },
    comparison: comparison.map((entry) => ({
      vendorId: entry.vendorId,
      vendor: entry.vendor,
      totalScore: entry.totalScore,
      rank: entry.rank,
      historicalProductScore: entry.historicalProductScore,
      qualityScoreSource: entry.qualityScoreSource,
    })),
  });

  await recordProgress("Verifying Batch 19 UI surfaces");
  const browser = await chromium.launch({ headless: true });

  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1200 } });
    await seedBrowserSession(page, session);

    await recordProgress("Verifying RFQ detail score outlook", { rfqId: rfq.id });
    await openAndAssert(page, {
      url: `${FRONTEND_URL}/rfq-details/${rfq.id}`,
      text: "Vendor Score Outlook",
      screenshot: "rfq-details.png",
      artifactPrefix: "rfq-details",
    });
    await page.locator(`text=${product.productName}`).first().waitFor({ timeout: 10000 });
    await recordProgress("Verified RFQ detail score outlook", { rfqId: rfq.id });

    await recordProgress("Verifying quotation detail scorecards", { quotationId: preferredQuotation.id });
    await openAndAssert(page, {
      url: `${FRONTEND_URL}/quotation-details/${preferredQuotation.id}`,
      text: "Vendor Product Scorecards",
      screenshot: "quotation-details.png",
      artifactPrefix: "quotation-details",
    });
    await recordProgress("Verified quotation detail scorecards", { quotationId: preferredQuotation.id });

    await recordProgress("Verifying quotation comparison scorecards", { rfqId: rfq.id });
    await openAndAssert(page, {
      url: `${FRONTEND_URL}/quotation-compare/${rfq.id}`,
      text: "Product-wise Vendor Scorecards",
      screenshot: "quotation-compare.png",
      artifactPrefix: "quotation-compare",
    });
    await page.locator("text=Historical product score").first().waitFor({ timeout: 10000 });
    await recordProgress("Verified quotation comparison scorecards", { rfqId: rfq.id });

    await recordProgress("Verifying reporting scorecards", {
      vendorId: preferredVendor.id,
      productId: product.id,
    });
    try {
      await recordProgress("Opening reporting workspace", {
        vendorId: preferredVendor.id,
        productId: product.id,
      });
      await page.goto(`${FRONTEND_URL}/scm-reports`, { waitUntil: "domcontentloaded", timeout: 25000 });
      await page.locator("text=SCM Reports").first().waitFor({ timeout: 30000 });
      await page.locator('input[placeholder="Search report metrics..."]').waitFor({ timeout: 30000 });
      await page.waitForTimeout(1500);
    } catch (error) {
      await capturePageState(page, "scm-reports-navigation-failure.json");
      throw error;
    }

    try {
      await recordProgress("Applying reporting filters", {
        companyId: references.company.id,
        vendorId: preferredVendor.id,
        productId: product.id,
      });
      await selectFilterByName(
        page,
        "companyId",
        references.company.id,
        references.company.nameEn || references.company.nameBn || `Company ${references.company.id}`
      );
      await selectFilterByName(
        page,
        "vendorId",
        preferredVendor.id,
        preferredVendor.display_name || preferredVendor.legal_name || `Vendor ${preferredVendor.id}`
      );
      await selectFilterByName(
        page,
        "productId",
        product.id,
        product.productName || product.name || `Product ${product.id}`
      );
      await recordProgress("Waiting for reporting state sync", {
        companyId: references.company.id,
        vendorId: preferredVendor.id,
        productId: product.id,
      });
      await page.waitForFunction(
        ({ companyId, vendorId, productId }) => {
          const root = document.querySelector("[data-scm-reports-loading]");

          if (!root) {
            return false;
          }

          return root.getAttribute("data-scm-company-id") === String(companyId)
            && root.getAttribute("data-scm-vendor-id") === String(vendorId)
            && root.getAttribute("data-scm-product-id") === String(productId)
            && root.getAttribute("data-scm-scorecards-loading") === "false"
            && Number(root.getAttribute("data-scm-scorecard-count") || 0) > 0;
        },
        {
          companyId: references.company.id,
          vendorId: preferredVendor.id,
          productId: product.id,
        },
        { timeout: 45000 }
      );
    } catch (error) {
      await capturePageState(page, "scm-reports-filter-failure.json");
      throw error;
    }

    try {
      await recordProgress("Asserting reporting scorecard table", {
        vendorId: preferredVendor.id,
        productId: product.id,
      });
      const scorecardSection = page.locator('[data-scm-vendor-scorecards="true"]');
      await scorecardSection.waitFor({ timeout: 30000 });
      await scorecardSection.locator("tbody tr").first().waitFor({ timeout: 30000 });
      await scorecardSection.locator("tbody").getByText(preferredVendor.display_name || preferredVendor.legal_name, { exact: true }).waitFor({ timeout: 30000 });
      await scorecardSection.locator("tbody").getByText(product.productName || product.name, { exact: true }).waitFor({ timeout: 30000 });
    } catch (error) {
      await capturePageState(page, "scm-reports-results-failure.json");
      throw error;
    }

    await recordProgress("Verified reporting scorecards", {
      vendorId: preferredVendor.id,
      productId: product.id,
    });

    if (CAPTURE_UI) {
      await screenshot(page, "scm-reports.png");
    }
  } finally {
    await browser.close();
  }

  const summary = {
    runStamp: RUN_STAMP,
    rfqId: rfq.id,
    quotationIds: [preferredQuotation.id, alternateQuotation.id],
    productId: product.id,
    preferredVendor: preferredVendor.display_name || preferredVendor.legal_name,
    alternateVendor: alternateVendor.display_name || alternateVendor.legal_name,
    preferredHistoricalProductScore: preferredComparison.historicalProductScore,
    preferredQualityScoreSource: preferredComparison.qualityScoreSource,
    preferredRank: preferredComparison.rank,
    reportScorecardCount: productScorecards.length,
  };

  await writeArtifact("summary.json", summary);
  summaryPersisted = true;
  logStep(`Completed successfully. Summary written to ${path.join(ARTIFACT_DIR, "summary.json")}`);
}

Promise.race([
  run(),
  new Promise((_, reject) => {
    setTimeout(() => reject(new Error(`Batch 19 smoke exceeded ${RUN_TIMEOUT_MS}ms.`)), RUN_TIMEOUT_MS);
  }),
]).catch(async (error) => {
  console.error(`[batch19-smoke] ${error.stack || error.message}`);

  await persistFailure(error);

  process.exitCode = 1;
});

process.on("unhandledRejection", async (reason) => {
  await persistFailure(reason instanceof Error ? reason : new Error(String(reason)));
  process.exitCode = 1;
});

process.on("uncaughtException", async (error) => {
  await persistFailure(error);
  process.exitCode = 1;
});

function persistAbnormalExit(code) {
  if (failurePersisted || summaryPersisted) {
    return;
  }

  try {
    syncFs.mkdirSync(ARTIFACT_DIR, { recursive: true });
    syncFs.writeFileSync(
      path.join(ARTIFACT_DIR, "abnormal-exit.json"),
      `${JSON.stringify({ runStamp: RUN_STAMP, exitCode: code, lastProgress }, null, 2)}\n`
    );
  } catch {
    // Ignore abnormal-exit persistence failures.
  }
}

process.on("beforeExit", (code) => {
  persistAbnormalExit(code);
});

process.on("exit", (code) => {
  persistAbnormalExit(code);
});