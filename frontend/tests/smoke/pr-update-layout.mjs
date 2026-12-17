import { chromium } from "playwright";
import { createSmokeContext, unwrapCollection } from "./smoke-common.mjs";

/**
 * Headless UI capture for Purchase Requisition Update (planner) layout.
 *
 * Env (optional overrides — see smoke-common.mjs):
 *   PR_LAYOUT_FRONTEND_URL, PR_LAYOUT_BACKEND_URL
 *   PR_LAYOUT_EMAIL, PR_LAYOUT_PASSWORD, PR_LAYOUT_TOKEN
 *
 * Prerequisites: backend + frontend dev servers (defaults 127.0.0.1:8000 / :5173).
 */
const smoke = createSmokeContext({ batchKey: "pr-update-layout", envPrefix: "PR_LAYOUT" });

const EXTRA_PERMISSIONS = [
  "purchase_requisition.create",
  "purchase_requisition.read",
  "purchase_requisition.update",
];

async function findDraftRequisitionId(token) {
  const payload = await smoke.apiFetch(
    "/api/v2/purchase-requisitions?status=draft&limit=20",
    token,
  );
  const records = unwrapCollection(payload);
  const draft = records.find(
    (row) => String(row?.status || "").toLowerCase() === "draft" && row?.id,
  );
  if (!draft?.id) {
    throw new Error(
      "No draft purchase requisition found for pr-update-layout smoke. Create a draft PR first (batch05-flow.mjs).",
    );
  }
  return draft.id;
}

async function main() {
  await smoke.prepareArtifacts();
  smoke.logStep("Authenticating API");

  const session = await smoke.authenticateApi();
  await smoke.writeArtifact("session.json", {
    email: smoke.LOGIN_EMAIL,
    userId: session.user?.id,
  });

  const draftId = await findDraftRequisitionId(session.token);
  await smoke.writeArtifact("draft-requisition.json", { id: draftId });

  const browser = await chromium.launch({ headless: true });

  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

    await smoke.seedBrowserSession(page, session, { permissions: EXTRA_PERMISSIONS });

    const url = `${smoke.FRONTEND_URL}/purchase-requisition-update/${draftId}`;
    smoke.logStep(`Loading ${url}`);

    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 35000 });
    await page.locator("body").waitFor({ timeout: 15000 });

    await page.locator("text=Edit").first().waitFor({ timeout: 35000 });
    await page.locator("text=Product Request Information").first().waitFor({ timeout: 20000 });
    await page.locator("text=Processing Bucket").first().waitFor({ timeout: 20000 });
    await page.locator("text=Planner Settings").first().waitFor({ timeout: 20000 });
    await page.locator("text=Bucket Lines").first().waitFor({ timeout: 20000 });

    await smoke.screenshot(page, "purchase-requisition-update.png");

    await smoke.writeArtifact("summary.json", {
      runStamp: smoke.RUN_STAMP,
      url,
      draftId,
      artifactDir: smoke.ARTIFACT_DIR,
      status: "passed",
    });

    smoke.logStep(`Screenshot: ${smoke.ARTIFACT_DIR}/purchase-requisition-update.png`);
  } finally {
    await browser.close();
  }
}

main().catch(async (error) => {
  await smoke.prepareArtifacts().catch(() => {});
  await smoke
    .writeArtifact("failure.json", {
      runStamp: smoke.RUN_STAMP,
      message: error.message,
      stack: error.stack,
    })
    .catch(() => {});
  console.error(error);
  process.exitCode = 1;
});
