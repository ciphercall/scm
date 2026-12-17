import { chromium } from "playwright";
import { addDays, createSmokeContext, toNumber, unwrapCollection, unwrapEntity } from "./smoke-common.mjs";

const smoke = createSmokeContext({ batchKey: "batch07", envPrefix: "BATCH07" });
const PURCHASE_ORDER_PERMISSIONS = ["purchase_order.read"];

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
    throw new Error(`No ${label} records are available for Batch 07 smoke.`);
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
    throw new Error("Batch 07 smoke requires at least two vendors.");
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
      title: "Batch 07 source requisition",
      justification: "Batch 07 requisition for PO flow",
      items: candidate.products.map((product) => ({
        productId: product.id,
        quantity: 10,
        orderedQty: 0,
        uom: getUnitName(product),
        estimatedPrice: getUnitPrice(product),
        taxRate: 0,
        specifications: "Batch 07 PO source item",
        remarks: "Batch 07 PO source item",
        status: "pending",
      })),
    }),
  }));

  await smoke.apiFetch(`/api/v2/purchase-requisitions/${requisition.id}/submit`, token, {
    method: "POST",
    body: JSON.stringify({ comments: "Batch 07 submit" }),
  });
  await smoke.apiFetch(`/api/v2/purchase-requisitions/${requisition.id}/approve`, token, {
    method: "POST",
    body: JSON.stringify({ comments: "Batch 07 approve" }),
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
      title: `Batch 07 RFQ ${Date.now()}`,
      description: "Batch 07 smoke RFQ",
      issueDate: new Date().toISOString().slice(0, 10),
      dueDate: addDays(3),
      validityDate: addDays(10),
      currency: "BDT",
      deliveryTerms: ["Batch 07 delivery term"],
      paymentTerms: ["Batch 07 payment term"],
      instructions: "Batch 07 RFQ instructions",
      vendorIds: candidate.vendors.map((vendor) => vendor.id),
      items: [
        {
          productId: item.productId,
          prItemId: item.id,
          quantity: item.quantity,
          uom: item.uom,
          estimatedPrice: item.estimatedPrice,
          specifications: item.specifications || "Batch 07 RFQ spec",
          remarks: "Batch 07 RFQ item",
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
      deliveryTerms: "Batch 07 smoke delivery",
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
          specifications: "Batch 07 quotation line",
          remarks: payload.remarks,
        },
      ],
    }),
  }));
}

async function getQuotation(token, id) {
  return unwrapEntity(await smoke.apiFetch(`/api/v2/quotations/${id}`, token));
}

async function getPurchaseOrder(token, id) {
  return unwrapEntity(await smoke.apiFetch(`/api/v2/purchase-orders/${id}`, token));
}

async function openAndAssert(page, target) {
  await page.goto(target.url, { waitUntil: "domcontentloaded", timeout: 25000 });
  await page.locator("body").waitFor({ timeout: 15000 });
  await page.locator(`text=${target.text}`).first().waitFor({ timeout: 30000 });

  if (smoke.CAPTURE_UI) {
    await smoke.screenshot(page, target.screenshot);
  }
}

function resolvePoCompanyLabel(po = {}) {
  return (
    po.company?.nameEn ||
    po.company?.nameBn ||
    po.company?.name ||
    null
  );
}

function resolvePoVendorLabel(po = {}) {
  return (
    po.vendor?.display_name ||
    po.vendor?.displayName ||
    po.vendor?.legal_name ||
    po.vendor?.legalName ||
    po.vendor?.vendor_code ||
    null
  );
}

async function assertPoUpdateDropdownAutofill(page, poDetail) {
  const companyLabel = resolvePoCompanyLabel(poDetail);
  const vendorLabel = resolvePoVendorLabel(poDetail);

  if (!companyLabel || !vendorLabel) {
    throw new Error(
      "Batch 07 PO update smoke requires nested company and vendor labels on the purchase order.",
    );
  }

  await page.goto(`${smoke.FRONTEND_URL}/purchase-order-update/${poDetail.id}`, {
    waitUntil: "domcontentloaded",
    timeout: 25000,
  });
  await page.locator("body").waitFor({ timeout: 15000 });

  // Wait for master-data + PO fetch to settle (dropdowns can blank after async load).
  await page.waitForTimeout(2500);

  const companyControl = page.locator("#companyId").locator("..").locator("..");
  const vendorControl = page.locator("#vendorId").locator("..").locator("..");

  await companyControl.getByText(companyLabel, { exact: false }).first().waitFor({
    timeout: 30000,
  });
  await vendorControl.getByText(vendorLabel, { exact: false }).first().waitFor({
    timeout: 30000,
  });

  if (smoke.CAPTURE_UI) {
    await smoke.screenshot(page, "purchase-order-update-autofill.png");
  }
}

