#!/usr/bin/env node
/**
 * Auto-bump major.medium.minor before production builds, and always
 * increment the monotonic build counter so every rebuild is identifiable.
 * Semver heuristic is based on git changed-file count / paths since last
 * version.json change.
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const versionPath = path.join(root, "version.json");
const packagePath = path.join(root, "package.json");

function run(cmd) {
  try {
    return execSync(cmd, {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
}

function loadVersion() {
  if (!fs.existsSync(versionPath)) {
    return { major: 1, medium: 0, minor: 0, build: 0, builtAt: null };
  }
  return JSON.parse(fs.readFileSync(versionPath, "utf8"));
}

function listChangedFiles() {
  const workspace = path.resolve(root, "..");
  const hasGit = fs.existsSync(path.join(workspace, ".git")) || fs.existsSync(path.join(root, ".git"));
  if (!hasGit) {
    // Docker / CI copies without .git — treat as a minor release bump.
    return ["__no_git__"];
  }

  const lastTouch = run('git log -1 --format=%H -- version.json');
  const range = lastTouch ? `${lastTouch}^..HEAD` : "HEAD~1";
  const files = new Set();

  const workspaceDiff = run(
    `git -C "${workspace}" diff --name-only ${range} -- frontend backend`,
  );
  workspaceDiff
    .split(/\r?\n/)
    .filter(Boolean)
    .forEach((f) => files.add(f));

  if (files.size === 0) {
    run(`git diff --name-only ${range}`)
      .split(/\r?\n/)
      .filter(Boolean)
      .forEach((f) => files.add(f));
  }

  return [...files];
}

function classify(files) {
  if (files.length === 1 && files[0] === "__no_git__") {
    return "minor";
  }
  const count = files.length;
  const majorSignal = files.some(
    (f) =>
      /migrations\//i.test(f) ||
      /routes\/api\.php$/i.test(f) ||
      /src\/pages\/[^/]+\/index\.(jsx|tsx|js)$/i.test(f) ||
      /BATCH_\d+/i.test(f),
  );
  const mediumSignal = files.some(
    (f) =>
      /src\/pages\//i.test(f) ||
      /Http\/Controllers\/Api\//i.test(f) ||
      /services\/.*Service\.(js|php)$/i.test(f),
  );

  if (count >= 40 || (majorSignal && count >= 20)) {
    return "major";
  }
  if (count >= 12 || mediumSignal) {
    return "medium";
  }
  return "minor";
}

const current = loadVersion();
const files = listChangedFiles();
const level = classify(files);

let { major, medium, minor } = current;
const prevBuild = Number.isFinite(Number(current.build)) ? Number(current.build) : 0;
const build = prevBuild + 1;

if (level === "major") {
  major += 1;
  medium = 0;
  minor = 0;
} else if (level === "medium") {
  medium += 1;
  minor = 0;
} else {
  minor += 1;
}

const next = {
  major,
  medium,
  minor,
  build,
  builtAt: new Date().toISOString(),
};

fs.writeFileSync(versionPath, `${JSON.stringify(next, null, 2)}\n`, "utf8");

const pkg = JSON.parse(fs.readFileSync(packagePath, "utf8"));
pkg.version = `${major}.${medium}.${minor}`;
fs.writeFileSync(packagePath, `${JSON.stringify(pkg, null, 2)}\n`, "utf8");

console.log(
  `[bump-version] ${current.major}.${current.medium}.${current.minor} build ${prevBuild} -> ${pkg.version} build ${build} (${level}, ${files.length} files)`,
);
