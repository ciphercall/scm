import { chromium } from "playwright";
import { createSmokeContext, unwrapCollection } from "./smoke-common.mjs";

const smoke = createSmokeContext({ batchKey: "batch03", envPrefix: "BATCH03" });
const MASTER_DATA_PERMISSIONS = ["vendor.read", "product.read", "sector.read"];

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
  smoke.logStep("Authenticating and loading Batch 03 master data");

  const session = await smoke.authenticateApi();
  await smoke.writeArtifact("session.json", { email: smoke.LOGIN_EMAIL, user: session.user });

  const [vendorsPayload, productsPayload, sectorsPayload] = await Promise.all([
    smoke.apiFetch("/api/v2/vendors?limit=50", session.token),
    smoke.apiFetch("/api/v2/products?limit=50", session.token),
    smoke.apiFetch("/api/v2/sectors?per_page=50", session.token),
  ]);

  const vendors = unwrapCollection(vendorsPayload);
  const products = unwrapCollection(productsPayload);
  const sectors = unwrapCollection(sectorsPayload);

  if (!vendors.length) {
    throw new Error("No vendors are available for Batch 03 smoke.");
  }

  if (!products.length) {
    throw new Error("No products are available for Batch 03 smoke.");
  }

  if (!sectors.length) {
    throw new Error("No sectors are available for Batch 03 smoke.");
  }

  const firstVendor = vendors[0];
  const firstProduct = products[0];
  const firstSector = sectors[0];

  const masterDataSummary = {
    vendorCount: vendors.length,
    productCount: products.length,
    sectorCount: sectors.length,
    vendorName: firstVendor.display_name || firstVendor.legal_name || firstVendor.name || String(firstVendor.id),
    productName: firstProduct.productName || firstProduct.name || String(firstProduct.id),
    sectorName: firstSector.name || firstSector.salesPointName || String(firstSector.id),
    productFieldPresence: {
      reorderLevel: Object.prototype.hasOwnProperty.call(firstProduct, "reorderLevel"),
      safetyStock: Object.prototype.hasOwnProperty.call(firstProduct, "safetyStock"),
      leadTimeDays: Object.prototype.hasOwnProperty.call(firstProduct, "leadTimeDays"),
      qcRequired: Object.prototype.hasOwnProperty.call(firstProduct, "qcRequired"),
      hasWarranty: Object.prototype.hasOwnProperty.call(firstProduct, "hasWarranty"),
    },
  };

  await smoke.writeArtifact("master-data-summary.json", masterDataSummary);

  const browser = await chromium.launch({ headless: true });

  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1200 } });
    await smoke.seedBrowserSession(page, session, { permissions: MASTER_DATA_PERMISSIONS });

    const uiChecks = [];
    uiChecks.push(await openAndAssert(page, {
      url: `${smoke.FRONTEND_URL}/vendors`,
      text: "Vendor Management",
      screenshot: "vendors.png",
    }, smoke.CAPTURE_UI));

    uiChecks.push(await openAndAssert(page, {
      url: `${smoke.FRONTEND_URL}/products-index`,
      text: "P Id & Name",
      screenshot: "products-index.png",
    }, smoke.CAPTURE_UI));

    uiChecks.push(await openAndAssert(page, {
      url: `${smoke.FRONTEND_URL}/sectors`,
      text: "Sec Name",
      screenshot: "sectors.png",
    }, smoke.CAPTURE_UI));

    const summary = {
      runStamp: smoke.RUN_STAMP,
      masterDataSummary,
      uiChecks,
    };

    await smoke.writeArtifact("summary.json", summary);
    smoke.logStep(`Batch 03 smoke completed: ${JSON.stringify(summary)}`);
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