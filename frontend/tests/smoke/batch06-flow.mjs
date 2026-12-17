import { chromium } from "playwright";
import { addDays, createSmokeContext, toNumber, unwrapCollection, unwrapEntity } from "./smoke-common.mjs";

const smoke = createSmokeContext({ batchKey: "batch06", envPrefix: "BATCH06" });
const SOURCING_VIEW_PERMISSIONS = ["rfq.read", "quotation.read"];

function getUnitName(product = {}) {
  if (typeof product?.unit?.name === "string" && product.unit.name.trim()) {
    return product.unit.name;
  }

  if (typeof product?.unitName === "string" && product.unitName.trim()) {
    return product.unitName;
  }

  if (typeof product?.unit === "string" && product.unit.trim()) {
    return product.unit;
  }

  return "pcs";
}

function getUnitPrice(product = {}) {
  return toNumber(product?.basePrice || product?.averagePurchasePrice || product?.lastPurchasePrice, 10);
}

async function fetchCollection(token, apiPath, label) {
  const payload = await smoke.apiFetch(apiPath, token);
  const records = unwrapCollection(payload);

  if (!records.length) {
    throw new Error(`No ${label} records are available for Batch 06 smoke.`);
  }

  return records;
}

async function findCandidate(token, user) {
  const [companies, sectors, products, vendors] = await Promise.all([
    fetchCollection(token, "/api/v2/companies?per_page=50", "company"),
    fetchCollection(token, "/api/v2/sectors?per_page=50", "sector"),
    fetchCollection(token, "/api/v2/products?limit=100", "product"),
    fetchCollection(token, "/api/v2/vendors?limit=100", "vendor"),
  ]);

  const company = companies.find((entry) => Number(entry.id) === Number(user?.companyId)) || companies[0];
  const sector = sectors.find((entry) => Number(entry.companyId || entry.company_id) === Number(company.id)) || sectors[0];
  const scopedProducts = products.filter((entry) => Number(entry.companyId || entry.company?.id || company.id) === Number(company.id));
  const scopedVendors = vendors.filter((entry) => Number(entry.company_id || entry.companyId || company.id) === Number(company.id));
  const usableVendors = scopedVendors.length >= 2 ? scopedVendors.slice(0, 2) : vendors.slice(0, 2);

  if (usableVendors.length < 2) {
    throw new Error("Batch 06 smoke requires at least two vendors.");
  }

  return {
    companyId: company.id,
    sectorId: sector.id,
    products: (scopedProducts.length ? scopedProducts : products).slice(0, 1),
    vendors: usableVendors,
  };
}

async function createApprovedRequisition(token, candidate) {
  const requisition = unwrapEntity(await smoke.apiFetch("/api/v2/purchase-requisitions", token, {
    method: "POST",
    body: JSON.stringify({
      companyId: candidate.companyId,
      sectorId: candidate.sectorId,
      prType: "standard",
      priority: "medium",
      prDate: new Date().toISOString().slice(0, 10),
      requiredDate: addDays(7),
      title: "Batch 06 source requisition",
      justification: "Batch 06 requisition for RFQ flow",
      items: candidate.products.map((product) => ({
        productId: product.id,
        quantity: 10,
        orderedQty: 0,
        uom: getUnitName(product),
        estimatedPrice: getUnitPrice(product),
        taxRate: 0,
        specifications: "Batch 06 RFQ source item",
        remarks: "Batch 06 RFQ source item",
        status: "pending",
      })),
    }),
  }));

  await smoke.apiFetch(`/api/v2/purchase-requisitions/${requisition.id}/submit`, token, {
    method: "POST",
    body: JSON.stringify({ comments: "Batch 06 submit" }),
  });
  await smoke.apiFetch(`/api/v2/purchase-requisitions/${requisition.id}/approve`, token, {
    method: "POST",
    body: JSON.stringify({ comments: "Batch 06 approve" }),
  });

  return unwrapEntity(await smoke.apiFetch(`/api/v2/purchase-requisitions/${requisition.id}`, token));
}

