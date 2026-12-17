import fs from "fs";
import path from "path";

function walk(dir, files = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p, files);
    else if (ent.name.endsWith(".jsx")) files.push(p);
  }
  return files;
}

const changed = [];
for (const file of walk("src/pages")) {
  let content = fs.readFileSync(file, "utf8");
  if (!content.includes("paginationServer")) continue;
  if (content.includes("paginationDefaultPage")) continue;

  const pageVar = /\[\s*currentPage\s*,/.test(content)
    ? "currentPage"
    : "page";

  const re = /(\s+)paginationServer(\r?\n)/;
  if (!re.test(content)) continue;

  content = content.replace(
    re,
    `$1paginationServer$2$1paginationDefaultPage={${pageVar}}$2`,
  );
  fs.writeFileSync(file, content);
  changed.push(path.relative(".", file));
}

console.log(`Added paginationDefaultPage to ${changed.length} files`);
changed.forEach((f) => console.log(` - ${f}`));
