import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const BACKEND_URL = process.env.BATCH11_BACKEND_URL || "http://127.0.0.1:8000";
const LOGIN_EMAIL = process.env.BATCH11_EMAIL || "admin@demo.local";
const LOGIN_PASSWORD = process.env.BATCH11_PASSWORD || "password";
const RUN_STAMP = new Date().toISOString().replace(/[TZ:.]/g, "-").replace(/-$/, "");
const ARTIFACT_ROOT = path.resolve("tests", "artifacts", "batch11");
const ARTIFACT_DIR = path.join(ARTIFACT_ROOT, RUN_STAMP);
const TRANSFER_QTY = Number(process.env.BATCH11_TRANSFER_QTY || 1);
const ISSUE_QTY = Number(process.env.BATCH11_ISSUE_QTY || 1);
const RETURN_QTY = Number(process.env.BATCH11_RETURN_QTY || ISSUE_QTY);

function logStep(message) {
  console.log(`[batch11-smoke] ${message}`);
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

async function prepareArtifacts() {
  await fs.mkdir(ARTIFACT_DIR, { recursive: true });
  await fs.writeFile(path.join(ARTIFACT_ROOT, "latest-run.txt"), `${RUN_STAMP}\n`);
}

async function writeArtifact(fileName, payload) {
  await fs.writeFile(path.join(ARTIFACT_DIR, fileName), `${JSON.stringify(payload, null, 2)}\n`);
}

async function apiFetch(apiPath, token, init = {}) {
  let response;

  try {
    response = await fetch(`${BACKEND_URL}${apiPath}`, {
      ...init,
      signal: AbortSignal.timeout(30000),
      headers: {
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init.headers || {}),
      },
    });
  } catch (error) {
    if (error?.name === "TimeoutError") {
      throw new Error(`${apiPath} timed out after 30000ms`);
    }

    throw error;
  }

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
    throw new Error("Batch 11 smoke login did not return a token.");
  }

  const currentUser = await apiFetch("/api/v2/get-my-info", loginPayload.token);

  return {
    token: loginPayload.token,
    user: currentUser?.user || currentUser,
  };
}

async function fetchCompanies(token) {
  return unwrapCollection(await apiFetch("/api/v2/companies", token));
}

async function fetchSectors(token) {
  return unwrapCollection(await apiFetch("/api/v2/sectors", token));
}

async function createSmokeSector(token, companyId) {
  const payload = unwrapEntity(await apiFetch("/api/v2/sectors", token, {
    method: "POST",
    body: JSON.stringify({
      name: `Batch 11 Smoke Sector ${Date.now()}`,
      companyId,
      isFarm: 0,
      isSalesPoint: 0,
      salesPointName: null,
      description: "Auto-created for Batch 11 smoke verification",
      sectorType: "warehouse",
      storeType: "main",
    }),
  }));

  if (!payload?.id) {
    throw new Error("Unable to provision a temporary destination sector for Batch 11 smoke.");
  }

  return payload;
}

async function fetchStocks(token, params = {}) {
  const query = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      query.set(key, String(value));
    }
  });

  const payload = await apiFetch(`/api/v2/stock${query.size ? `?${query.toString()}` : ""}`, token);
  return unwrapCollection(payload);
}

async function getAvailableQty(token, productId, sectorId) {
  const stocks = await fetchStocks(token, {
    per_page: 100,
    productId,
    sectorId,
  });

  return stocks.reduce((sum, record) => sum + toNumber(record?.quantities?.available, 0), 0);
}

