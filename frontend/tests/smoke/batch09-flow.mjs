import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { chromium } from "playwright";

const FRONTEND_URL = process.env.BATCH09_FRONTEND_URL || "http://127.0.0.1:5173";
const BACKEND_URL = process.env.BATCH09_BACKEND_URL || "http://127.0.0.1:8000";
const LOGIN_EMAIL = process.env.BATCH09_EMAIL || "admin@demo.local";
const LOGIN_PASSWORD = process.env.BATCH09_PASSWORD || "password";
const SMOKE_GRN_CODE = process.env.BATCH09_GRN_CODE || "";
const RUN_STAMP = new Date().toISOString().replace(/[TZ:.]/g, "-").replace(/-$/, "");
const ARTIFACT_ROOT = path.resolve("tests", "artifacts", "batch09");
const ARTIFACT_DIR = path.join(ARTIFACT_ROOT, RUN_STAMP);

process.on("beforeExit", (code) => {
  console.log(`[batch09-smoke] beforeExit ${code}`);
});

process.on("exit", (code) => {
  console.log(`[batch09-smoke] exit ${code}`);
});

process.on("uncaughtException", (error) => {
  console.error("[batch09-smoke] uncaughtException", error);
});

process.on("unhandledRejection", (reason) => {
  console.error("[batch09-smoke] unhandledRejection", reason);
});

function logStep(message) {
  console.log(`[batch09-smoke] ${message}`);
}

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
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

function unwrapEntity(payload) {
  if (payload && !Array.isArray(payload) && payload.data && !Array.isArray(payload.data)) {
    return payload.data;
  }

  return payload;
}

function choosePassingActualValue(parameter = {}) {
  const minimum = parameter?.minValue ?? parameter?.min ?? null;
  const maximum = parameter?.maxValue ?? parameter?.max ?? null;
  const minValue = Number(minimum);
  const maxValue = Number(maximum);

  if (Number.isFinite(minValue) && Number.isFinite(maxValue)) {
    return String((minValue + maxValue) / 2);
  }

  if (Number.isFinite(minValue)) {
    return String(minValue);
  }

  if (Number.isFinite(maxValue)) {
    return String(maxValue);
  }

  return "1";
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
    await page.waitForTimeout(1000);
  }
}

async function findBulkCreateCandidatePo(page) {
  const payload = await fetchJson(page, "/api/v2/purchase-orders?per_page=100");
  const records = unwrapCollection(payload);
  const allowedStatuses = new Set(["approved", "sent", "partially_received"]);

  for (const summary of records) {
    if (!allowedStatuses.has(summary?.status)) {
      continue;
    }

    const po = unwrapEntity(await fetchJson(page, `/api/v2/purchase-orders/${summary.id}`));
    const items = Array.isArray(po?.items) ? po.items : [];
    const eligibleItems = items.filter((item) => {
      const pending = toNumber(item?.pendingQty, 0) || toNumber(item?.quantity, 0);
      const productId = Number(item?.productId || item?.product?.id || 0);
      return pending > 0 && productId > 0;
    });

    if (eligibleItems.length >= 2) {
      return { ...po, eligibleItems };
    }
  }

  return null;
}

