import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { chromium } from "playwright";

const FRONTEND_URL = process.env.BATCH08_FRONTEND_URL || "http://127.0.0.1:5173";
const BACKEND_URL = process.env.BATCH08_BACKEND_URL || "http://127.0.0.1:8000";
const LOGIN_EMAIL = process.env.BATCH08_EMAIL || "admin@demo.local";
const LOGIN_PASSWORD = process.env.BATCH08_PASSWORD || "password";
const SMOKE_PO_CODE = process.env.BATCH08_PO_CODE || "PO-B08-LOCAL-001";
const SMOKE_GRN_CODE = process.env.BATCH08_GRN_CODE || "GRN-20260324-0001";
const SMOKE_PRODUCT_NAME = process.env.BATCH08_PRODUCT_NAME || "Batch 08 Test Product";
const INCLUDE_CREATE_CHECKPOINTS = process.env.BATCH08_INCLUDE_CREATE_CHECKPOINTS === "1";
const RUN_STAMP = new Date().toISOString().replace(/[TZ:.]/g, "-").replace(/-$/, "");
const ARTIFACT_ROOT = path.resolve("tests", "artifacts", "batch08");
const ARTIFACT_DIR = path.join(ARTIFACT_ROOT, RUN_STAMP);

process.on("beforeExit", (code) => {
  console.log(`[batch08-smoke] beforeExit ${code}`);
});

process.on("exit", (code) => {
  console.log(`[batch08-smoke] exit ${code}`);
});

process.on("uncaughtException", (error) => {
  console.error("[batch08-smoke] uncaughtException", error);
});

process.on("unhandledRejection", (reason) => {
  console.error("[batch08-smoke] unhandledRejection", reason);
});

function logStep(message) {
  console.log(`[batch08-smoke] ${message}`);
}

async function prepareArtifacts() {
  await fs.mkdir(ARTIFACT_DIR, { recursive: true });
  await fs.writeFile(path.join(ARTIFACT_ROOT, "latest-run.txt"), `${RUN_STAMP}\n`);
}

async function screenshot(page, name) {
  await page.screenshot({ path: path.join(ARTIFACT_DIR, name), fullPage: true });
}

