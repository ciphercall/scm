import { chromium } from "playwright";
import { createSmokeContext, unwrapCollection } from "./smoke-common.mjs";

const smoke = createSmokeContext({ batchKey: "batch01", envPrefix: "BATCH01" });

const FOUNDATION_PERMISSIONS = [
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
  smoke.logStep("Authenticating and loading Batch 01 foundation data");

  const session = await smoke.authenticateApi();
  await smoke.writeArtifact("session.json", { email: smoke.LOGIN_EMAIL, user: session.user });

  const [companiesPayload, sectorsPayload, vendorsPayload, productsPayload, approvalsPayload] = await Promise.all([
    smoke.apiFetch("/api/v2/companies?per_page=50", session.token),
    smoke.apiFetch("/api/v2/sectors?per_page=50", session.token),
    smoke.apiFetch("/api/v2/vendors?limit=50", session.token),
    smoke.apiFetch("/api/v2/products?limit=50", session.token),
    smoke.apiFetch("/api/v2/approvals/pending", session.token),
  ]);

  const foundationSummary = {
    companyCount: unwrapCollection(companiesPayload).length,
    sectorCount: unwrapCollection(sectorsPayload).length,
    vendorCount: unwrapCollection(vendorsPayload).length,
    productCount: unwrapCollection(productsPayload).length,
    pendingApprovals: unwrapCollection(approvalsPayload).length,
  };

  await smoke.writeArtifact("foundation-summary.json", foundationSummary);

  const browser = await chromium.launch({ headless: true });

  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1200 } });
    await smoke.seedBrowserSession(page, session, { permissions: FOUNDATION_PERMISSIONS });

    const uiChecks = [];
    uiChecks.push(await openAndAssert(page, {
      url: `${smoke.FRONTEND_URL}/scm-dashboard`,
      text: "Supply Chain Dashboard",
      screenshot: "scm-dashboard.png",
    }, smoke.CAPTURE_UI));
    await page.locator("text=Product Requests").first().waitFor({ timeout: 15000 });
    await page.locator("text=Requisitions").first().waitFor({ timeout: 15000 });
    await page.locator("text=RFQs").first().waitFor({ timeout: 15000 });
    await page.locator("text=Quotations").first().waitFor({ timeout: 15000 });
    await page.locator("text=Purchase Orders").first().waitFor({ timeout: 15000 });

    uiChecks.push(await openAndAssert(page, {
      url: `${smoke.FRONTEND_URL}/product-requests`,
      text: "Product Requests",
      screenshot: "product-requests.png",
    }, smoke.CAPTURE_UI));

    uiChecks.push(await openAndAssert(page, {
      url: `${smoke.FRONTEND_URL}/purchase-requisitions`,
      text: "Purchase Requisitions",
      screenshot: "purchase-requisitions.png",
    }, smoke.CAPTURE_UI));

    uiChecks.push(await openAndAssert(page, {
      url: `${smoke.FRONTEND_URL}/rfqs`,
      text: "Request for Quotation (RFQ)",
      screenshot: "rfqs.png",
    }, smoke.CAPTURE_UI));

    uiChecks.push(await openAndAssert(page, {
      url: `${smoke.FRONTEND_URL}/purchase-orders`,
      text: "Purchase Orders",
      screenshot: "purchase-orders.png",
    }, smoke.CAPTURE_UI));

    const summary = {
      runStamp: smoke.RUN_STAMP,
      foundationSummary,
      uiChecks,
    };

    await smoke.writeArtifact("summary.json", summary);
    smoke.logStep(`Batch 01 smoke completed: ${JSON.stringify(summary)}`);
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