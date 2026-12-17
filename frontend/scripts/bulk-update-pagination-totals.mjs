import fs from "fs";
import path from "path";

const IMPORT =
  'import { resolveServerPaginationTotal } from "@/utils/scmPagination";';

function walk(dir, files = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p, files);
    else if (ent.name.endsWith(".jsx")) files.push(p);
  }
  return files;
}

const replacements = [
  [
    /setTotalRows\(response\.meta\?\.total \|\| 0\)/g,
    "setTotalRows(resolveServerPaginationTotal({ meta: response.meta, summary: response.summary, items: response.items ?? response.data ?? [] }))",
  ],
  [
    /setTotalRows\(result\.meta\?\.total \|\| 0\)/g,
    "setTotalRows(resolveServerPaginationTotal({ meta: result.meta, summary: result.summary, items: result.items ?? result.data ?? [] }))",
  ],
  [
    /setTotalRows\(snapshot\.meta\?\.total \|\| 0\)/g,
    "setTotalRows(resolveServerPaginationTotal({ meta: snapshot.meta, summary: snapshot.summary, items: snapshot.items ?? [] }))",
  ],
  [
    /setTotalRows\(listResponse\.meta\?\.total \|\| 0\)/g,
    "setTotalRows(resolveServerPaginationTotal({ meta: listResponse.meta, summary: listResponse.summary, items: listResponse.items ?? listResponse.data ?? [] }))",
  ],
  [
    /setTotalRows\(listResult\.meta\?\.total \|\| 0\)/g,
    "setTotalRows(resolveServerPaginationTotal({ meta: listResult.meta, summary: listResult.summary, items: listResult.items ?? listResult.data ?? [] }))",
  ],
  [
    /setTotalRows\(reservationResponse\.meta\?\.total \|\| 0\)/g,
    "setTotalRows(resolveServerPaginationTotal({ meta: reservationResponse.meta, summary: reservationResponse.summary, items: reservationResponse.items ?? reservationResponse.data ?? [] }))",
  ],
  [
    /setTotalRows\(entryResponse\.meta\?\.total \|\| 0\)/g,
    "setTotalRows(resolveServerPaginationTotal({ meta: entryResponse.meta, summary: entryResponse.summary, items: entryResponse.items ?? entryResponse.data ?? [] }))",
  ],
  [
    /setTotalRows\(valuationResponse\.meta\?\.total \|\| 0\)/g,
    "setTotalRows(resolveServerPaginationTotal({ meta: valuationResponse.meta, summary: valuationResponse.summary, items: valuationResponse.items ?? valuationResponse.data ?? [] }))",
  ],
  [
    /setTotalRows\(productResult\.meta\?\.total \|\| 0\)/g,
    "setTotalRows(resolveServerPaginationTotal({ meta: productResult.meta, summary: productResult.summary, items: productResult.items ?? productResult.data ?? [] }))",
  ],
  [
    /setTotalRows\(vRes\?\.meta\?\.total \|\| 0\)/g,
    "setTotalRows(resolveServerPaginationTotal({ meta: vRes?.meta, summary: vRes?.summary, items: vRes?.items ?? vRes?.data ?? [] }))",
  ],
  [
    /setTotalRows\(res\.meta\?\.total \|\| 0\)/g,
    "setTotalRows(resolveServerPaginationTotal({ meta: res.meta, summary: res.summary, items: res.items ?? res.data ?? [] }))",
  ],
  [
    /setTotalRows\(data\.meta\?\.total \|\| data\.reportData\?\.length \|\| 0\)/g,
    "setTotalRows(resolveServerPaginationTotal({ meta: data.meta, summary: data.summary, items: data.reportData ?? data.items ?? [] }))",
  ],
  [
    /setTotalRows\(nextMeta\.total \?\? 0\)/g,
    "setTotalRows(resolveServerPaginationTotal({ meta: nextMeta, summary: response.summary, items: response.items ?? response.data ?? [] }))",
  ],
];

const skip = new Set([
  "PurchaseOrderIndex.jsx",
  "PurchaseRequisitionIndex.jsx",
  "RfqIndex.jsx",
  "ProductRequestIndex.jsx",
  "ProductRequestIndex copy.jsx",
  "ManualQuotationIndex copy.jsx",
]);

const changed = [];
for (const file of walk("src/pages")) {
  if (skip.has(path.basename(file))) continue;
  let content = fs.readFileSync(file, "utf8");
  const orig = content;
  for (const [re, rep] of replacements) {
    content = content.replace(re, rep);
  }
  if (content !== orig) {
    if (!content.includes("resolveServerPaginationTotal")) {
      const lines = content.split("\n");
      let insertAt = 0;
      for (let i = 0; i < lines.length; i += 1) {
        if (lines[i].startsWith("import ")) insertAt = i + 1;
        else if (insertAt > 0 && !lines[i].startsWith("import ") && lines[i].trim()) {
          break;
        }
      }
      lines.splice(insertAt, 0, IMPORT);
      content = lines.join("\n");
    }
    fs.writeFileSync(file, content);
    changed.push(path.relative(".", file));
  }
}

console.log(`Updated ${changed.length} files`);
changed.forEach((f) => console.log(` - ${f}`));
