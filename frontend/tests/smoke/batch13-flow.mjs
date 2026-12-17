import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { chromium } from "playwright";

const FRONTEND_URL = process.env.BATCH13_FRONTEND_URL || "http://127.0.0.1:5173";
const BACKEND_URL = process.env.BATCH13_BACKEND_URL || "http://127.0.0.1:8000";
const LOGIN_EMAIL = process.env.BATCH13_EMAIL || "admin@demo.local";
const LOGIN_PASSWORD = process.env.BATCH13_PASSWORD || "password";
const API_TIMEOUT_MS = Number(process.env.BATCH13_API_TIMEOUT_MS || 30000);
const RUN_STAMP = new Date().toISOString().replace(/[TZ:.]/g, "-").replace(/-$/, "");
const ARTIFACT_ROOT = path.resolve("tests", "artifacts", "batch13");
const ARTIFACT_DIR = path.join(ARTIFACT_ROOT, RUN_STAMP);
const PLANNED_QTY = Number(process.env.BATCH13_PLANNED_QTY || 3);

function logStep(message) {
  console.log(`[batch13-smoke] ${message}`);
}

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function extractCompanyId(record = {}) {
  return toNumber(record?.companyId ?? record?.company?.id ?? record?.company_id, 0);
}

function normalizeStatus(record = {}) {
  return String(record?.status ?? "").trim().toLowerCase();
}

