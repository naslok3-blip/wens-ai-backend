import assert from "node:assert/strict";
import { readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const html = readFileSync("public/max-chase/index.html", "utf8");
const match = html.match(/<script\s+type=["']module["']\s*>([\s\S]*?)<\/script>/i);
assert.ok(match, "MAX CHASE must include one executable module script");
const source = match[1];
const tempFile = join(tmpdir(), "max-chase-inline-check.mjs");
try {
  writeFileSync(tempFile, source, "utf8");
  const checked = spawnSync(process.execPath, ["--check", tempFile], { encoding: "utf8" });
  assert.equal(checked.status, 0, "MAX CHASE inline module syntax error:\n" + checked.stderr + checked.stdout);
} finally {
  try { unlinkSync(tempFile); } catch {}
}

const ids = new Set([...html.matchAll(/\bid=["']([^"']+)["']/g)].map(item => item[1]));
const referencedIds = new Set([...source.matchAll(/\$\(["']([^"']+)["']\)/g)].map(item => item[1]));
const missing = [...referencedIds].filter(id => !ids.has(id));
assert.deepEqual(missing, [], "MAX CHASE refers to missing DOM ids");
for (const id of ["game", "score", "coins", "best", "stageName", "progressFill", "gestureHint", "start", "continue", "pause", "resume", "result", "extraPanel"]) {
  assert.ok(ids.has(id), "Missing required game element: " + id);
}
for (const oldControl of ["left", "right", "jump", "slide"]) {
  assert.ok(!ids.has(oldControl), "Old on-screen control button must be removed: " + oldControl);
}
assert.match(source, /pointerdown/);
assert.match(source, /pointerup/);
assert.match(source, /api\("\/api\/max-chase\/run\/start"/);
assert.match(source, /api\("\/api\/max-chase\/run\/finish"/);
assert.match(source, /makeGarageGate/);
assert.ok(source.includes("https://cdn.mint.gg/owned-artifacts/ac31c37e78c0bcc5af1b7a5f1066529ac9cc0fe09e390e2da34b03773446df6f"), "Realistic CC0 tuk-tuk GLB must be configured");
assert.match(source, /function fitVehicleModel\(model\)/);
assert.ok(!source.includes("makeFallbackTukTuk"), "Primitive tuk-tuk fallback must not return");
console.log("MAX CHASE: inline JavaScript syntax and mobile gameplay DOM contracts passed.");