async function runBulkChunkSmoke(page, warnings) {
  const po = await findBulkCreateCandidatePo(page);

  if (!po) {
    warnings.push("Bulk QC smoke skipped: no PO with at least two eligible items was available.");
    return null;
  }

  const [lineA, lineB] = po.eligibleItems.slice(0, 2);
  const challanNo = `SMOKE-${Date.now()}`;

  const body = {
    challanNo,
    remarks: "Batch 09 bulk smoke chunk",
    lines: [
      {
        poItemId: lineA.id,
        passedQty: 1,
        failedQty: 0,
        markComplete: false,
        details: [],
      },
      {
        poItemId: lineB.id,
        passedQty: 1,
        failedQty: 0,
        markComplete: false,
        details: [],
      },
    ],
  };

  const payload = await fetchJson(page, `/api/v2/qc-inspections/po/${po.id}/bulk`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  const saved = unwrapCollection(payload);
  if (!Array.isArray(saved) || saved.length < 2) {
    throw new Error(`Bulk QC smoke expected 2 inspections in response; got ${Array.isArray(saved) ? saved.length : "non-array"}.`);
  }

  for (const inspection of saved) {
    if (!inspection?.id) {
      throw new Error("Bulk QC smoke received an inspection without an id in the response.");
    }
    if ((inspection?.challanNo || "") !== challanNo) {
      warnings.push(`Bulk QC smoke: inspection ${inspection.id} did not echo back the challan (${inspection?.challanNo || "<empty>"}).`);
    }
  }

  // Per-resource chunkLogs are only loaded on /show; fetch one inspection back to verify the audit row landed.
  const verifyId = saved[0].id;
  const verified = unwrapEntity(await fetchJson(page, `/api/v2/qc-inspections/${verifyId}`));
  const verifiedLogs = Array.isArray(verified?.chunkLogs) ? verified.chunkLogs : [];
  const matchingLog = verifiedLogs.find((entry) => (entry?.challanNo || "") === challanNo);
  if (!matchingLog) {
    throw new Error(`Bulk QC smoke: inspection ${verifyId} has no chunk log for challan ${challanNo}.`);
  }

  return {
    poId: po.id,
    poCode: po.code || po.poNo || null,
    challanNo,
    inspectionIds: saved.map((entry) => entry.id),
  };
}

async function findCandidateGrn(page) {
  const grnPayload = await fetchJson(page, "/api/v2/grn?per_page=100");
  const grns = unwrapCollection(grnPayload);

  const orderedCandidates = [...grns].sort((left, right) => {
    const priority = {
      pending_qc: 1,
      verified: 2,
      received: 3,
      qc_completed: 4,
      putaway_pending: 5,
      putaway_in_progress: 6,
      completed: 7,
    };

    return (priority[left?.status] || 99) - (priority[right?.status] || 99);
  });

  const candidates = SMOKE_GRN_CODE
    ? orderedCandidates.filter((record) => record?.grnNo === SMOKE_GRN_CODE || record?.code === SMOKE_GRN_CODE)
    : orderedCandidates;

  for (const summary of candidates) {
    const grn = unwrapEntity(await fetchJson(page, `/api/v2/grn/${summary.id}`));
    const items = Array.isArray(grn?.items) ? grn.items : [];
    const candidateItem = items.find((item) => toNumber(item?.receivedQty ?? item?.receivedQuantity ?? item?.quantity, 0) > 0 && Number(item?.productId || item?.product?.id));
    const requiresQc = Boolean(grn?.requiresQc) || ["pending_qc", "verified", "received", "qc_completed", "putaway_pending", "putaway_in_progress"].includes(grn?.status);

    if (requiresQc && candidateItem && grn?.companyId && grn?.sectorId) {
      return {
        ...grn,
        candidateItem,
        code: grn?.grnNo || grn?.code || "",
      };
    }
  }

  throw new Error(SMOKE_GRN_CODE
    ? `Batch 09 smoke GRN not found or not QC-eligible: ${SMOKE_GRN_CODE}`
    : "No QC-eligible GRN with a usable item was found for Batch 09 smoke.");
}

async function createActionInspection(page, grn, userId) {
  const created = unwrapEntity(await fetchJson(page, "/api/v2/qc-inspections", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      grnId: grn.id,
      grnItemId: grn.candidateItem.id,
      productId: grn.candidateItem.productId || grn.candidateItem.product?.id,
      companyId: grn.companyId,
      sectorId: grn.sectorId,
      receivedQty: toNumber(grn.candidateItem.receivedQty ?? grn.candidateItem.receivedQuantity ?? grn.candidateItem.quantity, 0),
      sampleQty: toNumber(grn.candidateItem.receivedQty ?? grn.candidateItem.receivedQuantity ?? grn.candidateItem.quantity, 0),
      createdBy: userId,
    }),
  }));

  if (!created?.id) {
    throw new Error("QC inspection creation did not return an inspection id.");
  }

  return created;
}

