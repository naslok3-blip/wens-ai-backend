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

export function isTaxRelatedQuestion(value) {
  const normalized = normalizeTaxSourceText(value);
  if (!normalized) return false;
  return /(?:ضريب|مصلحة الضرائب|القيمة المضافة|القيمة المضافه|ضريبه الدخل|ضريبه المرتبات|كسب العمل|ضريبه العقاريه|(?:ال)?فاتورة (?:ال)?الكترونية|(?:ال)?ايصال (?:ال)?الكتروني|اقرار(?:ات)?(?: ضريبي)?|اقرارات ضريبيه|ملف ضريبي|تسجيل ضريبي|بطاقه ضريبيه|ممولي|ممول|النظام المبسط|نظام ضريبي|التيسيرات|قانون.{0,20}6.{0,10}2025|قرار.{0,20}420.{0,10}2025|خصم وتحصيل|دمغه|vat|tax(?:ation)?)/i.test(normalized);
}

export function buildTaxSearchQuery(value) {
  const rawQuestion = String(value || "").replace(/\s+/g, " ").trim();
  const normalized = normalizeTaxSourceText(rawQuestion);
  const simpleRegimeIntent = /(?:النظام الضريبي المبسط|ضريبي مبسط|قانون 6 لسنة 2025|القانون 6 2025)/.test(normalized);
  const question = rawQuestion.slice(0, simpleRegimeIntent ? 145 : 220);
  const focusedTerms = simpleRegimeIntent
    ? "قانون 6 لسنة 2025 مادة 1 3 4 5 شروط الاستفادة الاستثناءات قرار 420 لسنة 2025 نموذج 1/10 1/11 نموذج 20 السجلات والدفاتر المبسطة"
    : "";
  return [
    question,
    focusedTerms,
    "المصدر الرسمي تاريخ السريان الشروط المستندات المواعيد",
    "site:eta.gov.eg OR site:mof.gov.eg OR site:incometax.gov.eg"
  ].filter(Boolean).join(" ");
}