function buildPoUpdatePayload(poDetail, overrides = {}) {
  const items = (poDetail.items || []).map((item) => ({
    productId: item.productId || item.product?.id,
    prItemId: item.prItemId || null,
    quotationItemId: item.quotationItemId || null,
    quantity: item.quantity,
    uomId: item.uomId || item.unit?.id || null,
    unitPrice: item.unitPrice,
    taxRate: item.taxRate || 0,
    discount: item.discount || 0,
    discountPercent: item.discountPercent || 0,
    vatRate: item.vatRate || 0,
    warrantyDays: item.warrantyDays ?? null,
    warrantyTerms: item.warrantyTerms || null,
    remarks: item.remarks || null,
  }));

  return {
    purchaseType: poDetail.purchaseType || "local",
    prId: poDetail.prId || null,
    vendorId: poDetail.vendorId,
    companyId: poDetail.companyId,
    sectorId: poDetail.sectorId,
    projectId: poDetail.projectId || null,
    poDate: String(poDetail.poDate || "").slice(0, 10),
    expectedDeliveryDate: String(poDetail.expectedDeliveryDate || "").slice(0, 10),
    validUntil: poDetail.validUntil ? String(poDetail.validUntil).slice(0, 10) : null,
    currency: poDetail.currency || "BDT",
    exchangeRate: poDetail.exchangeRate ?? 1,
    freightCharges: poDetail.freightCharges ?? 0,
    deliveryExpense: poDetail.deliveryExpense ?? 0,
    otherCharges: poDetail.otherCharges ?? 0,
    additionalExpense: poDetail.additionalExpense ?? 0,
    additionalExpenseReason: poDetail.additionalExpenseReason || null,
    discountAmount: poDetail.discountAmount ?? 0,
    discountPercent: poDetail.discountPercent ?? 0,
    paymentTerms: poDetail.paymentTerms || null,
    paymentTermDays: poDetail.paymentTermDays ?? 30,
    deliveryTerms: poDetail.deliveryTerms || null,
    deliveryMethod: poDetail.deliveryMethod || null,
    slipNumber: poDetail.slipNumber || null,
    deliveryAddress: poDetail.deliveryAddress || null,
    billingAddress: poDetail.billingAddress || null,
    note: poDetail.note || null,
    internalNote: poDetail.internalNote || null,
    items,
    deliverySchedules: poDetail.deliverySchedules || [],
    ...overrides,
  };
}

async function assertPoInvoiceFieldsRoundTrip(token, poDetail) {
  const expectedDeliveryExpense = 25;
  const expectedDiscountPercent = 5;

  smoke.logStep(
    `Updating draft PO ${poDetail.id} with deliveryExpense=${expectedDeliveryExpense} and discountPercent=${expectedDiscountPercent}`,
  );

  const updatePayload = buildPoUpdatePayload(poDetail, {
    deliveryExpense: expectedDeliveryExpense,
    discountPercent: expectedDiscountPercent,
  });

  await smoke.apiFetch(`/api/v2/purchase-orders/${poDetail.id}`, token, {
    method: "PUT",
    body: JSON.stringify(updatePayload),
  });

  const reloaded = await getPurchaseOrder(token, poDetail.id);
  const actualDeliveryExpense = toNumber(reloaded.deliveryExpense, 0);
  const actualDiscountPercent = toNumber(reloaded.discountPercent, 0);

  if (actualDeliveryExpense !== expectedDeliveryExpense) {
    throw new Error(
      `Expected deliveryExpense ${expectedDeliveryExpense}, received ${actualDeliveryExpense}.`,
    );
  }

  if (actualDiscountPercent !== expectedDiscountPercent) {
    throw new Error(
      `Expected discountPercent ${expectedDiscountPercent}, received ${actualDiscountPercent}.`,
    );
  }
}

