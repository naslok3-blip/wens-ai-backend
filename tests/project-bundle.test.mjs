import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";

const workerSource = await readFile(new URL("../worker.js", import.meta.url), "utf8");

function extractFunction(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  assert.notEqual(start, -1, `Missing worker function: ${startMarker}`);
  const end = source.indexOf(endMarker, start + startMarker.length);
  assert.notEqual(end, -1, `Missing end marker after: ${startMarker}`);
  return source.slice(start, end).trim();
}

const helperSource = [
  extractFunction(workerSource, "function wensZipCrc32(bytes) {", "\nfunction createWensZip"),
  extractFunction(workerSource, "function createWensZip(files) {", "\nfunction repairProjectJsonStringControls"),
  extractFunction(workerSource, "function repairProjectJsonStringControls(source) {", "\nfunction normalizeProjectFiles"),
  extractFunction(workerSource, "function parseDelimitedProjectFiles(output) {", "\nfunction normalizeProjectFiles"),
  extractFunction(workerSource, "function normalizeProjectFiles(output) {", "\nasync function createWebProject")
].join("\n\n");

const projectHelpers = runInNewContext(
  helperSource + "\n({ wensZipCrc32, createWensZip, normalizeProjectFiles })",
  { Blob, TextEncoder, DataView, Uint8Array }
);

const { createWensZip, normalizeProjectFiles, wensZipCrc32 } = projectHelpers;

function validFiles(overrides = {}) {
  return {
    "index.html": "<!doctype html><html lang=\"ar\" dir=\"rtl\"><head><meta charset=\"utf-8\"><link rel=\"stylesheet\" href=\"styles.css\"></head><body><button id=\"add\">+</button><script src=\"app.js\"></script></body></html>",
    "styles.css": "body{direction:rtl}button{padding:1rem}",
    "app.js": "document.querySelector('#add').addEventListener('click',()=>document.body.dataset.clicked='yes');",
    "README.md": "# مشروع تجريبي\n\nتعليمات التشغيل",
    ...overrides
  };
}

function parseStoredZip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eocdOffset = bytes.length - 22;
  assert.equal(view.getUint32(eocdOffset, true), 0x06054b50, "ZIP end-of-central-directory record is present");
  const count = view.getUint16(eocdOffset + 10, true);
  const centralOffset = view.getUint32(eocdOffset + 16, true);
  const decoder = new TextDecoder();
  const files = {};
  let cursor = centralOffset;

  for (let index = 0; index < count; index += 1) {
    assert.equal(view.getUint32(cursor, true), 0x02014b50, "central-directory signature is valid");
    const crc = view.getUint32(cursor + 16, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const fileNameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    const localOffset = view.getUint32(cursor + 42, true);
    const name = decoder.decode(bytes.slice(cursor + 46, cursor + 46 + fileNameLength));

    assert.equal(view.getUint32(localOffset, true), 0x04034b50, "local-file header is valid");
    const localNameLength = view.getUint16(localOffset + 26, true);
    const localExtraLength = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const payload = bytes.slice(dataStart, dataStart + compressedSize);
    assert.equal(view.getUint16(localOffset + 8, true), 0, "ZIP entries use the expected stored method");
    assert.equal(wensZipCrc32(payload), crc, `CRC matches for ${name}`);
    files[name] = decoder.decode(payload);

    cursor += 46 + fileNameLength + extraLength + commentLength;
  }

  return files;
}

test("parses delimiter-based source files without JSON escaping", () => {
  const output = [
    "<<<WENS_FILE:index.html>>>",
    '<!doctype html><html lang="ar"><head><title>حاسبة</title><link rel="stylesheet" href="styles.css"></head><body><button id="add">+</button><script src="app.js"></script></body></html>',
    "<<<WENS_FILE:styles.css>>>",
    "body { direction: rtl; }",
    "<<<WENS_FILE:app.js>>>",
    'document.querySelector("#add").addEventListener("click", () => { document.body.dataset.clicked = "yes"; });',
    "<<<WENS_END>>>"
  ].join("\n");
  const result = normalizeProjectFiles(output);
  assert.equal(result.error, undefined);
  assert.match(result.html, /<title>حاسبة<\/title>/);
  assert.match(result.files["app.js"], /dataset\.clicked/);
});

test("accepts a complete multi-file calculator-style project bundle", () => {
  const files = validFiles({
    "app.js": "let value=0;document.querySelector('#add').addEventListener('click',()=>{value+=1;document.body.dataset.value=String(value)});"
  });
  const result = normalizeProjectFiles(JSON.stringify({ files }));
  assert.equal(result.error, undefined);
  assert.deepEqual(Object.keys(result.files).sort(), Object.keys(files).sort());
  assert.equal(result.html, files["index.html"]);
  assert.match(result.files["app.js"], /value\+=1/);
});

test("accepts JSON wrapped in a Markdown fence or short model preamble", () => {
  const bundle = JSON.stringify({ files: validFiles() });
  const fence = String.fromCharCode(96).repeat(3);
  for (const output of [fence + "json\n" + bundle + "\n" + fence, "ملفات المشروع:\n" + bundle]) {
    const result = normalizeProjectFiles(output);
    assert.equal(result.error, undefined);
    assert.ok(result.files["index.html"]);
  }
});

