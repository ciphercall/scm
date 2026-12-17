import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function main() {
  const servicePath = path.resolve("src/services/ProductionOutputService.js");
  const serviceContent = await fs.readFile(servicePath, "utf8");
  assert(
    serviceContent.includes("record?.rejectQty ?? record?.rejectedQty ?? record?.reject_qty"),
    "normalizeRecord should accept rejectQty/rejectedQty/reject_qty aliases."
  );
  assert(serviceContent.includes("rejectedQty: rejectQty"), "normalizeRecord should expose rejectedQty alias.");
  assert(
    serviceContent.includes("payload?.rejectQty ?? payload?.rejectedQty"),
    "normalizeCreatePayload should map rejectedQty compatibility key."
  );
  assert(
    serviceContent.includes("goodQty + rejectQty + reworkQty"),
    "quantity fallback should include good, reject, and rework quantities."
  );

  const printColsPath = path.resolve("src/pages/production-output/ProductionOutputPrintCols.jsx");
  const printColsContent = await fs.readFile(printColsPath, "utf8");
  assert(printColsContent.includes('{ key: "rejectQty"'), "print columns must keep canonical rejectQty key.");

  const printPagePath = path.resolve("src/pages/production-output/ProductionOutputPrint.jsx");
  const printPageContent = await fs.readFile(printPagePath, "utf8");
  assert(
    printPageContent.includes("row.rejectQty ?? row.rejectedQty ?? 0"),
    "print page must keep rejectQty/rejectedQty fallback rendering."
  );

  console.log("[batch13-contract-regression] passed");
}

main().catch((error) => {
  console.error(`[batch13-contract-regression] ${error.message}`);
  process.exitCode = 1;
});
