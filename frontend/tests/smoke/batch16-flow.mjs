import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { chromium } from "playwright";

const FRONTEND_URL = process.env.BATCH16_FRONTEND_URL || "http://127.0.0.1:5173";
const BACKEND_URL = process.env.BATCH16_BACKEND_URL || "http://127.0.0.1:8000";
const LOGIN_EMAIL = process.env.BATCH16_EMAIL || "admin@demo.local";
const LOGIN_PASSWORD = process.env.BATCH16_PASSWORD || "password";
const API_TIMEOUT_MS = Number(process.env.BATCH16_API_TIMEOUT_MS || 30000);
const CAPTURE_UI = process.env.BATCH16_CAPTURE_UI === "1";
const RUN_STAMP = new Date().toISOString().replace(/[TZ:.]/g, "-").replace(/-$/, "");
const ARTIFACT_ROOT = path.resolve("tests", "artifacts", "batch16");
const ARTIFACT_DIR = path.join(ARTIFACT_ROOT, RUN_STAMP);

function logStep(message) {
  console.log(`[batch16-smoke] ${message}`);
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

async function findCandidateInvoice(token) {
  const invoicePayload = await apiFetch("/api/v2/supplier-invoices?per_page=200", token);
  const invoices = unwrapCollection(invoicePayload);

  const usable = invoices.filter((invoice) => Number(invoice?.balanceAmount || 0) > 0);
  let candidate = usable.find((invoice) => ["approved", "scheduled_for_payment", "partially_paid"].includes(String(invoice?.status || "").toLowerCase()));

  if (!candidate) {
    const matched = usable.find((invoice) => String(invoice?.status || "").toLowerCase() === "matched");
    if (matched) {
      await apiFetch(`/api/v2/supplier-invoices/${matched.id}/approve`, token, { method: "POST" });
      candidate = unwrapEntity(await apiFetch(`/api/v2/supplier-invoices/${matched.id}`, token));
    }
  }

  if (!candidate) {
    candidate = await seedCandidateInvoice(token);
  }

  return candidate;
}

async function seedCandidateInvoice(token) {
  try {
    return await seedCandidateInvoiceFromGrn(token);
  } catch (grnError) {
    return seedCandidateInvoiceFromPurchaseOrder(token, grnError);
  }
}

async function seedCandidateInvoiceFromGrn(token) {
  const grnPayload = await apiFetch("/api/v2/grn?per_page=200", token);
  const grns = unwrapCollection(grnPayload);

  if (!grns.length) {
    throw new Error("No GRN records are available to seed a Batch 16 supplier invoice.");
  }

  for (const grn of grns) {
    try {
      const createdInvoice = unwrapEntity(await apiFetch("/api/v2/supplier-invoices/from-grn", token, {
        method: "POST",
        body: JSON.stringify({
          grnId: grn.id,
          vendorInvoiceNo: `B16-SMOKE-${Date.now()}-${grn.id}`,
          invoiceDate: today(),
          dueDate: addDays(30),
        }),
      }));

      await apiFetch(`/api/v2/supplier-invoices/${createdInvoice.id}/verify`, token, { method: "POST" });
      const matchResult = await apiFetch(`/api/v2/supplier-invoices/${createdInvoice.id}/three-way-match`, token, { method: "POST" });

      if (matchResult?.status !== "matched") {
        continue;
      }

      await apiFetch(`/api/v2/supplier-invoices/${createdInvoice.id}/approve`, token, { method: "POST" });
      return unwrapEntity(await apiFetch(`/api/v2/supplier-invoices/${createdInvoice.id}`, token));
    } catch {
      // Try the next GRN until one produces a queue-eligible invoice.
    }
  }

  throw new Error("No queue-eligible supplier invoice is available for Batch 16 smoke, and no live GRN could be promoted into a matched approved invoice.");
}

async function fetchSeedReference(token, apiPath, label) {
  const payload = await apiFetch(`${apiPath}?per_page=50`, token);
  const records = unwrapCollection(payload);

  if (!records.length) {
    throw new Error(`No ${label} records are available for Batch 16 smoke seeding.`);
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
    throw new Error("Authenticated user details are unavailable for Batch 16 purchase-order seeding.");
  }

  const quantity = 5;
  const unitPrice = 100;
  const stamp = Date.now();

  return unwrapEntity(await apiFetch("/api/v2/purchase-orders", token, {
    method: "POST",
    body: JSON.stringify({
      vendorId: vendor.id,
      companyId: company.id,
      sectorId: sector.id,
      poNo: `B16-PO-${stamp}`,
      poDate: today(),
      expectedDeliveryDate: addDays(7),
      currency: "BDT",
      exchangeRate: 1,
      paymentTerms: "Net 30",
      paymentTermDays: 30,
      deliveryTerms: "Batch 16 smoke seed",
      deliveryAddress: "Batch 16 smoke seed delivery address",
      billingAddress: "Batch 16 smoke seed billing address",
      note: "Auto-generated by Batch 16 smoke",
      createdBy: userId,
      items: [
        {
          productId: product.id,
          quantity,
          uom: product?.uom || "EA",
          unitPrice,
          taxRate: 0,
          discount: 0,
          remarks: "Batch 16 smoke seed item",
        },
      ],
    }),
  }));
}

async function ensureApprovedPurchaseOrder(token, purchaseOrder) {
  const poId = purchaseOrder?.id;

  if (!poId) {
    throw new Error("Purchase order seeding did not return an id.");
  }

  await apiFetch(`/api/v2/purchase-orders/${poId}/submit`, token, { method: "POST" });
  return unwrapEntity(await apiFetch(`/api/v2/purchase-orders/${poId}/approve`, token, {
    method: "POST",
    body: JSON.stringify({ comments: "Batch 16 smoke seed approval" }),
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
      requiresQc: false,
      directPutaway: true,
      receivingRemarks: "Batch 16 smoke seed GRN",
      note: "Auto-generated by Batch 16 smoke",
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
        remarks: "Batch 16 smoke seed GRN line",
      }),
    });
  }

  await apiFetch(`/api/v2/grn/${grn.id}/receive`, token, { method: "POST" });
  await apiFetch(`/api/v2/grn/${grn.id}/verify`, token, { method: "POST" });

  return unwrapEntity(await apiFetch(`/api/v2/grn/${grn.id}`, token));
}

