import { chromium } from "playwright";
import { createSmokeContext } from "./smoke-common.mjs";

const smoke = createSmokeContext({ batchKey: "batch02", envPrefix: "BATCH02" });

const FULL_PERMISSIONS = [
  "approval.view_pending",
  "approval.process",
  "scm_dashboard.read",
  "product_request.read",
  "purchase_requisition.read",
  "rfq.read",
  "quotation.read",
  "purchase_order.read",
];

async function openAndAssert(page, target, captureUi) {
  await page.goto(target.url, { waitUntil: "domcontentloaded", timeout: 25000 });
  await page.locator("body").waitFor({ timeout: 15000 });
  await page.locator(`text=${target.text}`).first().waitFor({ timeout: 30000 });

  if (captureUi) {
    await smoke.screenshot(page, target.screenshot);
  }

  return {
    url: target.url,
    text: target.text,
    status: "passed",
  };
}

async function main() {
  await smoke.prepareArtifacts();
  smoke.logStep("Authenticating for Batch 02 access and workflow checks");

  const session = await smoke.authenticateApi();
  await smoke.writeArtifact("session.json", { email: smoke.LOGIN_EMAIL, user: session.user });

  const browser = await chromium.launch({ headless: true });

  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1200 } });

    await smoke.seedBrowserSession(page, session, { permissions: FULL_PERMISSIONS });
    const fullAccessChecks = [];

    fullAccessChecks.push(await openAndAssert(page, {
      url: `${smoke.FRONTEND_URL}/scm-approvals`,
      text: "Approval Inbox",
      screenshot: "approval-inbox.png",
    }, smoke.CAPTURE_UI));

    fullAccessChecks.push(await openAndAssert(page, {
      url: `${smoke.FRONTEND_URL}/scm-dashboard`,
      text: "Supply Chain Dashboard",
      screenshot: "dashboard-allowed.png",
    }, smoke.CAPTURE_UI));

    fullAccessChecks.push(await openAndAssert(page, {
      url: `${smoke.FRONTEND_URL}/rfqs`,
      text: "Request for Quotation (RFQ)",
      screenshot: "rfqs-allowed.png",
    }, smoke.CAPTURE_UI));

    await smoke.seedBrowserSession(page, session, { permissions: [], replacePermissions: true });
    const restrictedChecks = [];

    restrictedChecks.push(await openAndAssert(page, {
      url: `${smoke.FRONTEND_URL}/scm-dashboard`,
      text: "SCM dashboard access required",
      screenshot: "dashboard-denied.png",
    }, smoke.CAPTURE_UI));

    restrictedChecks.push(await openAndAssert(page, {
      url: `${smoke.FRONTEND_URL}/scm-approvals`,
      text: "Approval inbox access required",
      screenshot: "approval-inbox-denied.png",
    }, smoke.CAPTURE_UI));

    restrictedChecks.push(await openAndAssert(page, {
      url: `${smoke.FRONTEND_URL}/product-requests`,
      text: "Product request access required",
      screenshot: "product-requests-denied.png",
    }, smoke.CAPTURE_UI));

    restrictedChecks.push(await openAndAssert(page, {
      url: `${smoke.FRONTEND_URL}/purchase-requisitions`,
      text: "Purchase requisition access required",
      screenshot: "purchase-requisitions-denied.png",
    }, smoke.CAPTURE_UI));

    restrictedChecks.push(await openAndAssert(page, {
      url: `${smoke.FRONTEND_URL}/rfqs`,
      text: "RFQ access required",
      screenshot: "rfqs-denied.png",
    }, smoke.CAPTURE_UI));

    restrictedChecks.push(await openAndAssert(page, {
      url: `${smoke.FRONTEND_URL}/quotations`,
      text: "Quotation access required",
      screenshot: "quotations-denied.png",
    }, smoke.CAPTURE_UI));

    restrictedChecks.push(await openAndAssert(page, {
      url: `${smoke.FRONTEND_URL}/purchase-orders`,
      text: "Purchase order access required",
      screenshot: "purchase-orders-denied.png",
    }, smoke.CAPTURE_UI));

    const summary = {
      runStamp: smoke.RUN_STAMP,
      fullAccessChecks,
      restrictedChecks,
    };

    await smoke.writeArtifact("summary.json", summary);
    smoke.logStep(`Batch 02 smoke completed: ${JSON.stringify(summary)}`);
  } finally {
    await browser.close();
  }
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