import { chromium } from "playwright";
import { createSmokeContext } from "./smoke-common.mjs";

/**
 * Headless UI capture for Purchase Requisition Create (planner) layout.
 *
 * Env (optional overrides — see smoke-common.mjs):
 *   PR_LAYOUT_FRONTEND_URL, PR_LAYOUT_BACKEND_URL
 *   PR_LAYOUT_EMAIL, PR_LAYOUT_PASSWORD, PR_LAYOUT_TOKEN
 *   PR_LAYOUT_CAPTURE_UI=1 to mirror batch smoke screenshot toggles (screenshots always run here)
 *
 * Prerequisites: backend + frontend dev servers (defaults 127.0.0.1:8000 / :5173).
 */
const smoke = createSmokeContext({ batchKey: "pr-create-layout", envPrefix: "PR_LAYOUT" });

const EXTRA_PERMISSIONS = [
  "purchase_requisition.create",
  "purchase_requisition.read",
];

async function main() {
  await smoke.prepareArtifacts();
  smoke.logStep("Authenticating API");

  const session = await smoke.authenticateApi();
  await smoke.writeArtifact("session.json", { email: smoke.LOGIN_EMAIL, userId: session.user?.id });

  const browser = await chromium.launch({ headless: true });

  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

    await smoke.seedBrowserSession(page, session, { permissions: EXTRA_PERMISSIONS });

    const url = `${smoke.FRONTEND_URL}/purchase-requisition-create`;
    smoke.logStep(`Loading ${url}`);

    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 35000 });
    await page.locator("body").waitFor({ timeout: 15000 });

    await page.locator("text=Create Purchase Requisitions").first().waitFor({ timeout: 35000 });
    await page.locator("text=Product Request Information").first().waitFor({ timeout: 20000 });

    const productRequestSection = page
      .locator("section")
      .filter({ hasText: "Product Request Information" })
      .first();
    await productRequestSection
      .getByRole("button", { name: "Product Requests" })
      .waitFor({ timeout: 10000 });
    await productRequestSection
      .getByRole("button", { name: "Direct Requisition" })
      .waitFor({ timeout: 10000 });
    await productRequestSection
      .getByRole("columnheader", { name: "Sector stocks" })
      .waitFor({ timeout: 15000 });
    const planQtyInGrid = productRequestSection.getByRole("columnheader", {
      name: "Plan qty",
    });
    if ((await planQtyInGrid.count()) > 0) {
      throw new Error('Product request grid still shows "Plan qty" column');
    }
    await productRequestSection
      .getByRole("button", { name: "Reload product request grid" })
      .waitFor({ timeout: 10000 });
    await productRequestSection
      .getByText("Show inactive", { exact: true })
      .waitFor({ timeout: 10000 });

    await productRequestSection
      .getByRole("button", { name: "Direct Requisition" })
      .waitFor({ timeout: 10000 });
    await productRequestSection
      .getByRole("button", { name: "Product Requests" })
      .waitFor({ timeout: 10000 });

    await productRequestSection
      .getByRole("button", { name: "Direct Requisition" })
      .click();
    await productRequestSection
      .getByText("Direct product filters", { exact: true })
      .waitFor({ timeout: 10000 });
    await productRequestSection.getByText("Sector", { exact: true }).first().waitFor({
      timeout: 10000,
    });
    await productRequestSection
      .getByText("Child category", { exact: true })
      .first()
      .waitFor({ timeout: 10000 });
    await productRequestSection
      .getByText("Show low stock", { exact: true })
      .waitFor({ timeout: 10000 });
    await productRequestSection
      .getByText("Show out of stock", { exact: true })
      .waitFor({ timeout: 10000 });
    await productRequestSection
      .getByRole("button", { name: "Reload direct product grid" })
      .waitFor({ timeout: 10000 });

    const bucketSection = page
      .locator("section")
      .filter({ hasText: "Processing Bucket" })
      .first();
    await bucketSection
      .getByRole("columnheader", { name: "Note" })
      .waitFor({ timeout: 10000 });
    await bucketSection
      .getByRole("columnheader", { name: "Unit" })
      .waitFor({ timeout: 10000 });

    await smoke.screenshot(page, "purchase-requisition-create.png");

    await smoke.writeArtifact("summary.json", {
      runStamp: smoke.RUN_STAMP,
      url,
      artifactDir: smoke.ARTIFACT_DIR,
      layoutAssertions: {
        sectorStocksColumn: true,
        planQtyAbsent: true,
        gridReloadButton: true,
        showInactiveToggle: true,
        directRequisitionTab: true,
        directFilterControls: true,
        bucketNoteColumn: true,
        bucketUnitColumn: true,
      },
      status: "passed",
    });

    smoke.logStep(`Screenshot: ${smoke.ARTIFACT_DIR}/purchase-requisition-create.png`);
  } finally {
    await browser.close();
  }
}

main().catch(async (error) => {
  await smoke.prepareArtifacts().catch(() => {});
  await smoke.writeArtifact("failure.json", {
    runStamp: smoke.RUN_STAMP,
    message: error.message,
    stack: error.stack,
  }).catch(() => {});
  console.error(error);
  process.exitCode = 1;
});
