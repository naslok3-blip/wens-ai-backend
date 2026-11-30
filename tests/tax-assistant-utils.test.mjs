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
  assert.equal(isOfficialTaxSourceUrl("https://www.mof.gov.eg/"), true);
  assert.equal(isOfficialTaxSourceUrl("https://media.mof.gov.eg/file"), true);
  assert.equal(isOfficialTaxSourceUrl("https://portal.incometax.gov.eg/"), true);
});

test("official tax source validation rejects lookalikes and unsafe URL forms", () => {
  assert.equal(isOfficialTaxSourceUrl("https://eta.gov.eg.example.com"), false);
  assert.equal(isOfficialTaxSourceUrl("https://fake-eta.gov.eg"), false);
  assert.equal(isOfficialTaxSourceUrl("http://eta.gov.eg"), false);
  assert.equal(isOfficialTaxSourceUrl("https://eta.gov.eg:8443/"), false);
  assert.equal(isOfficialTaxSourceUrl("https://user@eta.gov.eg/"), false);
  assert.equal(isOfficialTaxSourceUrl("javascript:alert(1)"), false);
});

test("tax search query includes the question and official source filter", () => {
  const query = buildTaxSearchQuery("شروط النظام الضريبي المبسط");
  assert.match(query, /شروط النظام الضريبي المبسط/);
  assert.match(query, /site:eta\.gov\.eg/);
  assert.match(query, /site:mof\.gov\.eg/);
});

test("tax evidence must contain only official, reviewed, readable HTML-page content", () => {
  const valid = {
    sources: [{ url: "https://eta.gov.eg/ar/home", title: "مصدر رسمي" }],
    reviewedPages: 1,
    results: "مراجعة مباشرة لصفحة المصدر: مصدر رسمي\nمحتوى الصفحة المستخرج: " + "نص رسمي ".repeat(40)
  };
  assert.equal(hasSufficientTaxEvidence(valid), true);
  assert.equal(hasSufficientTaxEvidence({
    ...valid,
    sources: [...valid.sources, { url: "https://tax-blog.example.com" }],
    reviewedPages: 2
  }), false);
  assert.equal(hasSufficientTaxEvidence({ ...valid, reviewedPages: 0 }), false);
  assert.equal(hasSufficientTaxEvidence({
    ...valid,
    results: "نص بحث قصير لا يثبت مراجعة صفحة المصدر " + "نص ".repeat(80)
  }), false);
  assert.equal(hasSufficientTaxEvidence({
    ...valid,
    sources: [{ url: "https://eta.gov.eg/home.pdf" }]
  }), false); // URL alone is not enough; worker must report a reviewed HTML page.
  assert.equal(hasSufficientTaxEvidence({ ...valid, error: "تعذر جلب الصفحة" }), false);
});

test("tax prompt contains non-binding and no-personal-id safeguards", () => {
  const prompt = buildTaxAssistantSystemPrompt();
  assert.match(prompt, /ليست فتوى/);
  assert.match(prompt, /الرقم القومي/);
  assert.match(prompt, /لا تخمني/);
});
