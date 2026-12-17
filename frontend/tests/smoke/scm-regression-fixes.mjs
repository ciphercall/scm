import fs from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const FRONTEND_URL = process.env.SCM_REGRESSION_FRONTEND_URL || "http://127.0.0.1:5173";
const BACKEND_URL = process.env.SCM_REGRESSION_BACKEND_URL || "http://127.0.0.1:8000";
const LOGIN_EMAIL = process.env.SCM_REGRESSION_EMAIL || "admin@demo.local";
const LOGIN_PASSWORD = process.env.SCM_REGRESSION_PASSWORD || "password";
const RUN_STAMP = new Date().toISOString().replace(/[TZ:.]/g, "-").replace(/-$/, "");
const ARTIFACT_ROOT = path.resolve("tests", "artifacts", "scm-regression");
const ARTIFACT_DIR = path.join(ARTIFACT_ROOT, RUN_STAMP);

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

  return [];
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
    throw new Error("Regression smoke login did not return a token.");
  }

  const currentUser = await apiFetch("/api/v2/get-my-info", loginPayload.token);

  return {
    token: loginPayload.token,
    user: currentUser?.user || currentUser,
  };
}

async function seedBrowserSession(page, session) {
  await page.goto(FRONTEND_URL, { waitUntil: "domcontentloaded" });
  await page.evaluate(({ token, user }) => {
    const now = String(Date.now());
    localStorage.setItem("token", token);
    localStorage.setItem("loginTime", now);
    localStorage.setItem("lastActivityTime", now);
    localStorage.setItem("user", JSON.stringify(user || null));
  }, {
    token: session.token,
    user: session.user,
  });
}

async function open(page, urlPath) {
  await page.goto(`${FRONTEND_URL}${urlPath}`, { waitUntil: "domcontentloaded" });
  await page.locator("body").waitFor({ timeout: 15000 });
}

async function main() {
  await prepareArtifacts();

  const session = await authenticate();
  const products = unwrapCollection(await apiFetch("/api/v2/products?limit=20", session.token));
  const grns = unwrapCollection(await apiFetch("/api/v2/grn?per_page=20", session.token));
  const product = products[0] || null;
  const grn = grns[0] || null;

  if (!product?.id) {
    throw new Error("No product is available for the regression probe.");
  }

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1200 } });

  try {
    await seedBrowserSession(page, session);

    await open(page, "/products-index");
    await page.locator("text=P Id & Name").first().waitFor({ timeout: 30000 });
    const productImage = page.locator('img[alt="Product"]').first();
    const productIndexSummary = {
      imageSrc: await productImage.getAttribute("src"),
    };
    await screenshot(page, "01-products-index.png");

    await open(page, "/companies");
    await page.locator("text=Name Eng").first().waitFor({ timeout: 30000 });
    const companyImage = page.locator('img[alt="Company"]').first();
    const companyIndexSummary = {
      imageSrc: await companyImage.getAttribute("src"),
    };
    await screenshot(page, "02-companies.png");

    await open(page, `/update-product/${product.id}`);
    await page.locator("text=Update Product").first().waitFor({ timeout: 30000 });
    await page.waitForTimeout(1500);
    const productUpdateSummary = {
      requiredCount: await page.evaluate(() => document.querySelectorAll("[required]").length),
      hasCompanyLabel: await page.locator("text=Company").first().isVisible(),
      hasUnitLabel: await page.locator("text=Unit").first().isVisible(),
      hasBrandLabel: await page.locator("text=Brand Name").first().isVisible(),
    };
    await screenshot(page, "03-product-update.png");

    let supplierInvoiceCreate = null;

    if (grn?.id) {
      await open(page, `/supplier-invoice-create?grnId=${grn.id}`);
      await page.waitForTimeout(3000);
      const bodyText = await page.locator("body").innerText();
      supplierInvoiceCreate = {
        loaded: bodyText.includes("Create Supplier Invoice") || bodyText.includes("Goods Receive Note *"),
        hasGrnContext: bodyText.includes("Goods Receive Note") || bodyText.includes("Header ownership fields are locked to the selected GRN"),
        hasRuntimeErrorText: bodyText.includes("ReferenceError") || bodyText.includes("Something went wrong"),
      };
      await screenshot(page, "04-supplier-invoice-create.png");
    }

    const result = {
      status: "passed",
      frontendUrl: FRONTEND_URL,
      backendUrl: BACKEND_URL,
      productId: product.id,
      grnId: grn?.id || null,
      productIndex: productIndexSummary,
      companyIndex: companyIndexSummary,
      productUpdate: productUpdateSummary,
      supplierInvoiceCreate,
      artifacts: ARTIFACT_DIR,
    };

    await writeArtifact("result.json", result);
  } catch (error) {
    await writeArtifact("failure.json", {
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : null,
    });
    throw error;
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack || error.message : String(error));
  process.exitCode = 1;
});