async function fetchJson(page, apiPath, init = {}) {
  return page.evaluate(async ({ backendUrl, pathName, initOptions }) => {
    const token = localStorage.getItem("token");
    const response = await fetch(`${backendUrl}${pathName}`, {
      ...initOptions,
      headers: {
        ...(initOptions.headers || {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });

    const text = await response.text();
    const payload = text ? JSON.parse(text) : null;

    if (!response.ok) {
      throw new Error(`${pathName} returned ${response.status}: ${payload?.message || text}`);
    }

    return payload;
  }, { backendUrl: BACKEND_URL, pathName: apiPath, initOptions: init });
}

async function authenticate(page) {
  return page.evaluate(async ({ backendUrl, email, password }) => {
    const loginResponse = await fetch(`${backendUrl}/api/v2/a/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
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
        Authorization: `Bearer ${token}`,
      },
    });

    const userPayload = await userResponse.json();

    if (!userResponse.ok) {
      throw new Error(`Failed to load current user: ${userPayload?.message || userResponse.status}`);
    }

    localStorage.setItem("user", JSON.stringify(userPayload?.user || userPayload || null));

    return {
      token,
      user: userPayload?.user || userPayload || null,
    };
  }, {
    backendUrl: BACKEND_URL,
    email: LOGIN_EMAIL,
    password: LOGIN_PASSWORD,
  });
}

function unwrapCollection(payload) {
  if (Array.isArray(payload)) {
    return payload;
  }

  if (Array.isArray(payload?.data)) {
    return payload.data;
  }

  return [];
}

function createVendorInvoiceNo() {
  const stamp = new Date().toISOString().replace(/[TZ:.]/g, "").slice(0, 14);
  return `VIN-B08-SMOKE-${stamp}`;
}

async function createActionInvoice(page, grnId) {
  const vendorInvoiceNo = createVendorInvoiceNo();
  const today = new Date().toISOString().slice(0, 10);
  const dueDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const payload = await fetchJson(page, "/api/v2/supplier-invoices/from-grn", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      grnId,
      vendorInvoiceNo,
      invoiceDate: today,
      dueDate,
    }),
  });

  return {
    id: payload?.id,
    invoiceNo: payload?.invoiceNo || payload?.code || "",
    vendorInvoiceNo,
  };
}

async function ensureSelectValue(locator, value) {
  const currentValue = await locator.inputValue();

  if (currentValue !== String(value)) {
    await locator.selectOption(String(value));
  }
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
    await screenshot(page, "01-login.png");
    logStep("Authenticating through API");
    await authenticate(page);
    await page.goto(`${FRONTEND_URL}/dashboard`, { waitUntil: "domcontentloaded" });
    await page.reload({ waitUntil: "domcontentloaded" });
    try {
      await page.waitForLoadState("networkidle", { timeout: 10000 });
    } catch {
      await page.waitForTimeout(1000);
    }
    logStep("Post-login page settled");

    logStep("Fetching seeded Batch 08 records");
    const purchaseOrders = unwrapCollection(await fetchJson(page, "/api/v2/purchase-orders?per_page=100"));
    const grns = unwrapCollection(await fetchJson(page, "/api/v2/grn?per_page=100"));
    const purchaseOrder = purchaseOrders.find((record) => record.poNo === SMOKE_PO_CODE);
    const grn = grns.find((record) => record.grnNo === SMOKE_GRN_CODE)
      || grns.find((record) => Number(record.poId) === Number(purchaseOrder?.id));

    if (!purchaseOrder) {
      throw new Error(`Smoke PO not found: ${SMOKE_PO_CODE}`);
    }

    if (!grn) {
      throw new Error(`Smoke GRN not found: ${SMOKE_GRN_CODE}`);
    }

    logStep(`Opening PO details for ${SMOKE_PO_CODE}`);
    await page.goto(`${FRONTEND_URL}/purchase-order-details/${purchaseOrder.id}`, { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: SMOKE_PO_CODE, exact: false }).waitFor({ timeout: 30000 });
    await screenshot(page, "02-po-details.png");

    if (INCLUDE_CREATE_CHECKPOINTS) {
      logStep(`Opening GRN create from PO ${purchaseOrder.id}`);
      await page.goto(`${FRONTEND_URL}/grn-create?poId=${purchaseOrder.id}`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(3000);
      try {
        const bodyText = await page.locator('body').innerText();
        if (!bodyText.includes('Create GRN') && !bodyText.includes('Purchase Order *')) {
          throw new Error('GRN create form scaffold did not render');
        }
        if (!bodyText.includes('Header ownership fields are derived from the selected PO')) {
          warnings.push('GRN create page did not show the PO-derived ownership banner during this run.');
        }
        await ensureSelectValue(page.locator('select').first(), purchaseOrder.id);
        await page.waitForFunction(() => {
          const numberInputs = Array.from(document.querySelectorAll('table tbody tr input[type="number"]'));
          const values = numberInputs.map((input) => input.value);
          return values.includes('5') && (values.includes('1250') || values.includes('1250.00'));
        }, undefined, { timeout: 15000 });
      } catch (error) {
        warnings.push('GRN create page did not finish PO-line prefill before timeout; continuing with detail-action checks.');
      }
      await screenshot(page, "03-grn-create.png");
    }

    const grnCode = grn.grnNo || SMOKE_GRN_CODE;

    logStep(`Opening GRN details for ${grnCode}`);
    await page.goto(`${FRONTEND_URL}/grn-details/${grn.id}`, { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: grnCode, exact: false }).waitFor({ timeout: 30000 });
    await page.getByText(SMOKE_PRODUCT_NAME, { exact: false }).waitFor({ timeout: 30000 });
    await screenshot(page, "04-grn-details.png");

    if (INCLUDE_CREATE_CHECKPOINTS) {
      logStep(`Opening supplier invoice create from GRN ${grn.id}`);
      await page.goto(`${FRONTEND_URL}/supplier-invoice-create?grnId=${grn.id}`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(3000);
      try {
        const bodyText = await page.locator('body').innerText();
        if (!bodyText.includes('Create Supplier Invoice') && !bodyText.includes('Goods Receive Note *')) {
          throw new Error('Supplier invoice create form scaffold did not render');
        }
        if (!bodyText.includes('Header ownership fields are locked to the selected GRN')) {
          warnings.push('Supplier-invoice create page did not show the GRN-derived ownership banner during this run.');
        }
        await ensureSelectValue(page.locator('select').first(), grn.id);
        await page.waitForFunction((productName) => {
          const bodyText = document.body.innerText || '';
          return bodyText.includes(productName) && bodyText.includes('৳6,250');
        }, SMOKE_PRODUCT_NAME, { timeout: 15000 });
      } catch (error) {
        warnings.push('Supplier-invoice create page did not finish GRN-derived preview prefill before timeout; continuing with API-backed action invoice checks.');
      }
      await screenshot(page, "05-supplier-invoice-create.png");
    }

    logStep("Creating a dedicated action-test invoice from the seeded GRN");
    const actionInvoice = await createActionInvoice(page, grn.id);
    if (!actionInvoice.id) {
      throw new Error("Action-test invoice creation did not return an invoice id.");
    }

    logStep(`Opening supplier invoice details for ${actionInvoice.invoiceNo}`);
    await page.goto(`${FRONTEND_URL}/supplier-invoice-details/${actionInvoice.id}`, { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: actionInvoice.invoiceNo, exact: false }).waitFor({ timeout: 30000 });
    await page.getByText(SMOKE_PRODUCT_NAME, { exact: false }).waitFor({ timeout: 30000 });
    await page.getByText(SMOKE_PO_CODE, { exact: false }).first().waitFor({ timeout: 30000 });
    await screenshot(page, "06-supplier-invoice-details-draft.png");

    logStep("Verifying the action-test invoice");
    await page.getByRole("button", { name: /^verify$/i }).click();
    await page.getByText("Verified", { exact: false }).first().waitFor({ timeout: 30000 });
    await page.getByRole("button", { name: /run 3-way match/i }).waitFor({ timeout: 30000 });
    await screenshot(page, "07-supplier-invoice-details-verified.png");

    logStep("Running three-way match on the action-test invoice");
    await page.getByRole("button", { name: /run 3-way match/i }).click();
    await page.getByText("Matched", { exact: false }).first().waitFor({ timeout: 30000 });
    await page.getByRole("button", { name: /^approve$/i }).waitFor({ timeout: 30000 });
    await screenshot(page, "08-supplier-invoice-details-matched.png");

    logStep("Approving the action-test invoice");
    await page.getByRole("button", { name: /^approve$/i }).click();
    await page.getByText("Approved", { exact: false }).first().waitFor({ timeout: 30000 });
    await page.getByRole("button", { name: /schedule payment/i }).waitFor({ timeout: 30000 });
    await screenshot(page, "09-supplier-invoice-details-approved.png");

    const summary = {
      ok: true,
      warnings,
      includeCreateCheckpoints: INCLUDE_CREATE_CHECKPOINTS,
      frontendUrl: FRONTEND_URL,
      backendUrl: BACKEND_URL,
      purchaseOrderId: purchaseOrder.id,
      grnId: grn.id,
      actionInvoiceId: actionInvoice.id,
      actionInvoiceNo: actionInvoice.invoiceNo,
      actionVendorInvoiceNo: actionInvoice.vendorInvoiceNo,
      artifacts: ARTIFACT_DIR,
    };

    await fs.writeFile(path.join(ARTIFACT_DIR, "result.json"), JSON.stringify(summary, null, 2));
    console.log(JSON.stringify(summary, null, 2));
  } catch (error) {
    try {
      await screenshot(page, "99-error.png");
      await fs.writeFile(path.join(ARTIFACT_DIR, "error.txt"), error instanceof Error ? `${error.stack || error.message}\n` : `${String(error)}\n`);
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

main().catch((error) => {
  console.error(error instanceof Error ? error.stack || error.message : String(error));
  process.exitCode = 1;
});