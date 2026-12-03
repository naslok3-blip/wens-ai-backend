(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const loginGate = $("loginGate");
  const app = $("assistantApp");
  const messages = $("messages");
  const form = $("chatForm");
  const input = $("messageInput");
  const sendButton = $("sendButton");
  const fileInput = $("fileInput");
  const tray = $("attachmentTray");
  const status = $("status");
  let conversationId = sessionStorage.getItem("wenstax-conversation") || "";
  let pendingAttachments = [];

  const documentTypes = {
    pdf: "application/pdf",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation"
  };

  async function api(path, body, method = "POST") {
    const response = await fetch(path, {
      method,
      credentials: "same-origin",
      headers: body === undefined ? {} : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store"
    });
    let data = {};
    try { data = await response.json(); } catch {}
    if (!response.ok) {
      const error = new Error(data.error || "حصل خطأ في الاتصال بالخادم.");
      error.status = response.status;
      throw error;
    }
    return data;
  }

  function setStatus(message, isError = false) {
    status.textContent = message || "";
    status.classList.toggle("error", Boolean(isError));
  }

  function isOfficialUrl(value) {
    try {
      const url = new URL(value);
      const host = url.hostname.toLowerCase().replace(/^www\./, "");
      return url.protocol === "https:" &&
        !url.username && !url.password &&
        (!url.port || url.port === "443") &&
        !/\.(?:pdf|docx?|xlsx?|pptx?|zip)$/i.test(url.pathname) &&
        ["eta.gov.eg", "mof.gov.eg", "incometax.gov.eg"].some(domain =>
          host === domain || host.endsWith("." + domain)
        );
    } catch { return false; }
  }

  function scrollToBottom() {
    messages.scrollTop = messages.scrollHeight;
  }

  function appendInlineFormatting(parent, value) {
    const source = String(value || "");
    const tokenPattern = /(\*\*[^*\n]+?\*\*|\x60[^\x60\n]+\x60)/g;
    let cursor = 0;
    for (const match of source.matchAll(tokenPattern)) {
      if (match.index > cursor) parent.append(document.createTextNode(source.slice(cursor, match.index)));
      const token = match[0];
      if (token.startsWith("**")) {
        const strong = document.createElement("strong");
        strong.textContent = token.slice(2, -2);
        parent.append(strong);
      } else {
        const code = document.createElement("code");
        code.textContent = token.slice(1, -1);
        parent.append(code);
      }
      cursor = match.index + token.length;
    }
    if (cursor < source.length) parent.append(document.createTextNode(source.slice(cursor)));
  }

  function renderAssistantText(target, value) {
    const normalized = String(value || "").replace(/\r\n?/g, "\n").trim();
    if (!normalized) return;
    const blocks = normalized.split(/\n{2,}/);
    for (const block of blocks) {
      const lines = block.split("\n").map(line => line.trimEnd());
      const first = lines[0].trim();
      if (lines.length === 1 && /^#{1,3}\s+/.test(first)) {
        const level = Math.min(3, first.match(/^#+/)[0].length);
        const heading = document.createElement("h" + level);
        appendInlineFormatting(heading, first.replace(/^#{1,3}\s+/, ""));
        target.append(heading);
        continue;
      }
      if (lines.length === 1 && /^---+$/.test(first)) {
        target.append(document.createElement("hr"));
        continue;
      }
      const unordered = lines.every(line => /^\s*[-*•]\s+/.test(line));
      const ordered = lines.every(line => /^\s*\d+[.)]\s+/.test(line));
      if (unordered || ordered) {
        const list = document.createElement(unordered ? "ul" : "ol");
        for (const line of lines) {
          const item = document.createElement("li");
          appendInlineFormatting(item, line.replace(unordered ? /^\s*[-*•]\s+/ : /^\s*\d+[.)]\s+/, ""));
          list.append(item);
        }
        target.append(list);
        continue;
      }
      const paragraph = document.createElement("p");
      lines.forEach((line, index) => {
        if (index) paragraph.append(document.createElement("br"));
        appendInlineFormatting(paragraph, line);
      });
      target.append(paragraph);
    }
  }

  function addMessage(text, who = "assistant", sources = [], attachmentNames = []) {
    const row = document.createElement("article");
    row.className = "message " + who;
    const bubble = document.createElement("div");
    bubble.className = "bubble";
    const body = document.createElement("div");
    body.className = "assistant-content";
    if (who === "assistant") renderAssistantText(body, text);
    else body.textContent = String(text || "");
    bubble.append(body);

    if (who === "user" && Array.isArray(attachmentNames) && attachmentNames.length) {
      const fileList = document.createElement("div");
      fileList.className = "attachment-tray";
      for (const name of attachmentNames.slice(0, 4)) {
        const chip = document.createElement("span");
        chip.className = "attachment-chip";
        chip.textContent = String(name || "مرفق");
        fileList.append(chip);
      }
      bubble.append(fileList);
    }

    const seenSources = new Set();
    const validSources = Array.isArray(sources) ? sources.filter(item => {
      if (!isOfficialUrl(item?.url) || !String(item?.title || "").trim()) return false;
      try {
        const canonical = new URL(item.url);
        canonical.hash = "";
        const key = canonical.href;
        if (seenSources.has(key)) return false;
        seenSources.add(key);
        return true;
      } catch { return false; }
    }).slice(0, 6) : [];

    if (who === "assistant" && validSources.length) {
      const list = document.createElement("details");
      list.className = "source-list";
      const heading = document.createElement("summary");
      heading.className = "source-title";
      heading.textContent = "عرض المصادر الحكومية الرسمية (" + validSources.length + ")";
      list.append(heading);
      const items = document.createElement("div");
      items.className = "source-items";
      for (const source of validSources) {
        const link = document.createElement("a");
        link.href = source.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = String(source.title).trim().slice(0, 180);
        const domain = document.createElement("small");
        const metadata = [
          source.publishedAt ? "نشر: " + String(source.publishedAt).slice(0, 40) : "",
          source.modifiedAt ? "تحديث: " + String(source.modifiedAt).slice(0, 40) : "",
          new URL(source.url).hostname
        ].filter(Boolean);
        domain.textContent = metadata.join(" · ");
        items.append(link, domain);
      }
      list.append(items);
      bubble.append(list);
    }
    row.append(bubble);
    messages.append(row);
    scrollToBottom();
    return row;
  }

  function renderTray() {
    tray.replaceChildren();
    tray.hidden = pendingAttachments.length === 0;
    for (const item of pendingAttachments) {
      const chip = document.createElement("span");
      chip.className = "attachment-chip";
      chip.textContent = item.name;
      tray.append(chip);
    }
  }

  function readDataUrl(fileOrBlob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("تعذّرت قراءة الملف من الجهاز."));
      reader.readAsDataURL(fileOrBlob);
    });
  }

  async function addFile(file) {
    if (!file) return;
    if (pendingAttachments.length >= 4) throw new Error("أقصى عدد للمرفقات 4 ملفات في الرسالة.");
    const extension = String(file.name.split(".").pop() || "").toLowerCase();

    if (file.type.startsWith("image/")) {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        throw new Error("الصورة لازم تكون JPG أو PNG أو WEBP.");
      }
      if (pendingAttachments.some(item => item.kind === "image")) {
        throw new Error("يمكن إرفاق صورة واحدة فقط في الرسالة.");
      }
      if (file.size > 4 * 1024 * 1024) throw new Error("حجم الصورة أكبر من 4 ميجابايت.");
      let blob = file;
      let mime = file.type;
      if (typeof createImageBitmap === "function") {
        try {
          const bitmap = await createImageBitmap(file);
          const scale = Math.min(1, 900 / Math.max(bitmap.width, bitmap.height));
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(bitmap.width * scale));
          canvas.height = Math.max(1, Math.round(bitmap.height * scale));
          const context = canvas.getContext("2d");
          if (!context) throw new Error("تعذّر تجهيز الصورة.");
          context.fillStyle = "#ffffff";
          context.fillRect(0, 0, canvas.width, canvas.height);
          context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
          bitmap.close?.();
          blob = await new Promise((resolve, reject) => {
            canvas.toBlob(value => value ? resolve(value) : reject(new Error("تعذّر ضغط الصورة.")), "image/jpeg", .88);
          });
          mime = "image/jpeg";
        } catch (error) {
          if (file.size > 2 * 1024 * 1024) throw error;
        }
      }
      const dataUrl = await readDataUrl(blob);
      pendingAttachments.push({
        kind: "image", name: file.name, type: mime,
        size: blob.size, data: dataUrl.split(",")[1]
      });
    } else if (documentTypes[extension]) {
      if (file.size > 8 * 1024 * 1024) throw new Error("حجم المستند أكبر من 8 ميجابايت.");
      const dataUrl = await readDataUrl(file);
      pendingAttachments.push({
        kind: "document", name: file.name, type: documentTypes[extension],
        size: file.size, data: dataUrl.split(",")[1]
      });
    } else if (["txt", "csv", "md"].includes(extension)) {
      if (file.size > 300 * 1024) throw new Error("ملف النص أكبر من 300 كيلوبايت.");
      const text = await file.text();
      if (text.length > 100000) throw new Error("النص المستخرج أكبر من الحد المسموح.");
      pendingAttachments.push({
        kind: "text", name: file.name, type: file.type || "text/plain",
        size: file.size, text
      });
    } else {
      throw new Error("الصيغ المتاحة: صورة، PDF، DOCX، XLSX، PPTX، TXT أو CSV.");
    }
    renderTray();
  }

  async function ensureConversation(restoreHistory = false) {
    if (conversationId) {
      if (!restoreHistory) return conversationId;
      try {
        const history = await api(
          "/api/conversations/" + encodeURIComponent(conversationId) + "/messages",
          undefined,
          "GET"
        );
        const rows = Array.isArray(history.messages) ? history.messages : [];
        if (rows.length) {
          messages.replaceChildren();
          for (const item of rows) {
            if (!["user", "assistant"].includes(item.role)) continue;
            addMessage(item.content, item.role);
          }
        }
        return conversationId;
      } catch (error) {
        if (error.status !== 404) throw error;
        conversationId = "";
        sessionStorage.removeItem("wenstax-conversation");
      }
    }
    const data = await api("/api/conversations", { title: "ونس للتيسيرات الضريبية" });
    conversationId = data.conversation.id;
    sessionStorage.setItem("wenstax-conversation", conversationId);
    return conversationId;
  }

  async function boot() {
    let data;
    try {
      data = await api("/api/auth/me", undefined, "GET");
    } catch (error) {
      app.hidden = true;
      loginGate.hidden = error.status === 401;
      if (error.status !== 401) {
        loginGate.hidden = true;
        app.hidden = false;
        setStatus(error.message, true);
      }
      return;
    }

    const user = data.user;
    if (!user || user.id === "guest") {
      app.hidden = true;
      loginGate.hidden = false;
      return;
    }

    loginGate.hidden = true;
    app.hidden = false;
    $("userLabel").textContent = "الحساب: " + String(user.name || user.email || "مستخدم ونس");
    try {
      await ensureConversation(true);
    } catch (error) {
      setStatus(error.message || "تعذّر تحميل المحادثة.", true);
    }
  }

  fileInput.addEventListener("change", async () => {
    setStatus("");
    for (const file of Array.from(fileInput.files || [])) {
      try { await addFile(file); }
      catch (error) { setStatus(error.message, true); }
    }
    fileInput.value = "";
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const message = input.value.trim();
    if (!message && !pendingAttachments.length) return;
    if (/\b\d{14}\b/.test(message)) {
      setStatus("من فضلك احذف الرقم المكوّن من 14 رقمًا قبل الإرسال. لا ترسل الرقم القومي أو أي رقم تعريف ضريبي.", true);
      return;
    }

    const attachments = pendingAttachments.slice();
    const originalMessage = message;
    const prompt = message || (attachments.some(item => item.kind === "image")
      ? "افحص الصورة المرفقة، واشرح ما يظهر فيها، ثم تحقق من أي قانون أو إجراء ضريبي مذكور من مصدر حكومي رسمي."
      : "اقرأ المرفق واشرح ما يتعلق بالتيسيرات الضريبية، وتحقق من أي معلومة قانونية من مصدر حكومي رسمي.");
    addMessage(prompt, "user", [], attachments.map(item => item.name));
    input.value = "";
    pendingAttachments = [];
    renderTray();
    sendButton.disabled = true;
    setStatus("ونس بتراجع المصادر الرسمية قبل صياغة الإجابة…");
    const pending = addMessage("جاري مراجعة المصادر الحكومية الرسمية…", "assistant");
    try {
      await ensureConversation();
      const requestBody = {
        message: prompt,
        attachments,
        deepThink: false,
        taxAssistantMode: true,
        conversationId
      };
      let data;
      try {
        data = await api("/api/chat", requestBody);
      } catch (error) {
        if (error.status !== 404 || !/المحادثة/.test(error.message)) throw error;
        conversationId = "";
        sessionStorage.removeItem("wenstax-conversation");
        await ensureConversation();
        requestBody.conversationId = conversationId;
        data = await api("/api/chat", requestBody);
      }
      pending.remove();
      addMessage(data.reply || "لم يصل رد من الخدمة.", "assistant", data.sources || []);
      const statusLine = (data.activity || []).find(item => item.label === "البحث في المواقع الخارجية");
      setStatus(statusLine?.status === "completed"
        ? "اكتمل البحث في المصادر الحكومية المتاحة."
        : "لم يتوفر دليل رسمي كافٍ لهذه الإجابة.");
    } catch (error) {
      pending.remove();
      input.value = originalMessage;
      pendingAttachments = attachments;
      renderTray();
      addMessage("تعذّر إكمال الطلب: " + error.message, "assistant");
      setStatus(error.message, true);
    } finally {
      sendButton.disabled = false;
      input.focus();
    }
  });

  document.querySelectorAll("[data-prompt]").forEach(button => {
    button.addEventListener("click", () => {
      input.value = button.dataset.prompt || "";
      input.focus();
    });
  });

  $("taxCaseForm").addEventListener("submit", event => {
    event.preventDefault();
    const fields = [
      ["طبيعة النشاط", $("caseActivity").value],
      ["الشكل القانوني", $("caseLegalForm").value],
      ["حجم الأعمال السنوي", $("caseTurnover").value],
      ["حالة التسجيل الضريبي", $("caseRegistration").value],
      ["نشاط استشارات مهنية", $("caseConsulting").value],
      ["المطلوب", $("caseGoal").value]
    ];
    if (fields.some(([, value]) => !String(value || "").trim())) {
      setStatus("كمّل الاختيارات العامة الأول علشان أجهز التشخيص.", true);
      return;
    }
    const summary = fields.map(([label, value]) => "- " + label + ": " + value).join("\\n");
    input.value = [
      "اعمل لي تقييمًا إرشاديًا مبدئيًا لموقفي الضريبي، وليس قرار قبول أو فتوى. استخدم البيانات العامة التالية فقط:",
      summary,
      "",
      "راجع المصادر الحكومية الرسمية السارية، وحدد ما ثبت وما لم يثبت، والشروط والاستثناءات والخطوات والمستندات والنماذج والالتزامات ذات الصلة. اذكر رقم القانون أو القرار ورقم المادة وتاريخ السريان فقط إذا ظهرت في النص الرسمي. لا تفترض انطباق النظام ولا تخمن أي شرط. لو في معلومة أساسية ناقصة، اسألني سؤالًا واحدًا عامًا دون طلب بيانات تعريف شخصية."
    ].join("\\n");
    form.requestSubmit();
    $("messages").scrollIntoView({ behavior: "smooth", block: "nearest" });
  });

  $("newChatButton").addEventListener("click", async () => {
    conversationId = "";
    sessionStorage.removeItem("wenstax-conversation");
    pendingAttachments = [];
    renderTray();
    messages.replaceChildren();
    addMessage("ابدأ سؤالك الجديد عن التيسيرات أو الإجراءات الضريبية. هعتمد على المصادر الحكومية الرسمية فقط.");
    try { await ensureConversation(); setStatus("بدأت محادثة جديدة."); }
    catch (error) { setStatus(error.message, true); }
  });

  input.addEventListener("input", () => {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 150) + "px";
  });

  boot();
})();