async function findTransferCandidate(token) {
  const [companies, sectors, stocks] = await Promise.all([
    fetchCompanies(token),
    fetchSectors(token),
    fetchStocks(token, { per_page: 200, availableOnly: 1 }),
  ]);

  const company = companies[0];

  if (!company?.id) {
    throw new Error("No company is available for Batch 11 smoke.");
  }

  const source = stocks.find((record) => toNumber(record?.quantities?.available, 0) >= Math.max(TRANSFER_QTY, ISSUE_QTY, RETURN_QTY));

  if (!source?.product?.id || !source?.sector?.id) {
    throw new Error("No available stock record was found for Batch 11 smoke.");
  }

  let destination = sectors.find((sector) => Number(sector?.id) !== Number(source.sector.id));

  if (!destination?.id) {
    destination = await createSmokeSector(token, company.id);
  }

  return {
    companyId: company.id,
    productId: source.product.id,
    productName: source.product.name,
    sourceSectorId: source.sector.id,
    destinationSectorId: destination.id,
    sourceAvailableQty: toNumber(source?.quantities?.available, 0),
    uom: source.uom || "pcs",
  };
}

async function createTransfer(token, userId, candidate) {
  const transfer = unwrapEntity(await apiFetch("/api/v2/stock-transfers", token, {
    method: "POST",
    body: JSON.stringify({
      companyId: candidate.companyId,
      requestedBy: userId,
      createdBy: userId,
      fromSectorId: candidate.sourceSectorId,
      toSectorId: candidate.destinationSectorId,
      transferDate: new Date().toISOString().slice(0, 10),
      transferType: "sector_to_sector",
      remarks: "Batch 11 smoke transfer",
    }),
  }));

  await apiFetch(`/api/v2/stock-transfers/${transfer.id}/items`, token, {
    method: "POST",
    body: JSON.stringify({
      productId: candidate.productId,
      requestedQty: TRANSFER_QTY,
      uom: candidate.uom,
    }),
  });

  return unwrapEntity(await apiFetch(`/api/v2/stock-transfers/${transfer.id}`, token));
}

async function transitionTransfer(token, transfer) {
  await apiFetch(`/api/v2/stock-transfers/${transfer.id}/submit`, token, { method: "POST" });
  await apiFetch(`/api/v2/stock-transfers/${transfer.id}/approve`, token, { method: "POST" });
  await apiFetch(`/api/v2/stock-transfers/${transfer.id}/dispatch`, token, {
    method: "POST",
    body: JSON.stringify({
      vehicleNo: "SMOKE-11",
      driverName: "Batch 11 Runner",
    }),
  });

  const dispatchedTransfer = unwrapEntity(await apiFetch(`/api/v2/stock-transfers/${transfer.id}`, token));

  await apiFetch(`/api/v2/stock-transfers/${transfer.id}/receive`, token, {
    method: "POST",
    body: JSON.stringify({
      itemsReceived: (dispatchedTransfer.items || []).map((item) => ({ id: item.id, qty: TRANSFER_QTY })),
    }),
  });

  await apiFetch(`/api/v2/stock-transfers/${transfer.id}/complete`, token, { method: "POST" });
  return unwrapEntity(await apiFetch(`/api/v2/stock-transfers/${transfer.id}`, token));
}

async function createIssue(token, userId, candidate) {
  const issue = unwrapEntity(await apiFetch("/api/v2/material-issues", token, {
    method: "POST",
    body: JSON.stringify({
      companyId: candidate.companyId,
      sectorId: candidate.destinationSectorId,
      departmentId: candidate.destinationSectorId,
      requestedBy: userId,
      createdBy: userId,
      issueDate: new Date().toISOString().slice(0, 10),
      issueType: "department_issue",
      remarks: "Batch 11 smoke issue",
    }),
  }));

  await apiFetch(`/api/v2/material-issues/${issue.id}/items`, token, {
    method: "POST",
    body: JSON.stringify({
      productId: candidate.productId,
      requestedQty: ISSUE_QTY,
      uom: candidate.uom,
    }),
  });

  return unwrapEntity(await apiFetch(`/api/v2/material-issues/${issue.id}`, token));
}