async function main() {
  await smoke.prepareArtifacts();
  smoke.logStep("Authenticating and seeding the Batch 07 procurement chain");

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
    throw new Error("Batch 07 RFQ did not return an item for quotation creation.");
  }

  smoke.logStep(`Creating preferred quotation for RFQ ${rfq.id}`);
  const preferredQuotation = await createQuotation(session.token, rfq, rfqItem, candidate.vendors[0], {
    unitPrice: 10,
    deliveryDays: 3,
    remarks: "Batch 07 preferred quotation",
  });
  smoke.logStep(`Submitting preferred quotation ${preferredQuotation.id}`);
  await smoke.apiFetch(`/api/v2/quotations/${preferredQuotation.id}/submit`, session.token, { method: "POST" });

  smoke.logStep(`Creating alternate quotation for RFQ ${rfq.id}`);
  const alternateQuotation = await createQuotation(session.token, rfq, rfqItem, candidate.vendors[1], {
    unitPrice: 13,
    deliveryDays: 7,
    remarks: "Batch 07 alternate quotation",
  });
  smoke.logStep(`Submitting alternate quotation ${alternateQuotation.id}`);
  await smoke.apiFetch(`/api/v2/quotations/${alternateQuotation.id}/submit`, session.token, { method: "POST" });
  smoke.logStep(`Selecting preferred quotation ${preferredQuotation.id}`);
  await smoke.apiFetch(`/api/v2/quotations/${preferredQuotation.id}/select`, session.token, { method: "POST" });

  smoke.logStep("Reloading selected quotation");
  const selectedQuotation = await getQuotation(session.token, preferredQuotation.id);

  smoke.logStep(`Creating purchase order from quotation ${selectedQuotation.id}`);
  const purchaseOrder = unwrapEntity(await smoke.apiFetch("/api/v2/purchase-orders/from-quotation", session.token, {
    method: "POST",
    body: JSON.stringify({
      quotationId: selectedQuotation.id,
      prId: requisition.id,
      vendorId: selectedQuotation.vendorId,
      companyId: candidate.companyId,
      sectorId: candidate.sectorId,
      poNo: `B07-PO-${Date.now()}`,
      poDate: new Date().toISOString().slice(0, 10),
      expectedDeliveryDate: addDays(7),
      currency: "BDT",
      exchangeRate: 1,
      paymentTerms: selectedQuotation.paymentTerms || "Net 30",
      paymentTermDays: selectedQuotation.paymentTermDays || 30,
      deliveryTerms: selectedQuotation.deliveryTerms || "Batch 07 smoke delivery",
      deliveryAddress: "Batch 07 smoke delivery address",
      billingAddress: "Batch 07 smoke billing address",
      note: "Batch 07 smoke purchase order",
      items: (selectedQuotation.items || []).map((item) => ({
        productId: item.product?.id || item.productId,
        prItemId: item.prItemId || null,
        quotationItemId: item.id,
        quantity: item.quantity,
        uom: item.uom || "EA",
        unitPrice: item.unitPrice,
        discount: item.discount || 0,
        discountPercent: item.discountPercent || 0,
        taxRate: item.taxRate || 0,
        remarks: item.remarks || "Batch 07 PO line",
      })),
    }),
  }));

  smoke.logStep(`Loading draft purchase order ${purchaseOrder.id} for update-page autofill`);
  const draftPoDetail = await getPurchaseOrder(session.token, purchaseOrder.id);

  smoke.logStep("Asserting PO invoice summary field persistence (deliveryExpense, discountPercent)");
  await assertPoInvoiceFieldsRoundTrip(session.token, draftPoDetail);
  const draftPoWithInvoiceFields = await getPurchaseOrder(session.token, purchaseOrder.id);

  const browser = await chromium.launch({ headless: true });

  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1200 } });
    await smoke.seedBrowserSession(page, session, { permissions: PURCHASE_ORDER_PERMISSIONS });

    smoke.logStep("Asserting purchase-order update page dropdown autofill");
    await assertPoUpdateDropdownAutofill(page, draftPoWithInvoiceFields);
  } finally {
    await browser.close();
  }

  smoke.logStep(`Submitting purchase order ${purchaseOrder.id}`);
  await smoke.apiFetch(`/api/v2/purchase-orders/${purchaseOrder.id}/submit`, session.token, { method: "POST" });
  smoke.logStep(`Approving purchase order ${purchaseOrder.id}`);
  await smoke.apiFetch(`/api/v2/purchase-orders/${purchaseOrder.id}/approve`, session.token, {
    method: "POST",
    body: JSON.stringify({ comments: "Batch 07 smoke approval" }),
  });
  smoke.logStep(`Sending purchase order ${purchaseOrder.id}`);
  await smoke.apiFetch(`/api/v2/purchase-orders/${purchaseOrder.id}/send`, session.token, { method: "POST" });

  smoke.logStep(`Loading purchase order detail ${purchaseOrder.id}`);
  const poDetail = await getPurchaseOrder(session.token, purchaseOrder.id);

  const browserAfterSend = await chromium.launch({ headless: true });

  try {
    const page = await browserAfterSend.newPage({ viewport: { width: 1440, height: 1200 } });
    await smoke.seedBrowserSession(page, session, { permissions: PURCHASE_ORDER_PERMISSIONS });

    smoke.logStep("Opening purchase-order index UI");
    await openAndAssert(page, {
      url: `${smoke.FRONTEND_URL}/purchase-orders`,
      text: "Purchase Orders",
      screenshot: "purchase-order-index.png",
    });

    smoke.logStep("Opening purchase-order detail UI");
    await openAndAssert(page, {
      url: `${smoke.FRONTEND_URL}/purchase-order-details/${poDetail.id}`,
      text: poDetail.poNo || poDetail.code,
      screenshot: "purchase-order-details.png",
    });
  } finally {
    await browserAfterSend.close();
  }

  const summary = {
    runStamp: smoke.RUN_STAMP,
    requisitionId: requisition.id,
    rfqId: rfq.id,
    quotationId: selectedQuotation.id,
    purchaseOrderId: poDetail.id,
    purchaseOrderStatus: poDetail.status,
    itemCount: (poDetail.items || []).length,
    totalAmount: poDetail.grandTotal || poDetail.totalAmount || null,
  };

  if (summary.purchaseOrderStatus !== "sent") {
    throw new Error(`Expected sent purchase-order status, received ${summary.purchaseOrderStatus || "null"}.`);
  }

  if (!summary.itemCount) {
    throw new Error("Batch 07 purchase order did not return any line items.");
  }

  await smoke.writeArtifact("summary.json", summary);
  smoke.logStep(`Batch 07 smoke completed: ${JSON.stringify(summary)}`);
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