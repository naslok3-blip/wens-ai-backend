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

function makeHelpers(localExtractor = async () => { throw new Error("local text layer missing"); }) {
  const source = [
    extractFunction(workerSource, "async function extractDocumentWithCloudflareMarkdown(env, file) {", "async function extractDocumentAttachments"),
    extractFunction(workerSource, "async function extractDocumentAttachments(env, documents, userRequest) {", "function isProjectCreationIntent")
  ].join(String.fromCharCode(10) + String.fromCharCode(10));
  return runInNewContext(
    source + String.fromCharCode(10) + "({ extractDocumentWithCloudflareMarkdown, extractDocumentAttachments })",
    { atob, Blob, Uint8Array, extractDocumentText: localExtractor }
  );
}
const pdfFile = {
  name: "scan.pdf",
  type: "application/pdf",
  data: Buffer.from("%PDF-1.4 scanned page").toString("base64")
};

test("uses Workers AI Markdown conversion when a scanned PDF has no local text layer", async () => {
  let received;
  const helpers = makeHelpers();
  const env = {
    AI: {
      toMarkdown: async file => {
        received = file;
        return { format: "markdown", data: "# نتيجة OCR\\nالنص المقروء من الصورة" };
      }
    }
  };
  const result = await helpers.extractDocumentAttachments(env, [pdfFile], "لخص الملف");
  assert.equal(result.source, "cloudflare-workers-ai-markdown");
  assert.equal(result.model, "cloudflare-ai-to-markdown");
  assert.match(result.text, /النص المقروء من الصورة/);
  assert.equal(received.name, "scan.pdf");
  assert.equal(received.blob.type, "application/pdf");
});

test("keeps local document extraction as the first choice and does not call AI unnecessarily", async () => {
  const helpers = makeHelpers(async () => ({ text: "نص محلي", characters: 7, source: "local-free" }));
  const env = { AI: { toMarkdown: async () => { throw new Error("must not run"); } } };
  const result = await helpers.extractDocumentAttachments(env, [pdfFile], "اقرأ");
  assert.equal(result.source, "local-free");
  assert.equal(result.model, "wens-local-document-parser");
  assert.match(result.text, /نص محلي/);
});

test("uses the Markdown fallback for legacy XLS but does not claim unsupported DOC conversion", async () => {
  const helpers = makeHelpers();
  let calls = 0;
  const env = {
    AI: {
      toMarkdown: async file => {
        calls += 1;
        assert.equal(file.name, "legacy.xls");
        return { format: "markdown", data: "الكمية: 12" };
      }
    }
  };
  const spreadsheet = { name: "legacy.xls", type: "application/vnd.ms-excel", data: pdfFile.data };
  const result = await helpers.extractDocumentAttachments(env, [spreadsheet], "اقرأ الجدول");
  assert.equal(result.source, "cloudflare-workers-ai-markdown");
  assert.match(result.text, /الكمية: 12/);
  assert.equal(calls, 1);

  const unsupported = await helpers.extractDocumentAttachments(env, [{
    ...pdfFile, name: "legacy.doc", type: "application/msword"
  }], "اقرأ");
  assert.match(unsupported.error, /لا تدعم امتداد هذا الملف/);
  assert.equal(calls, 1);
});

test("allows PPTX through the supported Markdown conversion fallback", async () => {
  const helpers = makeHelpers();
  const env = { AI: { toMarkdown: async file => {
    assert.equal(file.name, "broken.pptx");
    return { format: "markdown", data: "عنوان الشريحة" };
  } } };
  const result = await helpers.extractDocumentAttachments(env, [{
    ...pdfFile, name: "broken.pptx",
    type: "application/vnd.openxmlformats-officedocument.presentationml.presentation"
  }], "اقرأ العرض");
  assert.equal(result.source, "cloudflare-workers-ai-markdown");
  assert.match(result.text, /عنوان الشريحة/);
});

test("reports conversion errors instead of treating an empty result as extracted text", async () => {
  const helpers = makeHelpers();
  const env = { AI: { toMarkdown: async () => ({ format: "error", error: "OCR unavailable" }) } };
  const result = await helpers.extractDocumentAttachments(env, [pdfFile], "اقرأ");
  assert.match(result.error, /OCR unavailable/);
});