async function transitionIssue(token, issue) {
  await apiFetch(`/api/v2/material-issues/${issue.id}/submit`, token, { method: "POST" });
  const pendingIssue = unwrapEntity(await apiFetch(`/api/v2/material-issues/${issue.id}`, token));
  const approvedQtys = Object.fromEntries((pendingIssue.items || []).map((item) => [item.id, ISSUE_QTY]));

  await apiFetch(`/api/v2/material-issues/${issue.id}/approve`, token, {
    method: "POST",
    body: JSON.stringify({ approvedQtys }),
  });

  const approvedIssue = unwrapEntity(await apiFetch(`/api/v2/material-issues/${issue.id}`, token));

  await apiFetch(`/api/v2/material-issues/${issue.id}/issue`, token, {
    method: "POST",
    body: JSON.stringify({
      issuedItems: (approvedIssue.items || []).map((item) => ({ id: item.id, qty: ISSUE_QTY })),
    }),
  });

  await apiFetch(`/api/v2/material-issues/${issue.id}/complete`, token, { method: "POST" });
  return unwrapEntity(await apiFetch(`/api/v2/material-issues/${issue.id}`, token));
}

async function createReturn(token, userId, candidate, issue) {
  const materialReturn = unwrapEntity(await apiFetch("/api/v2/material-returns", token, {
    method: "POST",
    body: JSON.stringify({
      companyId: candidate.companyId,
      sectorId: candidate.destinationSectorId,
      issueId: issue.id,
      departmentId: issue.departmentId || candidate.destinationSectorId,
      returnedBy: userId,
      createdBy: userId,
      returnDate: new Date().toISOString().slice(0, 10),
      returnType: "excess_return",
      returnReason: "Batch 11 smoke return",
      remarks: "Batch 11 smoke return",
    }),
  }));

  const issueItem = (issue.items || [])[0];

  if (!issueItem?.id) {
    throw new Error("Material issue did not expose a usable item for the return smoke.");
  }

  await apiFetch(`/api/v2/material-returns/${materialReturn.id}/items`, token, {
    method: "POST",
    body: JSON.stringify({
      returnId: materialReturn.id,
      productId: candidate.productId,
      issueItemId: issueItem.id,
      returnedQty: RETURN_QTY,
      acceptedQty: 0,
      rejectedQty: 0,
      uom: candidate.uom,
      condition: "good",
      remarks: "Batch 11 smoke return item",
    }),
  });

  return unwrapEntity(await apiFetch(`/api/v2/material-returns/${materialReturn.id}`, token));
}

async function transitionReturn(token, materialReturn) {
  await apiFetch(`/api/v2/material-returns/${materialReturn.id}/submit`, token, { method: "POST" });
  const submittedReturn = unwrapEntity(await apiFetch(`/api/v2/material-returns/${materialReturn.id}`, token));

  await apiFetch(`/api/v2/material-returns/${materialReturn.id}/inspect`, token, {
    method: "POST",
    body: JSON.stringify({
      inspectionResults: (submittedReturn.items || []).map((item) => ({
        id: item.id,
        acceptedQty: RETURN_QTY,
        rejectedQty: 0,
        condition: "good",
      })),
    }),
  });

  await apiFetch(`/api/v2/material-returns/${materialReturn.id}/accept`, token, { method: "POST" });
  await apiFetch(`/api/v2/material-returns/${materialReturn.id}/complete`, token, { method: "POST" });
  return unwrapEntity(await apiFetch(`/api/v2/material-returns/${materialReturn.id}`, token));
}