async function createRfq(token, requisition, candidate) {
  const item = requisition.items?.[0];
  return unwrapEntity(await smoke.apiFetch("/api/v2/rfq/from-pr", token, {
    method: "POST",
    body: JSON.stringify({
      prId: requisition.id,
      companyId: candidate.companyId,
      sectorId: candidate.sectorId,
      title: `Batch 06 RFQ ${Date.now()}`,
      description: "Batch 06 smoke RFQ",
      issueDate: new Date().toISOString().slice(0, 10),
      dueDate: addDays(3),
      validityDate: addDays(10),
      currency: "BDT",
      deliveryTerms: ["Batch 06 delivery term"],
      paymentTerms: ["Batch 06 payment term"],
      instructions: "Batch 06 RFQ instructions",
      vendorIds: candidate.vendors.map((vendor) => vendor.id),
      items: [
        {
          productId: item.productId,
          prItemId: item.id,
          quantity: item.quantity,
          uom: item.uom,
          estimatedPrice: item.estimatedPrice,
          specifications: item.specifications || "Batch 06 RFQ spec",
          remarks: "Batch 06 RFQ item",
        },
      ],
    }),
  }));
}

async function createQuotation(token, rfq, rfqItem, vendor, payload) {
  return unwrapEntity(await smoke.apiFetch("/api/v2/quotations", token, {
    method: "POST",
    body: JSON.stringify({
      rfqId: rfq.id,
      vendorId: vendor.id,
      quotationDate: new Date().toISOString().slice(0, 10),
      validUntil: addDays(10),
      deliveryDays: payload.deliveryDays,
      currency: "BDT",
      paymentTerms: "Net 30",
      paymentTermDays: 30,
      deliveryTerms: "Batch 06 smoke delivery",
      remarks: payload.remarks,
      items: [
        {
          rfqItemId: rfqItem.id,
          productId: rfqItem.productId || rfqItem.product?.id,
          quantity: rfqItem.quantity || 10,
          uom: rfqItem.uom || "EA",
          unitPrice: payload.unitPrice,
          taxRate: 0,
          discount: 0,
          leadTimeDays: payload.deliveryDays,
          specifications: "Batch 06 quotation line",
          remarks: payload.remarks,
        },
      ],
    }),
  }));
}

async function getQuotation(token, id) {
  return unwrapEntity(await smoke.apiFetch(`/api/v2/quotations/${id}`, token));
}

async function openAndAssert(page, target) {
  await page.goto(target.url, { waitUntil: "domcontentloaded", timeout: 25000 });
  await page.locator("body").waitFor({ timeout: 15000 });
  await page.locator(`text=${target.text}`).first().waitFor({ timeout: 30000 });

  if (smoke.CAPTURE_UI) {
    await smoke.screenshot(page, target.screenshot);
  }
}