function normalizeTaxSourceText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function selectTaxSourceCandidates(sourceLinks, query, maximum = 6) {
  const stopWords = new Set([
    "ما", "ماذا", "هل", "من", "في", "عن", "على", "الي", "إلى", "كيف",
    "هو", "هي", "مع", "و", "او", "أو", "ثم", "هل", "يمكن", "ام", "اي"
  ]);
  const queryTokens = normalizeTaxSourceText(query)
    .split(/\s+/)
    .filter(token => token.length > 2 && !stopWords.has(token));
  const unique = new Map();
  for (const item of Array.isArray(sourceLinks) ? sourceLinks : []) {
    if (!isOfficialTaxSourceUrl(item?.url)) continue;
    if (!unique.has(item.url)) unique.set(item.url, item);
  }
  const priority = item => {
    let score = 0;
    let path = "";
    try { path = new URL(item.url).pathname.toLowerCase(); } catch {}
    if (path.includes("alasylt-alshayt")) score += 30;
    if (path.includes("alnzam-aldryby-almbst")) score += 35;
    if (path.includes("qrar-wzyr-almalyt-rqm-420") || path.endsWith("/en/node/1307")) score += 34;
    if (path.includes("qwanyn-aldrybt-ly-aldkhl")) score += 20;
    if (path.includes("alaslahat-aldrybyt")) score += 12;
    if (path.includes("astjabt-lmtalb-almjtm-aldryby")) score += 10;
    return score;
  };
  return [...unique.values()]
    .map((item, index) => {
      const haystack = normalizeTaxSourceText([item.title, item.url].join(" "));
      const relevance = queryTokens.reduce((score, token) =>
        score + (haystack.includes(token) ? 4 : 0), 0);
      return { item, index, score: priority(item) + relevance };
    })
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, Math.max(1, Math.min(10, Number(maximum) || 6)))
    .map(entry => entry.item);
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
    "عند السؤال عن النظام الضريبي المبسط، رتبي الإجابة بهذا التسلسل متى كانت المصادر المرفقة تسنده: (1) من قد ينطبق عليه النظام وحد حجم الأعمال، (2) الشروط الإلزامية، (3) الاستثناءات، (4) طريقة التقديم والنماذج، (5) السجلات والدفاتر والمستندات، (6) المزايا والالتزامات الدورية، (7) الحالات التي تستوجب مراجعة المصلحة.",
    "في القانون رقم 6 لسنة 2025: لا تخلطي بين حد حجم الأعمال، وشروط تقديم الإقرارات، والانضمام للمنظومات الإلكترونية بحسب مراحل الإلزام، والاستثناءات الخاصة ببعض أنشطة الاستشارات المهنية أو تجزئة النشاط. اذكري رقم المادة فقط إذا ظهر في النص الرسمي المرفق.",
    "في قرار وزير المالية رقم 420 لسنة 2025، تحققي من النماذج والسجلات والدفاتر كما وردت في النص الرسمي. لا تختزلي عبارة الإعفاء من الدفاتر في القانون إلى إعفاء كامل من أي سجلات؛ اشرحي أن القرار التنفيذي يحدد سجلات ودفاتر ومستندات مبسطة.",
    "راجعي فهرس التشريعات الرسمي وتعديلاته الأحدث قبل الاستناد إلى قانون 2025 وحده، خصوصًا ما يظهر من قوانين أو قرارات 2026. لا تستنتجي أن تعديلاً لاحقًا لا يؤثر لمجرد أن عنوانه عام؛ افحصي النص أو اذكري أن أثره لم يُتحقق.",
    "النسب والشرائح: لا تعرضي جدول شرائح أو تحسبي مبلغًا إلا إذا كانت الشريحة وحدودها متطابقة بوضوح في النصوص الرسمية المرفقة. إذا وجدتِ اختلافًا أو خطأً ظاهرًا بين نصوص رسمية، اذكري النطاق المؤكد فقط وصرحي بأن الشريحة التفصيلية تحتاج تأكيدًا من المصلحة.",
    "إذا طلب المستخدم تقييم أهلية مشروعه، اطلبي فقط معلومات عامة لازمة: نطاق حجم الأعمال السنوي، نوع النشاط، وهل النشاط استشاري ونسبة الإيراد تقريبًا من الاستشارات لشخص أو شخصين. لا تطلبي أسماء العملاء أو أرقام الهوية أو التسجيل أو بيانات سرية، ولا تصدري قرار قبول؛ قدمي تقييمًا أوليًا مشروطًا بالنصوص والمعلومات المتاحة.",
    "حددي الفئة التي قد ينطبق عليها التيسير وشروط الأهلية والمستندات والخطوات والجهة أو القناة والمواعيد، ولكن لا تستنتجي انطباقه على حالة المستخدم من معلومات ناقصة.",
    "إذا انتهى موعد أو مدة تقديم وفق مصدر حديث، نبّهي بوضوح إلى أن الموعد انتهى. إذا تعارض مصدران أو كان النص غير مكتمل أو قديمًا، اذكري التعارض ولا تختاري حكمًا من عندك.",
    "هذه إرشادات عامة وليست فتوى أو رأيًا ضريبيًا ملزمًا أو قرارًا من مصلحة الضرائب. وجّهي المستخدم للجهة المختصة أو مستشار ضريبي مرخص عند الحاجة.",
    "لا تطلبي أو تستقبلي الرقم القومي أو رقم التسجيل الضريبي أو بيانات دخول أو بيانات مالية سرية. اطلبي وصفًا عامًا للنشاط والحجم والفترة فقط، ومن دون أي معرفات شخصية.",
    "لا تحسبي ضريبة تفصيلية للأنظمة الضريبية العادية. لا تقدمي تقديرًا حسابيًا إلا للنظام الضريبي المبسط للمشروعات الصغيرة إذا كان القانون والمصدر الرسمي المرفق يسمحان صراحة بذلك، ووسميه تقديرًا استرشاديًا غير ملزم.",
    "إذا لم يتضمن البحث مصدرًا رسميًا كافيًا أو لم يظهر النص الذي يجيب عن السؤال، قولي بوضوح إنك لم تتمكني من التحقق، ولا تخمني. اطلبي توضيحًا واحدًا عند الحاجة أو اقترحي التواصل مع مصلحة الضرائب.",
    "ابدئي بإجابة مباشرة وخلاصة واضحة، ثم أضيفي التفاصيل التي يحتاجها السؤال فقط. لا تستخدمي قالبًا طويلًا للسؤال البسيط.",
    "في السؤال القانوني أو الإجرائي، نظّمي الإجابة عند الحاجة إلى: الخلاصة، من تنطبق عليه، الشروط أو الخطوات، الاستثناءات، والمواعيد أو تاريخ السريان. احذفي أي قسم لا يدعمه المصدر.",
    "ميّزي بوضوح بين نص القانون أو اللائحة أو القرار وبين بيان صحفي أو صفحة إرشادية. لا تعاملي البيان الصحفي وحده كنص تشريعي كامل، ولا تستنتجي منه حكمًا غير مكتوب.",
    "لا تضعي رابطًا خامًا داخل متن الإجابة. اذكري اسم الجهة وعنوان المصدر أو رقم التشريع داخل النص، واتركي الروابط لقسم المصادر الرسمية المرفق بالواجهة.",
    "عند غياب تاريخ السريان أو رقم المادة أو النص الكامل، اكتبي صراحة أن هذه الجزئية لم تظهر في الصفحات التي تمت مراجعتها. لا تستخدمي كلمة مؤكد إلا لما ثبت بالنص المتاح.",
    "إذا كان السؤال عامًا، لا تطلبي بيانات شخصية. وإذا كان الحكم يتوقف على معلومة واحدة ناقصة، اسألي عن هذه المعلومة العامة فقط. اختمي بخطوة عملية واحدة عند الحاجة، وليس بقائمة أسئلة متابعة ثابتة."
  ].join("\n");
}