async function main() {
  await prepareArtifacts();

  logStep(`Authenticating against ${BACKEND_URL}`);
  const session = await authenticate();

  if (!session?.user?.id) {
    throw new Error("Authenticated user did not include an id for Batch 11 smoke.");
  }

  logStep("Selecting a live stock candidate for transfer, issue, and return");
  const candidate = await findTransferCandidate(session.token);
  await writeArtifact("candidate.json", candidate);

  const sourceQtyBefore = await getAvailableQty(session.token, candidate.productId, candidate.sourceSectorId);
  const destinationQtyBefore = await getAvailableQty(session.token, candidate.productId, candidate.destinationSectorId);

  logStep("Creating and completing a stock transfer");
  const createdTransfer = await createTransfer(session.token, session.user.id, candidate);
  await writeArtifact("transfer-created.json", createdTransfer);
  const completedTransfer = await transitionTransfer(session.token, createdTransfer);
  await writeArtifact("transfer-completed.json", completedTransfer);

  if (completedTransfer?.status !== "completed") {
    throw new Error(`Expected completed transfer status, received ${completedTransfer?.status || "unknown"}.`);
  }

  const sourceQtyAfterTransfer = await getAvailableQty(session.token, candidate.productId, candidate.sourceSectorId);
  const destinationQtyAfterTransfer = await getAvailableQty(session.token, candidate.productId, candidate.destinationSectorId);

  if (sourceQtyAfterTransfer > sourceQtyBefore - TRANSFER_QTY + 0.0001) {
    throw new Error("Transfer smoke did not reduce the source available stock by the expected quantity.");
  }

  if (destinationQtyAfterTransfer < destinationQtyBefore + TRANSFER_QTY - 0.0001) {
    throw new Error("Transfer smoke did not increase the destination available stock by the expected quantity.");
  }

  logStep("Creating and completing a material issue from the transferred stock");
  const createdIssue = await createIssue(session.token, session.user.id, candidate);
  await writeArtifact("issue-created.json", createdIssue);
  const completedIssue = await transitionIssue(session.token, createdIssue);
  await writeArtifact("issue-completed.json", completedIssue);

  if (completedIssue?.status !== "completed") {
    throw new Error(`Expected completed issue status, received ${completedIssue?.status || "unknown"}.`);
  }

  const destinationQtyAfterIssue = await getAvailableQty(session.token, candidate.productId, candidate.destinationSectorId);

  if (destinationQtyAfterIssue > destinationQtyAfterTransfer - ISSUE_QTY + 0.0001) {
    throw new Error("Issue smoke did not reduce the destination available stock by the expected quantity.");
  }

  logStep("Creating and completing an internal material return for the issued item");
  const createdReturn = await createReturn(session.token, session.user.id, candidate, completedIssue);
  await writeArtifact("return-created.json", createdReturn);
  const completedReturn = await transitionReturn(session.token, createdReturn);
  await writeArtifact("return-completed.json", completedReturn);

  if (completedReturn?.status !== "completed") {
    throw new Error(`Expected completed return status, received ${completedReturn?.status || "unknown"}.`);
  }

  const destinationQtyAfterReturn = await getAvailableQty(session.token, candidate.productId, candidate.destinationSectorId);

  if (destinationQtyAfterReturn < destinationQtyAfterIssue + RETURN_QTY - 0.0001) {
    throw new Error("Return smoke did not restore the destination available stock by the accepted quantity.");
  }

  const summary = {
    status: "passed",
    backendUrl: BACKEND_URL,
    candidate,
    transfer: {
      id: completedTransfer.id,
      code: completedTransfer.transferNo,
      status: completedTransfer.status,
    },
    issue: {
      id: completedIssue.id,
      code: completedIssue.issueNo,
      status: completedIssue.status,
    },
    materialReturn: {
      id: completedReturn.id,
      code: completedReturn.returnNo,
      status: completedReturn.status,
    },
    stock: {
      sourceQtyBefore,
      sourceQtyAfterTransfer,
      destinationQtyBefore,
      destinationQtyAfterTransfer,
      destinationQtyAfterIssue,
      destinationQtyAfterReturn,
    },
  };

  await writeArtifact("summary.json", summary);
  logStep(`Batch 11 smoke passed. Artifacts written to ${ARTIFACT_DIR}`);
}

main().then(() => {
  process.exit(0);
}).catch(async (error) => {
  console.error(`[batch11-smoke] ${error.stack || error.message}`);

  try {
    await prepareArtifacts();
    await writeArtifact("failure.json", {
      status: "failed",
      message: error.message,
      stack: error.stack || null,
    });
  } catch (artifactError) {
    console.error(`[batch11-smoke] Failed to persist failure artifact: ${artifactError.message}`);
  }

  process.exitCode = 1;
});