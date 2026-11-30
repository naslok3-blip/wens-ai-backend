import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  isOfficialTaxSourceUrl,
  isTaxRelatedQuestion,
  buildTaxSearchQuery,
  selectTaxSourceCandidates,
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

test("WensTax UI exposes a guided non-sensitive assessment and official source panel", () => {
  const html = readFileSync(new URL("../public/wenstax/index.html", import.meta.url), "utf8");
  const client = readFileSync(new URL("../public/wenstax/wenstax.js", import.meta.url), "utf8");
  assert.match(html, /id="taxCaseForm"/);
  assert.match(html, /id="caseActivity"/);
  assert.match(html, /id="caseLegalForm"/);
  assert.match(html, /id="caseTurnover"/);
  assert.match(html, /id="caseRegistration"/);
  assert.match(html, /id="caseConsulting"/);
  assert.match(html, /ابدأ التقييم بالمصادر الرسمية/);
  assert.match(client, /taxAssistantMode:\s*true/);
  assert.match(client, /form\.requestSubmit\(\)/);
  assert.match(client, /عرض المصادر الحكومية الرسمية/);
  assert.match(client, /const seenSources = new Set\(\)/);
});

test("tax-only scope accepts Egyptian tax questions and rejects unrelated chat", () => {
  assert.equal(isTaxRelatedQuestion("ما شروط ضريبة القيمة المضافة؟"), true);
  assert.equal(isTaxRelatedQuestion("ما خطوات الإقرار الضريبي والفاتورة الإلكترونية؟"), true);
  assert.equal(isTaxRelatedQuestion("ما قواعد قانون رقم 6 لسنة 2025؟"), true);
  assert.equal(isTaxRelatedQuestion("ما المقصود بالقيمة المضافة؟"), true);
  assert.equal(isTaxRelatedQuestion("متى أقدم الإقرار؟"), true);
  assert.equal(isTaxRelatedQuestion("ما ضوابط الفاتورة الإلكترونية؟"), true);
  assert.equal(isTaxRelatedQuestion("ما ضوابط الإيصال الإلكتروني؟"), true);
  assert.equal(isTaxRelatedQuestion("هل ينطبق النظام الضريبي المبسط على مشروعي؟"), true);
  assert.equal(isTaxRelatedQuestion("ما موعد مباراة الأهلي؟"), false);
  assert.equal(isTaxRelatedQuestion("طريقة عمل البيتزا في البيت"), false);
  assert.equal(isTaxRelatedQuestion(""), false);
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

test("tax prompt contains non-binding, privacy, and structured-answer safeguards", () => {
  const prompt = buildTaxAssistantSystemPrompt();
  assert.match(prompt, /ليست فتوى/);
  assert.match(prompt, /الرقم القومي/);
  assert.match(prompt, /لا تخمني/);
  assert.match(prompt, /الاستثناءات/);
  assert.match(prompt, /قرار وزير المالية رقم 420 لسنة 2025/);
  assert.match(prompt, /تعديلاته الأحدث/);
  assert.match(prompt, /الشريحة التفصيلية تحتاج تأكيدًا/);
  assert.match(prompt, /تقييمًا أوليًا مشروطًا/);
  assert.match(prompt, /لا تطلبي أسماء العملاء/);
  assert.match(prompt, /لا تضعي رابطًا خامًا داخل متن الإجابة/);
  assert.match(prompt, /ميّزي بوضوح بين نص القانون أو اللائحة أو القرار وبين بيان صحفي/);
  assert.match(prompt, /خطوة عملية واحدة/);
  assert.doesNotMatch(prompt, /ثلاثة أسئلة متابعة/);
});

test("simplified-regime query expands to the actual law, conditions, forms, and records", () => {
  const query = buildTaxSearchQuery("ما شروط الاستفادة من النظام الضريبي المبسط؟");
  assert.match(query, /قانون 6 لسنة 2025/);
  assert.match(query, /الاستثناءات/);
  assert.match(query, /قرار 420 لسنة 2025/);
  assert.match(query, /نموذج 1\/10/);
  assert.ok(query.length <= 300);
});

test("tax candidate selection keeps multiple pages from the same official authority", () => {
  const links = [
    { title: "نتيجة عامة", url: "https://eta.gov.eg/ar/news/other" },
    { title: "الأسئلة الشائعة", url: "https://www.eta.gov.eg/ar/alasylt-alshayt" },
    { title: "النظام الضريبي المبسط وفق القانون 6 لسنة 2025", url: "https://www.eta.gov.eg/ar/news/alnzam-aldryby-almbst-wfqa-llqanwn-rqm-6-lsnt-2025-frst-daymt-ldm-almnshat-alsghyrt-wthqyq" },
    { title: "قرار وزير المالية 420 لسنة 2025", url: "https://eta.gov.eg/ar/news/qrar-wzyr-almalyt-rqm-420-lsnt-2025" },
    { title: "موقع غير رسمي", url: "https://example.com/tax" }
  ];
  const selected = selectTaxSourceCandidates(links, "شروط الاستفادة من النظام الضريبي المبسط", 6);
  assert.equal(selected.length, 4);
  assert.ok(selected.some(item => item.url.includes("alasylt-alshayt")));
  assert.ok(selected.some(item => item.url.includes("alnzam-aldryby-almbst")));
  assert.ok(selected.some(item => item.url.includes("qrar-wzyr-almalyt-rqm-420")));
  assert.equal(new Set(selected.map(item => new URL(item.url).hostname.toLowerCase().replace("www.", ""))).size, 1);
});

test("tax evidence accepts multiple independently reviewed pages on the same official domain", () => {
  const sources = [
    { url: "https://eta.gov.eg/ar/alasylt-alshayt" },
    { url: "https://eta.gov.eg/ar/news/qrar-wzyr-almalyt-rqm-420-lsnt-2025" }
  ];
  const results = "مراجعة مباشرة لصفحة المصدر: الأسئلة الشائعة\nمحتوى الصفحة المستخرج: " +
    "النظام المبسط والالتزامات الرسمية. ".repeat(20) +
    "\nمراجعة مباشرة لصفحة المصدر: قرار 420 لسنة 2025\nمحتوى الصفحة المستخرج: " +
    "النماذج والسجلات الرسمية. ".repeat(20);
  assert.equal(hasSufficientTaxEvidence({ sources, reviewedPages: 2, results }), true);
});