async function main() {
  await smoke.prepareArtifacts();
  smoke.logStep("Authenticating and seeding the Batch 06 sourcing chain");

  const session = await smoke.authenticateApi();
  smoke.logStep("Selecting company, product, and vendor candidates");
  const candidate = await findCandidate(session.token, session.user);
  smoke.logStep("Creating approved source requisition");
  const requisition = await createApprovedRequisition(session.token, candidate);
  smoke.logStep(`Creating RFQ from requisition ${requisition.id}`);
  const rfq = await createRfq(session.token, requisition, candidate);
  smoke.logStep(`Sending RFQ ${rfq.id}`);
  await smoke.apiFetch(`/api/v2/rfq/${rfq.id}/send`, session.token, { method: "POST" });

  smoke.logStep(`Loading RFQ detail ${rfq.id}`);
  const rfqDetail = unwrapEntity(await smoke.apiFetch(`/api/v2/rfq/${rfq.id}`, session.token));
  const rfqItem = rfqDetail.items?.[0];

  if (!rfqItem?.id) {
    throw new Error("Batch 06 RFQ did not return an item for quotation creation.");
  }

  smoke.logStep(`Creating preferred quotation for RFQ ${rfq.id}`);
  const preferredQuotation = await createQuotation(session.token, rfq, rfqItem, candidate.vendors[0], {
    unitPrice: 10,
    deliveryDays: 3,
    remarks: "Batch 06 preferred quotation",
  });
  smoke.logStep(`Submitting preferred quotation ${preferredQuotation.id}`);
  await smoke.apiFetch(`/api/v2/quotations/${preferredQuotation.id}/submit`, session.token, { method: "POST" });

  smoke.logStep(`Creating alternate quotation for RFQ ${rfq.id}`);
  const alternateQuotation = await createQuotation(session.token, rfq, rfqItem, candidate.vendors[1], {
    unitPrice: 13,
    deliveryDays: 7,
    remarks: "Batch 06 alternate quotation",
  });
  smoke.logStep(`Submitting alternate quotation ${alternateQuotation.id}`);
  await smoke.apiFetch(`/api/v2/quotations/${alternateQuotation.id}/submit`, session.token, { method: "POST" });

  smoke.logStep(`Comparing quotations for RFQ ${rfq.id}`);
  const comparison = unwrapCollection(await smoke.apiFetch(`/api/v2/rfq/${rfq.id}/compare`, session.token));
  if (comparison.length < 2) {
    throw new Error("Batch 06 comparison did not return both quotation rows.");
  }

  smoke.logStep(`Selecting preferred quotation ${preferredQuotation.id}`);
  await smoke.apiFetch(`/api/v2/quotations/${preferredQuotation.id}/select`, session.token, { method: "POST" });
  smoke.logStep(`Rejecting alternate quotation ${alternateQuotation.id}`);
  await smoke.apiFetch(`/api/v2/quotations/${alternateQuotation.id}/reject`, session.token, {
    method: "POST",
    body: JSON.stringify({ reason: "Batch 06 smoke reject alternate quotation" }),
  });

  smoke.logStep("Reloading quotation statuses");
  const selectedQuotation = await getQuotation(session.token, preferredQuotation.id);
  const rejectedQuotation = await getQuotation(session.token, alternateQuotation.id);

  const browser = await chromium.launch({ headless: true });

  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1200 } });
    await smoke.seedBrowserSession(page, session, { permissions: SOURCING_VIEW_PERMISSIONS });

    smoke.logStep("Opening RFQ index UI");
    await openAndAssert(page, {
      url: `${smoke.FRONTEND_URL}/rfqs`,
      text: "Request for Quotation (RFQ)",
      screenshot: "rfq-index.png",
    });

    smoke.logStep("Opening RFQ detail UI");
    await openAndAssert(page, {
      url: `${smoke.FRONTEND_URL}/rfq-details/${rfq.id}`,
      text: rfqDetail.rfqNo || rfqDetail.code || rfq.code,
      screenshot: "rfq-details.png",
    });

    smoke.logStep("Opening quotation comparison UI");
    await openAndAssert(page, {
      url: `${smoke.FRONTEND_URL}/quotation-compare/${rfq.id}`,
      text: "Compare Quotations",
      screenshot: "quotation-compare.png",
    });

    smoke.logStep("Opening selected quotation detail UI");
    await openAndAssert(page, {
      url: `${smoke.FRONTEND_URL}/quotation-details/${selectedQuotation.id}`,
      text: selectedQuotation.quotationNo || selectedQuotation.code,
      screenshot: "quotation-details.png",
    });
  } finally {
    await browser.close();
  }

  const preferredComparison = comparison.find((entry) => Number(entry.vendorId) === Number(candidate.vendors[0].id));
  const alternateComparison = comparison.find((entry) => Number(entry.vendorId) === Number(candidate.vendors[1].id));

  const summary = {
    runStamp: smoke.RUN_STAMP,
    requisitionId: requisition.id,
    rfqId: rfq.id,
    preferredQuotationId: selectedQuotation.id,
    preferredStatus: selectedQuotation.status,
    preferredRank: preferredComparison?.rank || null,
    alternateQuotationId: rejectedQuotation.id,
    alternateStatus: rejectedQuotation.status,
    alternateRank: alternateComparison?.rank || null,
    comparisonCount: comparison.length,
  };

  if (summary.preferredStatus !== "selected") {
    throw new Error(`Expected selected quotation status, received ${summary.preferredStatus || "null"}.`);
  }

  if (summary.alternateStatus !== "rejected") {
    throw new Error(`Expected rejected quotation status, received ${summary.alternateStatus || "null"}.`);
  }

  await smoke.writeArtifact("summary.json", summary);
  smoke.logStep(`Batch 06 smoke completed: ${JSON.stringify(summary)}`);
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