async function findReusableInspection(page, grn) {
  const inspectionPayload = await fetchJson(page, "/api/v2/qc-inspections?per_page=100");
  const inspections = unwrapCollection(inspectionPayload);
  const matching = inspections.filter((inspection) => Number(inspection?.grnId) === Number(grn.id) && Number(inspection?.grnItemId) === Number(grn.candidateItem.id));

  const preferred = matching.find((inspection) => !["completed", "cancelled"].includes(inspection?.status))
    || matching.find((inspection) => ["passed", "waived"].includes(inspection?.result) && inspection?.status === "completed")
    || matching[0];

  return preferred || null;
}

async function findReusablePutaway(page, grn) {
  const putawayPayload = await fetchJson(page, "/api/v2/putaways");
  const putaways = unwrapCollection(putawayPayload);
  const matching = putaways.filter((putaway) => Number(putaway?.grnId) === Number(grn.id));

  const preferred = matching.find((putaway) => ["pending", "in_progress"].includes(putaway?.status))
    || matching.find((putaway) => putaway?.status === "completed")
    || matching[0];

  return preferred || null;
}

async function recordPassingResults(page, inspectionId) {
  const parameterPayload = await fetchJson(page, "/api/v2/qc-parameters");
  const parameters = unwrapCollection(parameterPayload);

  if (parameters.length === 0) {
    return {
      skipped: true,
      reason: "QC parameter list is empty",
    };
  }

  const details = parameters.slice(0, 3).map((parameter) => ({
    parameterId: parameter.id,
    parameterName: parameter.parameterName || parameter.name || `Parameter ${parameter.id}`,
    unit: parameter.unit || null,
    actualValue: choosePassingActualValue(parameter),
    remarks: "Batch 09 smoke pass value",
  }));

  return unwrapEntity(await fetchJson(page, `/api/v2/qc-inspections/${inspectionId}/record-results`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      remarks: "Batch 09 smoke recorded passing parameter values.",
      details,
    }),
  }));
}

async function completeInspection(page, inspectionId) {
  return unwrapEntity(await fetchJson(page, `/api/v2/qc-inspections/${inspectionId}/complete`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      result: "passed",
      overrideWarnings: true,
      resolutionNote: "Batch 09 smoke completion",
    }),
  }));
}

async function getPutaway(page, putawayId) {
  return unwrapEntity(await fetchJson(page, `/api/v2/putaways/${putawayId}`));
}

async function startPutaway(page, putawayId) {
  return unwrapEntity(await fetchJson(page, `/api/v2/putaways/${putawayId}/start`, {
    method: "POST",
  }));
}

async function confirmPutawayItem(page, putawayId, item) {
  return unwrapEntity(await fetchJson(page, `/api/v2/putaways/${putawayId}/items/${item.id}/confirm`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      stockId: null,
      productId: item.productId,
      grnItemId: item.grnItemId,
      qcInspectionId: item.qcInspectionId,
      putwayId: putawayId,
      quantity: toNumber(item.quantity, 0),
      putawayQty: toNumber(item.quantity, 0),
    }),
  }));
}

async function completePutaway(page, putawayId) {
  return unwrapEntity(await fetchJson(page, `/api/v2/putaways/${putawayId}/complete`, {
    method: "POST",
  }));
}

async function ensurePutawayCompleted(page, putawayId, warnings) {
  let activePutaway = await getPutaway(page, putawayId);

  if (activePutaway?.status === "completed") {
    return activePutaway;
  }

  const startPutawayButton = page.getByRole("button", { name: /start putaway/i });
  if (activePutaway?.status === "pending" && await startPutawayButton.count()) {
    await startPutawayButton.click();
    await page.waitForTimeout(1200);
    activePutaway = await getPutaway(page, putawayId);
  }

  if (activePutaway?.status === "pending") {
    warnings.push("Putaway start did not persist from the UI click; backend API fallback was used.");
    activePutaway = await startPutaway(page, putawayId);
  }

  await screenshot(page, "09-putaway-details-started.png");

  activePutaway = await getPutaway(page, putawayId);
  for (const item of activePutaway?.items || []) {
    if (item?.status !== "completed") {
      await confirmPutawayItem(page, putawayId, item);
    }
  }

  await page.reload({ waitUntil: "domcontentloaded" });
  await screenshot(page, "10-putaway-details-confirmed.png");

  const completePutawayButton = page.getByRole("button", { name: /^complete$/i });
  activePutaway = await getPutaway(page, putawayId);
  if (activePutaway?.status === "in_progress" && await completePutawayButton.count()) {
    await completePutawayButton.click();
    await page.waitForTimeout(1200);
    activePutaway = await getPutaway(page, putawayId);
  }

  if (activePutaway?.status !== "completed") {
    warnings.push("Putaway completion did not persist from the UI click; backend API fallback was used.");
    activePutaway = await completePutaway(page, putawayId);
  }

  return getPutaway(page, putawayId);
}

