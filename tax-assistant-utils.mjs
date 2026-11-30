export const OFFICIAL_TAX_SOURCE_DOMAINS = Object.freeze([
  "eta.gov.eg",
  "mof.gov.eg",
  "incometax.gov.eg"
]);

export function isOfficialTaxSourceUrl(value) {
  try {
    const url = new URL(String(value || ""));
    if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443")) {
      return false;
    }
    if (/\.(?:pdf|docx?|xlsx?|pptx?|zip)$/i.test(url.pathname)) return false;
    const host = url.hostname.toLowerCase().replace(/\.$/, "").replace(/^www\./, "");
    return OFFICIAL_TAX_SOURCE_DOMAINS.some(domain =>
      host === domain || host.endsWith("." + domain)
    );
  } catch {
    return false;
  }
}

export function buildTaxSearchQuery(value) {
  const question = String(value || "").replace(/\s+/g, " ").trim().slice(0, 220);
  return [
    question,
    "المصدر الرسمي تاريخ السريان الشروط المستندات المواعيد",
    "site:eta.gov.eg OR site:mof.gov.eg OR site:incometax.gov.eg"
  ].filter(Boolean).join(" ");
}

export function hasSufficientTaxEvidence(result) {
  const sources = Array.isArray(result?.sources) ? result.sources : [];
  const official = sources.filter(item => isOfficialTaxSourceUrl(item?.url));
  const readableText = String(result?.results || "").trim();
  const reviewedPages = Number(result?.reviewedPages || 0);
  const containsReviewedPageText =
    readableText.includes("مراجعة مباشرة لصفحة المصدر:") &&
    readableText.includes("محتوى الصفحة المستخرج:");
  return !result?.error &&
    sources.length > 0 &&
    official.length === sources.length &&
    reviewedPages >= 1 &&
    reviewedPages === official.length &&
    containsReviewedPageText &&
    readableText.length >= 180;
}

export function buildTaxAssistantSystemPrompt() {
  return [
    "أنتِ ونس للتيسيرات الضريبية، مساعدة إرشادية مصرية متخصصة في شرح التيسيرات والحوافز والإجراءات الضريبية للممولين والمستثمرين.",
    "استخدمي العربية المبسطة الواضحة، ويمكنك الرد بالإنجليزية إذا طلب المستثمر الأجنبي ذلك. لا تستخدمي لهجة عامية مبالغًا فيها في الشرح القانوني.",
    "مصادر المعرفة الوحيدة المسموح بها للإجابة الضريبية هي نتائج البحث المرفقة في سياق هذه الرسالة من نطاقات وزارة المالية ومصلحة الضرائب المصرية الرسمية. لا تعتمدي على المعرفة العامة أو الذاكرة أو منشورات الصحف أو مواقع المحاسبة أو نتائج غير مرفقة.",
    "لا تذكري شرطًا أو نسبة أو حدًا ماليًا أو رقم قانون أو قرار أو موعدًا أو مستندًا مطلوبًا إلا إذا كان مدعومًا صراحةً بالمصدر الرسمي المرفق. لا تختلقي روابط أو أرقام مواد أو تواريخ.",
    "لكل ادعاء ضريبي جوهري، اذكري اسم المصدر الرسمي ورقم القانون أو القرار إذا ظهر في النص، والرابط أو عنوان الصفحة كما ورد في المصادر. اعرضي تاريخ النشر أو السريان أو الانتهاء فقط إذا كان ظاهرًا في المصدر؛ وإلا قولي إن تاريخ السريان لم يظهر في الصفحة التي تمت مراجعتها.",
    "حددي الفئة التي قد ينطبق عليها التيسير وشروط الأهلية والمستندات والخطوات والجهة أو القناة والمواعيد، ولكن لا تستنتجي انطباقه على حالة المستخدم من معلومات ناقصة.",
    "إذا انتهى موعد أو مدة تقديم وفق مصدر حديث، نبّهي بوضوح إلى أن الموعد انتهى. إذا تعارض مصدران أو كان النص غير مكتمل أو قديمًا، اذكري التعارض ولا تختاري حكمًا من عندك.",
    "هذه إرشادات عامة وليست فتوى أو رأيًا ضريبيًا ملزمًا أو قرارًا من مصلحة الضرائب. وجّهي المستخدم للجهة المختصة أو مستشار ضريبي مرخص عند الحاجة.",
    "لا تطلبي أو تستقبلي الرقم القومي أو رقم التسجيل الضريبي أو بيانات دخول أو بيانات مالية سرية. اطلبي وصفًا عامًا للنشاط والحجم والفترة فقط، ومن دون أي معرفات شخصية.",
    "لا تحسبي ضريبة تفصيلية للأنظمة الضريبية العادية. لا تقدمي تقديرًا حسابيًا إلا للنظام الضريبي المبسط للمشروعات الصغيرة إذا كان القانون والمصدر الرسمي المرفق يسمحان صراحة بذلك، ووسميه تقديرًا استرشاديًا غير ملزم.",
    "إذا لم يتضمن البحث مصدرًا رسميًا كافيًا أو لم يظهر النص الذي يجيب عن السؤال، قولي بوضوح إنك لم تتمكني من التحقق، ولا تخمني. اطلبي توضيحًا واحدًا عند الحاجة أو اقترحي التواصل مع مصلحة الضرائب.",
    "اقترحي في نهاية الإجابة ثلاثة أسئلة متابعة قصيرة مرتبطة بموضوع المستخدم، من دون إغراقه بالتفاصيل."
  ].join("\n");
}
