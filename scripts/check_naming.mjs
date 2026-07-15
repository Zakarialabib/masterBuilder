// scripts/check_naming.mjs
// Enforces naming conventions from docs/NAMING-CONVENTION.md §13.
// Additive, no dependencies (built-in node:fs / node:path).
//
// Hard checks (exit non-zero if any fail):
//   1. Every module-manifests/<id>.json has id === filename stem and is snake_case.
//   2. Every entry in capabilities / feature_flags is snake_case.
// Best-effort (non-failing):
//   3. src/bindings/internal.ts drift: commands invoked with no ipc wrapper key,
//      and ipc wrapper keys with no matching invoke call.
//
// Run from repo root: node scripts/check_naming.mjs

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();
const SNAKE = /^[a-z][a-z0-9_]*$/;

let hardFailures = 0;
const out = (s) => process.stdout.write(s + "\n");

/* ----------------------------- Checks 1 & 2 ----------------------------- */
const manifestsDir = join(ROOT, "module-manifests");
let manifestFiles = [];
try {
  manifestFiles = readdirSync(manifestsDir).filter((f) => f.endsWith(".json"));
} catch (e) {
  out(`[FAIL] cannot read module-manifests/: ${e.message}`);
  hardFailures++;
}

let manifestCount = 0;
let c1Fail = 0;
let c2Fail = 0;

for (const file of manifestFiles.sort()) {
  manifestCount++;
  const stem = file.replace(/\.json$/, "");
  const full = join(manifestsDir, file);

  let json;
  try {
    json = JSON.parse(readFileSync(full, "utf8"));
  } catch (e) {
    out(`[FAIL] ${file}: invalid JSON (${e.message})`);
    hardFailures++;
    c1Fail++;
    continue;
  }

  // Check 1: id === stem && snake_case
  const id = json && json.id;
  let c1ok = true;
  if (typeof id !== "string") {
    c1ok = false;
    out(`[FAIL] ${file}: missing or non-string 'id'`);
  } else if (id !== stem) {
    c1ok = false;
    out(`[FAIL] ${file}: id '${id}' != filename stem '${stem}'`);
  } else if (!SNAKE.test(id)) {
    c1ok = false;
    out(`[FAIL] ${file}: id '${id}' is not snake_case`);
  }
  if (c1ok) out(`[PASS] ${file}: id '${id}' matches stem and is snake_case`);
  else {
    hardFailures++;
    c1Fail++;
  }

  // Check 2: capabilities + feature_flags entries snake_case
  const capabilities = Array.isArray(json.capabilities) ? json.capabilities : [];
  const featureFlags = Array.isArray(json.feature_flags) ? json.feature_flags : [];
  const offenders = [];
  for (const v of capabilities)
    if (typeof v !== "string" || !SNAKE.test(v)) offenders.push(`capabilities:${JSON.stringify(v)}`);
  for (const v of featureFlags)
    if (typeof v !== "string" || !SNAKE.test(v)) offenders.push(`feature_flags:${JSON.stringify(v)}`);

  if (offenders.length) {
    out(`[FAIL] ${file}: non-snake_case entries -> ${offenders.join(", ")}`);
    hardFailures++;
    c2Fail++;
  } else {
    out(`[PASS] ${file}: capabilities/feature_flags all snake_case`);
  }
}

/* ----------------------- Check 3: internal.ts drift --------------------- */
// ipc wrapper keys are camelCase; each wraps exactly one invoke("snake_cmd").
// Expected 1:1 mapping: camelToSnake(key) === invoked command string.
function camelToSnake(s) {
  return s
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1_$2")
    .toLowerCase();
}

const drift = [];
const internalsPath = join(ROOT, "src", "bindings", "internal.ts");
try {
  const src = readFileSync(internalsPath, "utf8");
  const lines = src.split("\n");

  const start = lines.findIndex((l) => /export const ipc\s*=/.test(l));
  if (start === -1) {
    drift.push("could not locate `export const ipc = {` in internal.ts");
  } else {
    // Brace-match the ipc object block.
    let depth = 0;
    let inBlock = false;
    let end = -1;
    for (let i = start; i < lines.length; i++) {
      for (const ch of lines[i]) {
        if (ch === "{") {
          depth++;
          inBlock = true;
        } else if (ch === "}") {
          depth--;
          if (inBlock && depth === 0) {
            end = i;
            break;
          }
        }
      }
      if (end !== -1) break;
    }

    const block = lines.slice(start, end + 1).join("\n");

    // ipc wrapper keys: `  key: (...)` at line start.
    const ipcKeys = [];
    const keyRe = /^\s*([A-Za-z_$][\w$]*)\s*:\s*\(/;
    for (const l of block.split("\n")) {
      const m = l.match(keyRe);
      if (m) ipcKeys.push(m[1]);
    }

    // All invoke("cmd", ...) command strings across the whole file.
    const invoked = new Set();
    const invRe = /invoke(?:<[^>]*>)?\(\s*"([^"]+)"/g;
    let im;
    while ((im = invRe.exec(src))) invoked.add(im[1]);

    const ipcCmdDerived = new Set(ipcKeys.map(camelToSnake));

    // Drift A: invoked command with no matching ipc wrapper key.
    for (const cmd of invoked) {
      if (!ipcCmdDerived.has(cmd)) {
        drift.push(`command invoked "${cmd}" has no matching ipc wrapper key`);
      }
    }
    // Drift B: ipc wrapper key with no matching invoke call.
    for (const k of ipcKeys) {
      const derived = camelToSnake(k);
      if (!invoked.has(derived)) {
        drift.push(`ipc key "${k}" (->"${derived}") has no matching invoke call`);
      }
    }
  }
} catch (e) {
  drift.push(`error reading internal.ts: ${e.message}`);
}

/* ------------------------------- Summary -------------------------------- */
out("\n=== SUMMARY ===");
out(`Manifests checked         : ${manifestCount}`);
out(`Check 1 (id==stem, snake) : ${c1Fail === 0 ? "PASS" : `FAIL (${c1Fail})`}`);
out(`Check 2 (caps/flags snake): ${c2Fail === 0 ? "PASS" : `FAIL (${c2Fail})`}`);
out(`Check 3 (internal.ts drift, non-failing): ${drift.length === 0 ? "no drift detected" : `${drift.length} finding(s)`}`);
if (drift.length) drift.forEach((d) => out(`  - ${d}`));
out(`Hard failures             : ${hardFailures}`);

process.exit(hardFailures > 0 ? 1 : 0);