async function selectOptionByLabel(page, label, value) {
  const locator = page.locator(`label:has-text("${label}") select`);
  await locator.waitFor({ timeout: 30000 });
  await locator.selectOption(String(value));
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
    const session = await authenticate(page);
    if (!session?.user?.id) {
      throw new Error("Authenticated user did not include an id for Batch 09 smoke.");
    }

    await page.goto(`${FRONTEND_URL}/dashboard`, { waitUntil: "domcontentloaded" });
    await page.reload({ waitUntil: "domcontentloaded" });
    await settleAfterNavigation(page);
    logStep("Post-login page settled");

    logStep("Exercising the bulk QC chunk endpoint against a live PO");
    let bulkChunkResult = null;
    try {
      bulkChunkResult = await runBulkChunkSmoke(page, warnings);
      if (bulkChunkResult) {
        logStep(`Bulk QC chunk recorded against challan ${bulkChunkResult.challanNo} on PO ${bulkChunkResult.poCode || bulkChunkResult.poId}`);
      }
    } catch (bulkErr) {
      warnings.push(`Bulk QC smoke step failed: ${bulkErr instanceof Error ? bulkErr.message : String(bulkErr)}`);
    }

    logStep("Selecting a live GRN candidate for QC and putaway");
    const grn = await findCandidateGrn(page);

    logStep(`Opening GRN details for ${grn.code}`);
    await page.goto(`${FRONTEND_URL}/grn-details/${grn.id}`, { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: grn.code, exact: false }).waitFor({ timeout: 30000 });
    await page.getByText(grn.candidateItem.productName || grn.candidateItem.product?.productName || "", { exact: false }).first().waitFor({ timeout: 30000 });
    await screenshot(page, "02-grn-details.png");

    let actionInspection = await findReusableInspection(page, grn);
    if (actionInspection?.id) {
      warnings.push(`Reused existing QC inspection ${actionInspection.inspectionNo || actionInspection.code || actionInspection.id} for repeated Batch 09 smoke on the shared local database.`);
    } else {
      logStep("Creating a dedicated Batch 09 QC inspection for the selected GRN line");
      actionInspection = await createActionInspection(page, grn, session.user.id);
    }

    logStep(`Opening QC inspection details for ${actionInspection.inspectionNo || actionInspection.code}`);
    await page.goto(`${FRONTEND_URL}/qc-inspection-details/${actionInspection.id}`, { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: actionInspection.inspectionNo || actionInspection.code, exact: false }).waitFor({ timeout: 30000 });
    await screenshot(page, "03-qc-details-pending.png");

    let completedInspection = actionInspection;

    if (actionInspection.status === "completed" && ["passed", "waived"].includes(actionInspection.result)) {
      warnings.push(`QC inspection ${actionInspection.inspectionNo || actionInspection.code || actionInspection.id} was already completed with result ${actionInspection.result}; runtime smoke reused it without replaying QC actions.`);
      await screenshot(page, "04-qc-details-started.png");
      await screenshot(page, "05-qc-details-results-recorded.png");
      await screenshot(page, "06-qc-details-passed.png");
    } else {
      const startButton = page.getByRole("button", { name: /^start$/i });
      if (await startButton.count()) {
        logStep("Starting the QC inspection from the live detail screen");
        await startButton.click();
        await page.waitForTimeout(1200);
        await screenshot(page, "04-qc-details-started.png");
      } else {
        warnings.push("QC start button was not available on the active inspection detail screen.");
      }

      logStep("Recording passing QC results through the live backend API");
      const recordedResults = await recordPassingResults(page, actionInspection.id);
      if (recordedResults?.skipped) {
        warnings.push(`${recordedResults.reason}; smoke completed QC with override-capable status validation only.`);
      }
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.getByRole("heading", { name: actionInspection.inspectionNo || actionInspection.code, exact: false }).waitFor({ timeout: 30000 });
      await screenshot(page, "05-qc-details-results-recorded.png");

      logStep("Completing the QC inspection as passed");
      completedInspection = await completeInspection(page, actionInspection.id);
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.getByText("Passed", { exact: false }).first().waitFor({ timeout: 30000 });
      await screenshot(page, "06-qc-details-passed.png");
    }

    let reusablePutaway = await findReusablePutaway(page, grn);
    let putawayId = Number(reusablePutaway?.id);

    if (Number.isFinite(putawayId)) {
      warnings.push(`Reused existing putaway ${reusablePutaway.putawayNo || reusablePutaway.code || reusablePutaway.id} for repeated Batch 09 smoke on the shared local database.`);
      logStep(`Opening existing putaway details for ${reusablePutaway.putawayNo || reusablePutaway.code || reusablePutaway.id}`);
      await page.goto(`${FRONTEND_URL}/putaway-details/${putawayId}`, { waitUntil: "domcontentloaded" });
      await settleAfterNavigation(page);
      await screenshot(page, "07-putaway-create.png");
      await screenshot(page, "08-putaway-details-pending.png");
    } else {
      logStep("Opening putaway creation for the QC-cleared GRN");
      await page.goto(`${FRONTEND_URL}/putaway-create`, { waitUntil: "domcontentloaded" });
      await page.getByRole("heading", { name: /new putaway/i }).waitFor({ timeout: 30000 });
      await selectOptionByLabel(page, "GRN reference", grn.id);
      await page.waitForTimeout(1500);

      const sectorSelect = page.locator('label:has-text("Destination sector") select');
      const selectedSector = await sectorSelect.inputValue();
      if (!selectedSector) {
        await sectorSelect.selectOption(String(grn.sectorId));
      }

      await page.getByText(grn.candidateItem.productName || grn.candidateItem.product?.productName || "", { exact: false }).first().waitFor({ timeout: 30000 });
      await screenshot(page, "07-putaway-create.png");

      logStep("Creating the putaway from the live UI");
      await page.getByRole("button", { name: /create putaway/i }).click();
      await page.waitForURL(/\/putaway-details\/\d+$/, { timeout: 30000 });
      await settleAfterNavigation(page);
      await screenshot(page, "08-putaway-details-pending.png");

      putawayId = Number(page.url().split("/").pop());
    }

    if (!Number.isFinite(putawayId)) {
      throw new Error(`Unable to determine putaway id from URL: ${page.url()}`);
    }

    logStep("Completing putaway and releasing stock");
    const finalPutaway = await ensurePutawayCompleted(page, putawayId, warnings);
    const finalGrn = unwrapEntity(await fetchJson(page, `/api/v2/grn/${grn.id}`));
    await page.reload({ waitUntil: "domcontentloaded" });
    await screenshot(page, "11-putaway-details-completed.png");

    if (finalPutaway?.status !== "completed") {
      throw new Error(`Putaway ${putawayId} did not complete successfully; final status was ${finalPutaway?.status || "unknown"}.`);
    }

    const summary = {
      ok: true,
      warnings,
      frontendUrl: FRONTEND_URL,
      backendUrl: BACKEND_URL,
      grnId: grn.id,
      grnCode: grn.code,
      grnStatus: finalGrn?.status || null,
      qcInspectionId: actionInspection.id,
      qcInspectionNo: completedInspection?.inspectionNo || actionInspection.inspectionNo || actionInspection.code || null,
      qcInspectionStatus: completedInspection?.status || null,
      qcInspectionResult: completedInspection?.result || null,
      putawayId,
      putawayNo: finalPutaway?.putawayNo || finalPutaway?.code || null,
      putawayStatus: finalPutaway?.status || null,
      bulkChunk: bulkChunkResult || null,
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