async function seedCandidateInvoiceFromPurchaseOrder(token, originalError) {
  const purchaseOrder = await ensureApprovedPurchaseOrder(token, await createSeedPurchaseOrder(token));
  const grn = await createSeedGrnFromPurchaseOrder(token, purchaseOrder);

  try {
    const createdInvoice = unwrapEntity(await apiFetch("/api/v2/supplier-invoices/from-grn", token, {
      method: "POST",
      body: JSON.stringify({
        grnId: grn.id,
        vendorInvoiceNo: `B16-SMOKE-${Date.now()}-${grn.id}`,
        invoiceDate: today(),
        dueDate: addDays(30),
      }),
    }));

    await apiFetch(`/api/v2/supplier-invoices/${createdInvoice.id}/verify`, token, { method: "POST" });
    const matchResult = await apiFetch(`/api/v2/supplier-invoices/${createdInvoice.id}/three-way-match`, token, { method: "POST" });

    if (matchResult?.status !== "matched") {
      throw new Error(`Seeded GRN ${grn.id} produced invoice ${createdInvoice.id} with ${matchResult?.status || "unknown"} match status.`);
    }

    await apiFetch(`/api/v2/supplier-invoices/${createdInvoice.id}/approve`, token, { method: "POST" });
    return unwrapEntity(await apiFetch(`/api/v2/supplier-invoices/${createdInvoice.id}`, token));
  } catch (seedError) {
    throw new Error(`Batch 16 smoke could not seed a queue-ready invoice from a fresh PO/GRN. Initial GRN lookup failed with: ${originalError.message}. Purchase-order fallback failed with: ${seedError.message}`);
  }
}

async function createSchedule(token, invoiceId) {
  return unwrapEntity(await apiFetch(`/api/v2/supplier-invoices/${invoiceId}/schedule`, token, { method: "POST" }));
}

async function getQueue(token, companyId) {
  const payload = await apiFetch(`/api/v2/payables/queue?companyId=${companyId}`, token);
  return unwrapCollection(payload);
}