function preferLiveRecords(records = []) {
  const preferred = records.filter((record) => {
    const status = normalizeStatus(record);
    return status === "" || status === "approved" || status === "active";
  });

  return preferred.length ? preferred : records;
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

function getStockTotal(payload) {
  return (payload?.data?.stocks || []).reduce((sum, stock) => sum + toNumber(stock?.quantities?.total, 0), 0);
}

function dateOffset(days = 0) {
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

async function findBatch13Candidate(token) {
  const [companiesPayload, sectorsPayload, approvedProductsPayload, allProductsPayload] = await Promise.all([
    apiFetch("/api/v2/companies", token),
    apiFetch("/api/v2/sectors", token),
    apiFetch("/api/v2/products?status=approved", token).catch(() => ({ data: [] })),
    apiFetch("/api/v2/products", token),
  ]);

  const companies = preferLiveRecords(unwrapCollection(companiesPayload)).filter((company) => company?.id);
  const sectors = unwrapCollection(sectorsPayload);
  const approvedProducts = unwrapCollection(approvedProductsPayload);
  const allProducts = unwrapCollection(allProductsPayload);
  const products = preferLiveRecords(approvedProducts.length ? approvedProducts : allProducts);
  const usableProducts = products.length ? products : allProducts;

  if (!usableProducts.length) {
    throw new Error("No products are available for Batch 13 smoke.");
  }

  const finishedProduct = usableProducts[0];
  const productCompanyId = extractCompanyId(finishedProduct);
  const company = companies.find((entry) => Number(entry?.id) === Number(productCompanyId)) || companies[0];

  if (!company?.id) {
    throw new Error("No company is available for Batch 13 smoke.");
  }

  const companySectors = sectors.filter((sector) => Number(extractCompanyId(sector)) === Number(company.id));
  const sectorPool = preferLiveRecords(companySectors.length ? companySectors : sectors);
  const sector = sectorPool[0];

  if (!sector?.id) {
    throw new Error("No sector is available for Batch 13 smoke.");
  }

  const companyProducts = usableProducts.filter((product) => Number(extractCompanyId(product)) === Number(company.id));
  const scopedProducts = companyProducts.length ? companyProducts : usableProducts;
  const componentProduct = usableProducts.find((product) => Number(product?.id) !== Number(finishedProduct?.id)) || usableProducts[0];
  const removableComponent = usableProducts.find((product) => Number(product?.id) !== Number(componentProduct?.id) && Number(product?.id) !== Number(finishedProduct?.id)) || componentProduct;

  return {
    companyId: company.id,
    companyName: company.nameEn || company.nameBn || String(company.id),
    sectorId: sector.id,
    sectorName: sector.name || sector.salesPointName || String(sector.id),
    finishedProductId: finishedProduct.id,
    finishedProductName: finishedProduct.productName || finishedProduct.name || String(finishedProduct.id),
    componentProductId: (scopedProducts.find((product) => Number(product?.id) !== Number(finishedProduct?.id)) || componentProduct).id,
    componentProductName: (scopedProducts.find((product) => Number(product?.id) !== Number(finishedProduct?.id)) || componentProduct).productName || (scopedProducts.find((product) => Number(product?.id) !== Number(finishedProduct?.id)) || componentProduct).name || String(componentProduct.id),
    removableComponentProductId: (scopedProducts.find((product) => Number(product?.id) !== Number(componentProduct?.id) && Number(product?.id) !== Number(finishedProduct?.id)) || removableComponent).id,
    removableComponentProductName: (scopedProducts.find((product) => Number(product?.id) !== Number(componentProduct?.id) && Number(product?.id) !== Number(finishedProduct?.id)) || removableComponent).productName || (scopedProducts.find((product) => Number(product?.id) !== Number(componentProduct?.id) && Number(product?.id) !== Number(finishedProduct?.id)) || removableComponent).name || String(removableComponent.id),
    uom: finishedProduct.unit?.name || finishedProduct.uom || "pcs",
  };
}

async function consumeMaterials(token, workOrderId, items) {
  return unwrapEntity(await apiFetch(`/api/v2/work-orders/${workOrderId}/consume-materials`, token, {
    method: "POST",
    body: JSON.stringify({ items }),
  }));
}

async function returnMaterials(token, workOrderId, items) {
  return unwrapEntity(await apiFetch(`/api/v2/work-orders/${workOrderId}/return-materials`, token, {
    method: "POST",
    body: JSON.stringify({ items }),
  }));
}

async function getProductStockTotal(token, productId) {
  const payload = await apiFetch(`/api/v2/stock/product/${productId}`, token);
  return getStockTotal(payload);
}

async function createBom(token, candidate) {
  return unwrapEntity(await apiFetch("/api/v2/boms", token, {
    method: "POST",
    body: JSON.stringify({
      companyId: candidate.companyId,
      productId: candidate.finishedProductId,
      name: `Batch 13 Smoke BOM ${Date.now()}`,
      description: "Smoke-created BOM for Batch 13 write-path validation",
      outputQty: 1,
      outputUom: candidate.uom,
      version: "1.0",
      expectedYield: 100,
      remarks: "Batch 13 smoke",
    }),
  }));
}

async function updateBom(token, bom, candidate) {
  return unwrapEntity(await apiFetch(`/api/v2/boms/${bom.id}`, token, {
    method: "PUT",
    body: JSON.stringify({
      companyId: candidate.companyId,
      productId: candidate.finishedProductId,
      name: `${bom.name || "Batch 13 Smoke BOM"} Updated`,
      description: "Updated during Batch 13 smoke validation",
      outputQty: 1,
      outputUom: candidate.uom,
      expectedYield: 98,
      remarks: "Batch 13 smoke updated",
    }),
  }));
}

async function addBomItem(token, bomId, productId, quantity, uom, remarks) {
  return unwrapEntity(await apiFetch(`/api/v2/boms/${bomId}/items`, token, {
    method: "POST",
    body: JSON.stringify({
      productId,
      quantity,
      scrapPercent: 0,
      unitCost: 0,
      uom,
      remarks,
    }),
  }));
}

async function updateBomItem(token, bomId, itemId, productId, quantity, uom) {
  return unwrapEntity(await apiFetch(`/api/v2/boms/${bomId}/items/${itemId}`, token, {
    method: "PUT",
    body: JSON.stringify({
      productId,
      quantity,
      scrapPercent: 5,
      unitCost: 0,
      uom,
      remarks: "Batch 13 smoke updated item",
    }),
  }));
}

async function activateBom(token, bomId) {
  await apiFetch(`/api/v2/boms/${bomId}/submit`, token, { method: "POST" });
  await apiFetch(`/api/v2/boms/${bomId}/approve`, token, { method: "POST" });
  await apiFetch(`/api/v2/boms/${bomId}/activate`, token, { method: "POST" });
  return unwrapEntity(await apiFetch(`/api/v2/boms/${bomId}`, token));
}

async function createWorkOrder(token, bomId, sectorId) {
  return unwrapEntity(await apiFetch(`/api/v2/work-orders/from-bom/${bomId}`, token, {
    method: "POST",
    body: JSON.stringify({
      sectorId,
      plannedQty: PLANNED_QTY,
      plannedStartDate: dateOffset(0),
      plannedEndDate: dateOffset(1),
      instructions: "Batch 13 smoke instruction",
      remarks: "Batch 13 smoke create",
    }),
  }));
}

async function updateWorkOrder(token, workOrder) {
  return unwrapEntity(await apiFetch(`/api/v2/work-orders/${workOrder.id}`, token, {
    method: "PUT",
    body: JSON.stringify({
      companyId: workOrder.companyId,
      sectorId: workOrder.sectorId,
      bomId: workOrder.bomId,
      productId: workOrder.productId,
      plannedQty: workOrder.plannedQty,
      plannedStartDate: workOrder.plannedStartDate,
      plannedEndDate: dateOffset(2),
      instructions: "Batch 13 smoke updated instructions",
      remarks: "Batch 13 smoke updated",
    }),
  }));
}

async function transitionWorkOrderToInProgress(token, workOrderId) {
  await apiFetch(`/api/v2/work-orders/${workOrderId}/submit`, token, { method: "POST" });
  await apiFetch(`/api/v2/work-orders/${workOrderId}/approve`, token, { method: "POST" });
  await apiFetch(`/api/v2/work-orders/${workOrderId}/release`, token, { method: "POST" });
  await apiFetch(`/api/v2/work-orders/${workOrderId}/allocate-materials`, token, { method: "POST" });
  await apiFetch(`/api/v2/work-orders/${workOrderId}/release-materials`, token, { method: "POST" });
  await apiFetch(`/api/v2/work-orders/${workOrderId}/start`, token, { method: "POST" });
  return unwrapEntity(await apiFetch(`/api/v2/work-orders/${workOrderId}`, token));
}

async function createProductionOutput(token, workOrder, candidate) {
  return unwrapEntity(await apiFetch("/api/v2/production-outputs", token, {
    method: "POST",
    body: JSON.stringify({
      workOrderId: workOrder.id,
      productId: workOrder.productId,
      sectorId: workOrder.sectorId,
      destinationSectorId: workOrder.sectorId,
      outputDate: dateOffset(0),
      quantity: PLANNED_QTY,
      goodQty: PLANNED_QTY,
      rejectQty: 0,
      reworkQty: 0,
      uom: workOrder.uom || candidate.uom || "pcs",
      batchNo: `B13-${Date.now()}`,
      lotNo: `LOT-${Date.now()}`,
      remarks: "Batch 13 smoke output",
    }),
  }));
}

async function reverseProductionOutput(token, outputId) {
  return unwrapEntity(await apiFetch(`/api/v2/production-outputs/${outputId}/reverse`, token, {
    method: "POST",
    body: JSON.stringify({ reason: "Batch 13 smoke reversal" }),
  }));
}

async function visitCreatePages(page) {
  const checkpoints = [
    { pathName: "/bom-create", heading: /create bom/i, screenshotName: "01-bom-create.png" },
    { pathName: "/work-order-create", heading: /new work order/i, screenshotName: "02-work-order-create.png" },
    { pathName: "/production-output-create", heading: /record production output/i, screenshotName: "03-production-output-create.png" },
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

  try {
    logStep(`Opening login page at ${FRONTEND_URL}`);
    await page.goto(FRONTEND_URL, { waitUntil: "domcontentloaded" });
    await screenshot(page, "00-login.png");

    logStep("Authenticating through API");
    const session = await authenticate(page);

    if (!session?.user?.id) {
      throw new Error("Authenticated user did not include an id for Batch 13 smoke.");
    }

    await page.goto(`${FRONTEND_URL}/dashboard`, { waitUntil: "domcontentloaded" });
    await page.reload({ waitUntil: "domcontentloaded" });
    await settleAfterNavigation(page);
    await screenshot(page, "00-dashboard.png");

    logStep("Selecting live candidate data for Batch 13 flows");
    const candidate = await findBatch13Candidate(session.token);
    await writeArtifact("candidate.json", candidate);
    await writeArtifact("progress.json", { stage: "candidate-selected" });

    logStep("Creating and activating a live BOM");
    const createdBom = await createBom(session.token, candidate);
    await writeArtifact("bom-created.json", createdBom);
    const updatedBom = await updateBom(session.token, createdBom, candidate);
    const primaryItem = await addBomItem(session.token, createdBom.id, candidate.componentProductId, 1, candidate.uom, "Primary Batch 13 smoke component");
    const removableItem = await addBomItem(session.token, createdBom.id, candidate.removableComponentProductId, 0.5, candidate.uom, "Removable Batch 13 smoke component");
    const updatedPrimaryItem = await updateBomItem(session.token, createdBom.id, primaryItem.id, candidate.componentProductId, 1.25, candidate.uom);
    await apiFetch(`/api/v2/boms/${createdBom.id}/items/${removableItem.id}`, session.token, { method: "DELETE" });
    const activeBom = await activateBom(session.token, createdBom.id);
    await writeArtifact("bom-active.json", {
      createdBom,
      updatedBom,
      updatedPrimaryItem,
      removedItemId: removableItem.id,
      activeBom,
    });

    if (activeBom?.status !== "active") {
      throw new Error(`BOM did not reach active state; received ${activeBom?.status || "unknown"}.`);
    }

    logStep("Creating, updating, and advancing a work order from the BOM");
    const createdWorkOrder = await createWorkOrder(session.token, activeBom.id, candidate.sectorId);
    const updatedWorkOrder = await updateWorkOrder(session.token, createdWorkOrder);
    const inProgressWorkOrder = await transitionWorkOrderToInProgress(session.token, createdWorkOrder.id);
    await writeArtifact("work-order-in-progress.json", {
      createdWorkOrder,
      updatedWorkOrder,
      inProgressWorkOrder,
    });

    if (inProgressWorkOrder?.status !== "in_progress") {
      throw new Error(`Work order did not reach in-progress state; received ${inProgressWorkOrder?.status || "unknown"}.`);
    }

    logStep("Recording material consumption and return against the work order");
    const primaryMaterial = (inProgressWorkOrder.items || [])[0];

    if (!primaryMaterial?.id) {
      throw new Error("Work order did not include material items for Batch 13 smoke.");
    }

    const issuedQty = toNumber(primaryMaterial.issuedQty || primaryMaterial.requiredQty, 0);

    if (issuedQty <= 0) {
      throw new Error("Work order materials were not issued before Batch 13 material verification.");
    }

    const consumeQty = issuedQty > 1 ? 1 : Number(Math.max(issuedQty / 2, 0.0001).toFixed(4));
    const returnQty = Number(Math.max(issuedQty - consumeQty, 0).toFixed(4));
    const afterConsume = await consumeMaterials(session.token, createdWorkOrder.id, [{ itemId: primaryMaterial.id, qty: consumeQty }]);
    const afterReturn = returnQty > 0
      ? await returnMaterials(session.token, createdWorkOrder.id, [{ itemId: primaryMaterial.id, qty: returnQty }])
      : afterConsume;
    const movedMaterial = (afterReturn.items || []).find((item) => Number(item?.id) === Number(primaryMaterial.id));

    if (!movedMaterial) {
      throw new Error("Material movement response did not include the updated work-order item.");
    }

    if (toNumber(movedMaterial?.consumedQty) + 0.0001 < consumeQty) {
      throw new Error("Material consumption did not update the work-order item as expected.");
    }

    if (returnQty > 0 && toNumber(movedMaterial?.returnedQty) + 0.0001 < returnQty) {
      throw new Error("Material return did not update the work-order item as expected.");
    }

    await writeArtifact("work-order-material-movement.json", {
      primaryMaterialId: primaryMaterial.id,
      issuedQty,
      consumeQty,
      returnQty,
      afterConsume,
      afterReturn,
    });

    logStep("Posting and then reversing a production output");
    const stockBeforeOutput = await getProductStockTotal(session.token, inProgressWorkOrder.productId);
    const createdOutput = await createProductionOutput(session.token, inProgressWorkOrder, candidate);
    const workOrderAfterOutput = unwrapEntity(await apiFetch(`/api/v2/work-orders/${createdWorkOrder.id}`, session.token));
    const stockAfterOutput = await getProductStockTotal(session.token, inProgressWorkOrder.productId);

    if (toNumber(workOrderAfterOutput?.completedQty) < PLANNED_QTY) {
      throw new Error("Production output did not update work-order completed quantity as expected.");
    }

    if (stockAfterOutput + 0.0001 < stockBeforeOutput + PLANNED_QTY) {
      throw new Error("Production output did not increase finished-goods stock as expected.");
    }

    await apiFetch(`/api/v2/work-orders/${createdWorkOrder.id}/complete`, session.token, { method: "POST" });
    const completedWorkOrder = unwrapEntity(await apiFetch(`/api/v2/work-orders/${createdWorkOrder.id}`, session.token));

    if (completedWorkOrder?.status !== "completed") {
      throw new Error(`Work order did not complete after output posting; received ${completedWorkOrder?.status || "unknown"}.`);
    }

    const reversedOutput = await reverseProductionOutput(session.token, createdOutput.id);
    const workOrderAfterReverse = unwrapEntity(await apiFetch(`/api/v2/work-orders/${createdWorkOrder.id}`, session.token));
    const stockAfterReverse = await getProductStockTotal(session.token, inProgressWorkOrder.productId);
    await writeArtifact("production-output-reversed.json", {
      createdOutput,
      completedWorkOrder,
      reversedOutput,
      workOrderAfterReverse,
      stockBeforeOutput,
      stockAfterOutput,
      stockAfterReverse,
    });

    if (reversedOutput?.status !== "reversed") {
      throw new Error(`Production output did not reverse; received ${reversedOutput?.status || "unknown"}.`);
    }

    if (workOrderAfterReverse?.status !== "in_progress") {
      throw new Error(`Work order did not reopen to in-progress after reversal; received ${workOrderAfterReverse?.status || "unknown"}.`);
    }

    if (toNumber(workOrderAfterReverse?.completedQty) > 0.0001) {
      throw new Error("Work order completed quantity was not rolled back after output reversal.");
    }

    if (Math.abs(stockAfterReverse - stockBeforeOutput) > 0.0001) {
      throw new Error("Finished-goods stock was not rolled back after output reversal.");
    }

    await writeArtifact("progress.json", {
      stage: "api-flow-complete",
      bomId: activeBom.id,
      workOrderId: createdWorkOrder.id,
      productionOutputId: createdOutput.id,
    });

    logStep("Checking Batch 13 create pages in the browser");
    await visitCreatePages(page);

    logStep("Checking Batch 13 detail and execution pages in the browser");
    await visitDetailPage(page, `/bom-details/${activeBom.id}`, activeBom.bomNo || activeBom.code || `BOM ${activeBom.id}`, /active/i, "04-bom-details.png");
    await visitDetailPage(page, `/work-order-details/${createdWorkOrder.id}`, workOrderAfterReverse.workOrderNo || workOrderAfterReverse.code || `WO ${createdWorkOrder.id}`, /in[_ ]progress/i, "05-work-order-details.png");
    await visitDetailPage(page, `/work-order-execution/${createdWorkOrder.id}`, workOrderAfterReverse.workOrderNo || workOrderAfterReverse.code || `WO ${createdWorkOrder.id}`, /execution actions/i, "06-work-order-execution.png");
    await visitDetailPage(page, `/production-output-details/${createdOutput.id}`, createdOutput.outputNo || createdOutput.code || `Output ${createdOutput.id}`, /reversed/i, "07-production-output-details.png");
    await writeArtifact("progress.json", { stage: "detail-pages-verified" });

    const summary = {
      status: "passed",
      frontendUrl: FRONTEND_URL,
      backendUrl: BACKEND_URL,
      bom: {
        id: activeBom.id,
        code: activeBom.bomNo || activeBom.code || null,
        status: activeBom.status,
      },
      workOrder: {
        id: workOrderAfterReverse.id,
        code: workOrderAfterReverse.workOrderNo || workOrderAfterReverse.code || null,
        status: workOrderAfterReverse.status,
        completedQty: workOrderAfterReverse.completedQty,
      },
      productionOutput: {
        id: reversedOutput.id,
        code: reversedOutput.outputNo || reversedOutput.code || null,
        status: reversedOutput.status,
      },
      stock: {
        beforeOutput: stockBeforeOutput,
        afterOutput: stockAfterOutput,
        afterReverse: stockAfterReverse,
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
  console.error(`[batch13-smoke] ${error.stack || error.message}`);
  process.exitCode = 1;
});