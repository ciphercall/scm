import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const BACKEND_URL = process.env.BATCH10_BACKEND_URL || "http://127.0.0.1:8000";
const LOGIN_EMAIL = process.env.BATCH10_EMAIL || "admin@demo.local";
const LOGIN_PASSWORD = process.env.BATCH10_PASSWORD || "password";
const SMOKE_GRN_CODE = process.env.BATCH10_GRN_CODE || "";
const RUN_STAMP = new Date().toISOString().replace(/[TZ:.]/g, "-").replace(/-$/, "");
const ARTIFACT_ROOT = path.resolve("tests", "artifacts", "batch10");
const ARTIFACT_DIR = path.join(ARTIFACT_ROOT, RUN_STAMP);

function logStep(message) {
  console.log(`[batch10-smoke] ${message}`);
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

async function writeArtifact(fileName, payload) {
  await fs.writeFile(path.join(ARTIFACT_DIR, fileName), `${JSON.stringify(payload, null, 2)}\n`);
}

async function apiFetch(apiPath, token, init = {}) {
  const response = await fetch(`${BACKEND_URL}${apiPath}`, {
    ...init,
    headers: {
      Accept: "application/json",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.headers || {}),
    },
  });

  const text = await response.text();
  const payload = text ? JSON.parse(text) : null;

  if (!response.ok) {
    throw new Error(`${apiPath} returned ${response.status}: ${payload?.message || text}`);
  }

  return payload;
}

async function authenticate() {
  const loginPayload = await apiFetch("/api/v2/a/login", null, {
    method: "POST",
    body: JSON.stringify({ email: LOGIN_EMAIL, password: LOGIN_PASSWORD }),
  });

  if (!loginPayload?.token) {
    throw new Error("Batch 10 smoke login did not return a token.");
  }

  const currentUser = await apiFetch("/api/v2/get-my-info", loginPayload.token);

  return {
    token: loginPayload.token,
    user: currentUser?.user || currentUser,
  };
}

async function fetchGrn(token, grnId) {
  return unwrapEntity(await apiFetch(`/api/v2/grn/${grnId}`, token));
}

async function findCandidateGrn(token) {
  const payload = await apiFetch("/api/v2/grn?per_page=100", token);
  const grns = unwrapCollection(payload);
  const statuses = [
    "pending_qc",
    "verified",
    "received",
    "qc_completed",
    "putaway_pending",
    "putaway_in_progress",
  ];

  const orderedCandidates = [...grns]
    .filter((record) => statuses.includes(record?.status))
    .sort((left, right) => statuses.indexOf(left?.status) - statuses.indexOf(right?.status));

  const candidates = SMOKE_GRN_CODE
    ? orderedCandidates.filter((record) => record?.grnNo === SMOKE_GRN_CODE || record?.code === SMOKE_GRN_CODE)
    : orderedCandidates;

  for (const summary of candidates) {
    const grn = await fetchGrn(token, summary.id);
    const items = Array.isArray(grn?.items) ? grn.items : [];
    const candidateItem = items.find((item) => {
      const receivedQty = toNumber(item?.receivedQty ?? item?.receivedQuantity ?? item?.quantity, 0);
      return receivedQty > 0 && Number(item?.productId || item?.product?.id);
    });

    if (candidateItem && grn?.companyId && grn?.sectorId) {
      return {
        ...grn,
        candidateItem,
        code: grn?.grnNo || grn?.code || `GRN-${grn?.id}`,
      };
    }
  }

  throw new Error(SMOKE_GRN_CODE
    ? `Batch 10 smoke GRN not found or not stock-gate eligible: ${SMOKE_GRN_CODE}`
    : "No GRN was found in a pre-putaway state with a usable received item for Batch 10 smoke.");
}

async function fetchTrackedStock(token, grn) {
  const params = new URLSearchParams({
    per_page: "100",
    productId: String(grn.candidateItem.productId || grn.candidateItem.product?.id),
    sectorId: String(grn.sectorId),
  });

  const batchNo = grn.candidateItem.batchNo || grn.candidateItem.batch_no || "";
  if (batchNo) {
    params.set("batchNo", String(batchNo));
  }

  const payload = await apiFetch(`/api/v2/stock?${params.toString()}`, token);
  return unwrapCollection(payload);
}

async function findReusableInspection(token, grn) {
  const payload = await apiFetch("/api/v2/qc-inspections?per_page=100", token);
  const inspections = unwrapCollection(payload);
  const matching = inspections.filter((inspection) => Number(inspection?.grnId) === Number(grn.id) && Number(inspection?.grnItemId) === Number(grn.candidateItem.id));

  return matching.find((inspection) => !["completed", "cancelled"].includes(inspection?.status))
    || matching.find((inspection) => inspection?.status === "completed" && ["passed", "waived"].includes(inspection?.result))
    || null;
}

