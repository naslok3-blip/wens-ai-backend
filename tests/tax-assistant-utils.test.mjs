import test from "node:test";
import assert from "node:assert/strict";
import {
  isOfficialTaxSourceUrl,
  buildTaxSearchQuery,
  hasSufficientTaxEvidence,
  buildTaxAssistantSystemPrompt
} from "../tax-assistant-utils.mjs";

test("official tax source validation accepts official domains and subdomains", () => {
  assert.equal(isOfficialTaxSourceUrl("https://eta.gov.eg/ar/home"), true);
  assert.equal(isOfficialTaxSourceUrl("https://media.mof.gov.eg/file.pdf"), true);
  assert.equal(isOfficialTaxSourceUrl("https://portal.incometax.gov.eg/"), true);
});

test("official tax source validation rejects lookalikes and non-https URLs", () => {
  assert.equal(isOfficialTaxSourceUrl("https://eta.gov.eg.example.com"), false);
  assert.equal(isOfficialTaxSourceUrl("https://fake-eta.gov.eg"), false);
  assert.equal(isOfficialTaxSourceUrl("http://eta.gov.eg"), false);
  assert.equal(isOfficialTaxSourceUrl("javascript:alert(1)"), false);
});

test("tax search query includes the question and official source filter", () => {
  const query = buildTaxSearchQuery("شروط النظام الضريبي المبسط");
  assert.match(query, /شروط النظام الضريبي المبسط/);
  assert.match(query, /site:eta\\.gov\\.eg/);
  assert.match(query, /site:mof\\.gov\\.eg/);
});

test("tax evidence must be official, page-reviewed, and readable", () => {
  assert.equal(hasSufficientTaxEvidence({
    sources: [{ url: "https://eta.gov.eg/ar/home" }],
    reviewedPages: 1,
    results: "م".repeat(200)
  }), true);
  assert.equal(hasSufficientTaxEvidence({
    sources: [{ url: "https://tax-blog.example.com" }],
    reviewedPages: 1,
    results: "م".repeat(200)
  }), false);
  assert.equal(hasSufficientTaxEvidence({
    sources: [{ url: "https://eta.gov.eg/ar/home" }],
    reviewedPages: 0,
    results: "م".repeat(200)
  }), false);
});

test("tax prompt contains non-binding and no-personal-id safeguards", () => {
  const prompt = buildTaxAssistantSystemPrompt();
  assert.match(prompt, /ليست فتوى/);
  assert.match(prompt, /الرقم القومي/);
  assert.match(prompt, /لا تخمني/);
});