function findQueueRow(rows, invoiceId) {
  return rows.find((row) => Number(row?.invoiceId) === Number(invoiceId)) || null;
}

async function setManualPriority(token, invoiceId) {
  return unwrapEntity(await apiFetch(`/api/v2/payables/${invoiceId}/priority`, token, {
    method: "POST",
    body: JSON.stringify({
      manualPriority: 1,
      isPinned: true,
      reason: "Batch 16 smoke override",
    }),
  }));
}

async function clearManualPriority(token, invoiceId) {
  return unwrapEntity(await apiFetch(`/api/v2/payables/${invoiceId}/priority`, token, { method: "DELETE" }));
}

async function captureUi(page, session, invoiceId) {
  await seedBrowserSession(page, session);

  const targets = [
    { url: `${FRONTEND_URL}/payable-queue`, name: "payable-queue.png", text: "Payable Queue" },
    { url: `${FRONTEND_URL}/supplier-invoice-details/${invoiceId}`, name: "supplier-invoice-details.png", text: "Due-Date Explanation" },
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

    logStep("Selecting or promoting a queue-eligible supplier invoice");
    const invoice = await findCandidateInvoice(session.token);
    await writeArtifact("invoice-candidate.json", invoice);

    logStep("Creating or refreshing the payable schedule");
    const schedule = await createSchedule(session.token, invoice.id);
    await writeArtifact("schedule.json", schedule);

    logStep("Loading the payable queue");
    const initialQueue = await getQueue(session.token, invoice.companyId);
    await writeArtifact("queue-initial.json", initialQueue);
    const queueRow = findQueueRow(initialQueue, invoice.id);

    if (!queueRow) {
      throw new Error(`Supplier invoice ${invoice.id} did not appear in the payable queue after schedule creation.`);
    }

    logStep("Applying manual priority override");
    const priority = await setManualPriority(session.token, invoice.id);
    await writeArtifact("priority-set.json", priority);

    const queueWithPriority = await getQueue(session.token, invoice.companyId);
    await writeArtifact("queue-prioritized.json", queueWithPriority);
    const prioritizedRow = findQueueRow(queueWithPriority, invoice.id);

    if (!prioritizedRow?.queue?.isManual || Number(prioritizedRow?.queue?.manualPriority) !== 1) {
      throw new Error(`Supplier invoice ${invoice.id} did not persist manual priority in queue validation.`);
    }

    logStep("Clearing manual priority override");
    const cleared = await clearManualPriority(session.token, invoice.id);
    await writeArtifact("priority-cleared.json", cleared);

    const queueAfterClear = await getQueue(session.token, invoice.companyId);
    await writeArtifact("queue-cleared.json", queueAfterClear);
    const clearedRow = findQueueRow(queueAfterClear, invoice.id);

    if (!clearedRow || clearedRow?.queue?.manualPriority !== null) {
      throw new Error(`Supplier invoice ${invoice.id} still shows a manual priority after clearing.`);
    }

    const summary = {
      invoiceId: invoice.id,
      invoiceNo: invoice.invoiceNo || null,
      companyId: invoice.companyId,
      queueRows: initialQueue.length,
      scheduleDueDate: schedule?.calculatedDueDate || null,
      systemPriority: queueRow?.queue?.systemPriority || null,
      manualPriorityApplied: prioritizedRow?.queue?.manualPriority || null,
      manualPriorityCleared: clearedRow?.queue?.manualPriority,
      dueDateRule: queueRow?.explanation?.dueDateRule || null,
    };

    if (CAPTURE_UI) {
      logStep("Capturing payable queue and supplier invoice UI state");
      summary.uiCapture = await captureUi(page, session, invoice.id);
      await writeArtifact("ui-capture.json", summary.uiCapture);
    } else {
      summary.uiCapture = { skipped: true, reason: "Set BATCH16_CAPTURE_UI=1 to enable Playwright page screenshots." };
    }

    await writeArtifact("summary.json", summary);
    logStep(`Batch 16 smoke completed: ${JSON.stringify(summary)}`);
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}

main().catch((error) => {
  console.error(`[batch16-smoke] ${error.stack || error.message}`);
  process.exitCode = 1;
});