test("recovers project JSON with literal source newlines and ordinary JavaScript backslashes", () => {
  const sourceFiles = validFiles({ "app.js": "const digits = /\\d+/;" });
  const validJson = JSON.stringify({ files: sourceFiles });
  const looseNewlineJson = validJson.replace("<!doctype html>", "<!doctype html>" + String.fromCharCode(10));
  const newlineResult = normalizeProjectFiles(looseNewlineJson);
  assert.equal(newlineResult.error, undefined);
  assert.ok(newlineResult.files["index.html"].includes(String.fromCharCode(10)));

  const slash = String.fromCharCode(92);
  const looseBackslashJson = validJson.replace(slash + slash + "d", slash + "d");
  const backslashResult = normalizeProjectFiles(looseBackslashJson);
  assert.equal(backslashResult.error, undefined);
  assert.ok(backslashResult.files["app.js"].includes(slash + "d+"));
});
test("returns a clear error for malformed JSON and missing file maps", () => {
  assert.equal(normalizeProjectFiles("{ files: nope }").error, "تعذر قراءة ملفات المشروع الناتجة.");
  assert.equal(normalizeProjectFiles(JSON.stringify({ html: "<html></html>" })).error, "ملفات المشروع غير موجودة في الناتج.");
});

test("rejects missing or incomplete index.html", () => {
  const { ["index.html"]: omitted, ...withoutIndex } = validFiles();
  assert.equal(normalizeProjectFiles(JSON.stringify({ files: withoutIndex })).error, "ملف index.html غير مكتمل.");
  assert.equal(normalizeProjectFiles(JSON.stringify({ files: { ...validFiles(), "index.html": "<html>unfinished" } })).error, "ملف index.html غير مكتمل.");
});

test("rejects path traversal, absolute paths, and unsupported path characters", () => {
  for (const unsafePath of ["../outside.js", "/outside.js", "..\\outside.js", "bad name.js"]) {
    const result = normalizeProjectFiles(JSON.stringify({ files: validFiles({ [unsafePath]: "alert(1)" }) }));
    assert.equal(result.error, "المشروع يحتوي مسار ملف غير آمن.", unsafePath);
  }
});

test("accepts referenced local JS and CSS files but rejects missing or remote assets", () => {
  const local = normalizeProjectFiles(JSON.stringify({ files: validFiles() }));
  assert.equal(local.error, undefined, "local app.js and styles.css references are valid");

  const missingScript = validFiles({ "index.html": "<html><body><script src='missing.js'></script></body></html>" });
  assert.equal(normalizeProjectFiles(JSON.stringify({ files: missingScript })).error, "المشروع يشير إلى ملف محلي غير موجود أو مسار غير آمن.");

  const missingStyle = validFiles({ "index.html": "<html><head><link rel='stylesheet' href='missing.css'></head><body></body></html>" });
  assert.equal(normalizeProjectFiles(JSON.stringify({ files: missingStyle })).error, "المشروع يشير إلى ملف محلي غير موجود أو مسار غير آمن.");

  const remoteScript = validFiles({ "index.html": "<html><body><script src='//example.com/app.js'></script></body></html>" });
  assert.equal(normalizeProjectFiles(JSON.stringify({ files: remoteScript })).error, "المشروع يحتوي تضمينًا أو اتصالًا خارجيًا غير مسموح في المعاينة.");
});

test("allows inert external documentation links while keeping runtime resources restricted", () => {
  const result = normalizeProjectFiles(JSON.stringify({
    files: validFiles({ "README.md": "Documentation: https://example.com/help" })
  }));
  assert.equal(result.error, undefined);
  assert.ok(result.files["README.md"].includes("https://example.com"));
});

test("rejects remote requests and embedded browsing elements in generated code", () => {
  for (const unsafe of [
    { "app.js": "fetch('https://example.com')" },
    { "index.html": "<html><body><iframe src='https://example.com'></iframe></body></html>" },
    { "index.html": "<html><body><object data='x'></object></body></html>" },
    { "app.js": "<script src='https://example.com/app.js'></script>" }
  ]) {
    const result = normalizeProjectFiles(JSON.stringify({ files: validFiles(unsafe) }));
    assert.equal(result.error, "المشروع يحتوي تضمينًا أو اتصالًا خارجيًا غير مسموح في المعاينة.");
  }
});

test("enforces file-count and per-file and aggregate content limits", () => {
  const tooMany = validFiles();
  for (let index = 0; index < 15; index += 1) tooMany[`extra-${index}.txt`] = "x";
  assert.equal(normalizeProjectFiles(JSON.stringify({ files: tooMany })).error, "المشروع يحتوي ملفات أكثر من الحد المسموح.");

  assert.equal(normalizeProjectFiles(JSON.stringify({ files: validFiles({ "large.txt": "x".repeat(60001) }) })).error, "حجم المشروع أكبر من الحد المسموح.");

  const largeAggregate = validFiles({
    "a.txt": "a".repeat(59900),
    "b.txt": "b".repeat(59900),
    "c.txt": "c".repeat(59900)
  });
  assert.equal(normalizeProjectFiles(JSON.stringify({ files: largeAggregate })).error, "حجم المشروع أكبر من الحد المسموح.");
});

test("creates a valid multi-file ZIP with UTF-8 paths, payloads, and matching CRC values", async () => {
  const sourceFiles = validFiles({
    "README.md": "# ونس\n\nتطبيق حاسبة",
    "src/calculator.js": "export const add = (a, b) => a + b;"
  });
  const normalized = normalizeProjectFiles(JSON.stringify({ files: sourceFiles }));
  assert.equal(normalized.error, undefined);

  const blob = createWensZip(normalized.files);
  assert.equal(blob.type, "application/zip");
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const restored = parseStoredZip(bytes);

  assert.deepEqual(Object.keys(restored).sort(), Object.keys(sourceFiles).sort());
  for (const [path, content] of Object.entries(sourceFiles)) {
    assert.equal(restored[path], content, `ZIP round-trip preserves ${path}`);
  }
});