async function createInspection(token, grn, userId) {
  return unwrapEntity(await apiFetch("/api/v2/qc-inspections", token, {
    method: "POST",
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
}

async function recordPassingResults(token, inspectionId) {
  const parameterPayload = await apiFetch("/api/v2/qc-parameters", token);
  const parameters = unwrapCollection(parameterPayload);

  if (parameters.length === 0) {
    return { skipped: true, reason: "QC parameter list is empty" };
  }

  const details = parameters.slice(0, 3).map((parameter) => ({
    parameterId: parameter.id,
    parameterName: parameter.parameterName || parameter.name || `Parameter ${parameter.id}`,
    unit: parameter.unit || null,
    actualValue: choosePassingActualValue(parameter),
    remarks: "Batch 10 smoke pass value",
  }));

  return unwrapEntity(await apiFetch(`/api/v2/qc-inspections/${inspectionId}/record-results`, token, {
    method: "POST",
    body: JSON.stringify({
      remarks: "Batch 10 smoke recorded passing values.",
      details,
    }),
  }));
}

async function completeInspection(token, inspectionId) {
  return unwrapEntity(await apiFetch(`/api/v2/qc-inspections/${inspectionId}/complete`, token, {
    method: "POST",
    body: JSON.stringify({
      result: "passed",
      overrideWarnings: true,
      resolutionNote: "Batch 10 smoke completion",
    }),
  }));
}

async function findReusablePutaway(token, grn) {
  const payload = await apiFetch("/api/v2/putaways", token);
  const putaways = unwrapCollection(payload);
  const matching = putaways.filter((putaway) => Number(putaway?.grnId) === Number(grn.id));

  return matching.find((putaway) => ["pending", "in_progress"].includes(putaway?.status)) || null;
}

async function getPutaway(token, putawayId) {
  return unwrapEntity(await apiFetch(`/api/v2/putaways/${putawayId}`, token));
}

async function createPutaway(token, grnId) {
  return unwrapEntity(await apiFetch(`/api/v2/putaways/grn/${grnId}`, token, {
    method: "POST",
  }));
}

async function startPutaway(token, putawayId) {
  return unwrapEntity(await apiFetch(`/api/v2/putaways/${putawayId}/start`, token, { method: "POST" }));
}

async function confirmPutawayItem(token, putawayId, item) {
  return unwrapEntity(await apiFetch(`/api/v2/putaways/${putawayId}/items/${item.id}/confirm`, token, {
    method: "POST",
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

async function completePutaway(token, putawayId) {
  return unwrapEntity(await apiFetch(`/api/v2/putaways/${putawayId}/complete`, token, { method: "POST" }));
}

async function ensureQcPassed(token, grn, userId) {
  let inspection = await findReusableInspection(token, grn);

  if (!inspection) {
    inspection = await createInspection(token, grn, userId);
  }

  if (inspection?.status === "completed" && ["passed", "waived"].includes(inspection?.result)) {
    return inspection;
  }

  if (inspection?.status === "pending") {
    await apiFetch(`/api/v2/qc-inspections/${inspection.id}/start`, token, { method: "POST" });
  }

  await recordPassingResults(token, inspection.id);
  return completeInspection(token, inspection.id);
}

async function ensurePutawayComplete(token, grn) {
  let putaway = await findReusablePutaway(token, grn);

  if (!putaway) {
    putaway = await createPutaway(token, grn.id);
  }

  let activePutaway = await getPutaway(token, putaway.id);

  if (activePutaway?.status === "pending") {
    await startPutaway(token, activePutaway.id);
    activePutaway = await getPutaway(token, activePutaway.id);
  }

  for (const item of activePutaway?.items || []) {
    if (item?.status !== "completed") {
      await confirmPutawayItem(token, activePutaway.id, item);
    }
  }

  activePutaway = await getPutaway(token, activePutaway.id);
  if (activePutaway?.status !== "completed") {
    await completePutaway(token, activePutaway.id);
  }

  return getPutaway(token, activePutaway.id);
}

async function main() {
  await prepareArtifacts();

  logStep(`Authenticating against ${BACKEND_URL}`);
  const session = await authenticate();

  if (!session?.user?.id) {
    throw new Error("Authenticated user did not include an id for Batch 10 smoke.");
  }

  logStep("Selecting a GRN that has not yet released stock");
  const grn = await findCandidateGrn(session.token);
  await writeArtifact("grn-before.json", grn);

  logStep(`Checking stock visibility before putaway for ${grn.code}`);
  const stockBefore = await fetchTrackedStock(session.token, grn);
  await writeArtifact("stock-before.json", stockBefore);

  const visibleBefore = stockBefore.filter((record) => toNumber(record?.quantities?.available, 0) > 0);
  if (visibleBefore.length > 0) {
    throw new Error(`Tracked stock is already visible before Batch 09 completion for ${grn.code}.`);
  }

  logStep("Driving QC to a passing result");
  const inspection = await ensureQcPassed(session.token, grn, session.user.id);
  await writeArtifact("qc-inspection.json", inspection);

  logStep("Driving putaway to completion");
  const putaway = await ensurePutawayComplete(session.token, grn);
  await writeArtifact("putaway.json", putaway);

  const grnAfter = await fetchGrn(session.token, grn.id);
  await writeArtifact("grn-after.json", grnAfter);

  logStep("Checking stock visibility after putaway completion");
  const stockAfter = await fetchTrackedStock(session.token, grn);
  await writeArtifact("stock-after.json", stockAfter);

  const visibleAfter = stockAfter.filter((record) => toNumber(record?.quantities?.available, 0) > 0);
  if (visibleAfter.length === 0) {
    throw new Error(`Tracked stock is still not visible after putaway completion for ${grn.code}.`);
  }

  const summary = {
    grnCode: grn.code,
    grnId: grn.id,
    productId: grn.candidateItem.productId || grn.candidateItem.product?.id,
    sectorId: grn.sectorId,
    batchNo: grn.candidateItem.batchNo || grn.candidateItem.batch_no || null,
    beforeVisibleCount: visibleBefore.length,
    afterVisibleCount: visibleAfter.length,
    finalGrnStatus: grnAfter?.status,
    finalPutawayStatus: putaway?.status,
    qcResult: inspection?.result,
  };

  await writeArtifact("result.json", summary);
  console.log(JSON.stringify(summary, null, 2));
}

main().catch(async (error) => {
  console.error(`[batch10-smoke] ${error.stack || error.message}`);
  try {
    await writeArtifact("error.json", {
      message: error.message,
      stack: error.stack,
    });
  } catch {
    // Ignore artifact write failures in error path.
  }
  process.exitCode = 1;
});