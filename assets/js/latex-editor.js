// LaTeX message editor (/messages/latex/): write LaTeX, see the PDF, send it to my e-mail.
//
// - Editor: CodeMirror 5 (assets/vendor/codemirror-*), LaTeX highlighting, brackets, search
//   (Ctrl/Cmd-F), comments (Ctrl/Cmd-/), completion of commands (type "\"), a toolbar and a
//   palette of math symbols. The text is kept in this browser (localStorage) while one types.
// - Compilation: the LaTeX-on-HTTP service (TeX Live, pdfLaTeX / XeLaTeX / LuaLaTeX, every
//   package), so nothing heavy runs on the reader's computer or phone. It is a free public service
//   with a fair-use quota per IP (https://latex.ytotech.com/docs/api/rate-limiting/: 6 a minute,
//   40 an hour, 150 a day; insisting after a refusal leads to a ban of up to a day). So: one request
//   at a time, at least MIN_INTERVAL apart, at most HOUR_CAP an hour and DAY_CAP a day (counted in
//   this browser), automatic compilation off unless turned on (then at most every AUTO_INTERVAL),
//   and no retry after a refusal:
//   the editor waits for the time the service asks (Retry-After) and says until when.
//   "% !TEX program = xelatex" (or lualatex) in the first lines chooses the engine, as in Overleaf.
// - Preview: PDF.js (from the CDN, as on the cv page) draws only the pages on screen, at a bounded
//   resolution, and at most MAX_PAGES pages: long documents cannot exhaust a phone's memory.
// - Sending: assets/js/messages-send.js, as the contact form: straight to my e-mail through my own
//   mailer (tools/messages-mailer.gs, a Google Apps Script in my Google account), with message.pdf
//   and message.tex attached; name and e-mail are optional. While the mailer is not set up, the
//   visitor's e-mail program opens instead, after the PDF and the source were downloaded to attach.
// The request to the compiler is multipart (no custom header), so the browser sends it without a
// CORS preflight: when the service refuses (429), its answer can still be read and explained.
(function () {
  const COMPILE_URL = "https://latex.ytotech.com/builds/sync";
  const PDFJS = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build/";
  const ENGINES = { pdflatex: "pdfLaTeX", xelatex: "XeLaTeX", lualatex: "LuaLaTeX" };
  const MAX_SOURCE = 200000; // characters
  const MAX_PDF = 20 * 1024 * 1024; // bytes, for the preview
  const MAX_ATTACHMENT = 5 * 1024 * 1024; // bytes, for the e-mail
  const MAX_PAGES = 60;
  const MAX_CANVAS_WIDTH = 1800; // pixels
  const AUTO_DELAY = 4000; // ms of quiet typing before an automatic compilation
  const AUTO_INTERVAL = 60000; // ms between two automatic compilations
  const MIN_INTERVAL = 10000; // ms between two requests to the compiler (6 a minute at most)
  const HOUR_CAP = 30; // requests per rolling hour (the service allows 40)
  const DAY_CAP = 120; // requests per rolling day (the service allows 150)
  const MAX_WAIT = 15000; // ms a requested compilation may wait for its turn
  const TIMEOUT = 90000; // ms
  const STORE = "latex-message-v1";
  const QUOTA_STORE = "latex-compile-quota-v1";
  const AUTO_STORE = "latex-auto-compile-v2"; // "on" only when the reader turned automatic compilation on
  const INLINE_SOURCE_LIMIT = 40000; // characters of source also written in the e-mail body
  const TEX_NAME = "message.tex"; // the main document, for the compiler and the e-mail

  // ------------------------------------------------------------------ symbols and snippets
  // "@@" marks where the cursor (or the selected text) goes.
  const SYMBOLS = {
    Greek: [
      ["α", "\\alpha"], ["β", "\\beta"], ["γ", "\\gamma"], ["δ", "\\delta"], ["ϵ", "\\epsilon"], ["ε", "\\varepsilon"],
      ["ζ", "\\zeta"], ["η", "\\eta"], ["θ", "\\theta"], ["ϑ", "\\vartheta"], ["ι", "\\iota"], ["κ", "\\kappa"],
      ["λ", "\\lambda"], ["μ", "\\mu"], ["ν", "\\nu"], ["ξ", "\\xi"], ["π", "\\pi"], ["ρ", "\\rho"], ["σ", "\\sigma"],
      ["τ", "\\tau"], ["υ", "\\upsilon"], ["ϕ", "\\phi"], ["φ", "\\varphi"], ["χ", "\\chi"], ["ψ", "\\psi"], ["ω", "\\omega"],
      ["Γ", "\\Gamma"], ["Δ", "\\Delta"], ["Θ", "\\Theta"], ["Λ", "\\Lambda"], ["Ξ", "\\Xi"], ["Π", "\\Pi"],
      ["Σ", "\\Sigma"], ["Υ", "\\Upsilon"], ["Φ", "\\Phi"], ["Ψ", "\\Psi"], ["Ω", "\\Omega"],
    ],
    Operators: [
      ["±", "\\pm"], ["∓", "\\mp"], ["×", "\\times"], ["÷", "\\div"], ["·", "\\cdot"], ["∘", "\\circ"], ["⊗", "\\otimes"],
      ["⊕", "\\oplus"], ["∗", "\\ast"], ["†", "^\\dagger"], ["∇", "\\nabla"], ["∂", "\\partial"], ["∑", "\\sum_{@@}^{}"],
      ["∏", "\\prod_{@@}^{}"], ["∫", "\\int_{@@}^{}"], ["∮", "\\oint"], ["∬", "\\iint"], ["∞", "\\infty"], ["ℏ", "\\hbar"],
      ["ℓ", "\\ell"], ["∧", "\\wedge"], ["∨", "\\vee"], ["□", "\\Box"],
    ],
    Relations: [
      ["≠", "\\neq"], ["≈", "\\approx"], ["≡", "\\equiv"], ["∼", "\\sim"], ["≃", "\\simeq"], ["≅", "\\cong"], ["∝", "\\propto"],
      ["≤", "\\leq"], ["≥", "\\geq"], ["≪", "\\ll"], ["≫", "\\gg"], ["∈", "\\in"], ["∉", "\\notin"], ["⊂", "\\subset"],
      ["⊆", "\\subseteq"], ["∪", "\\cup"], ["∩", "\\cap"], ["∅", "\\emptyset"], ["∀", "\\forall"], ["∃", "\\exists"],
      ["¬", "\\neg"], ["⊥", "\\perp"], ["∥", "\\parallel"],
    ],
    Arrows: [
      ["→", "\\to"], ["←", "\\leftarrow"], ["↔", "\\leftrightarrow"], ["⇒", "\\Rightarrow"], ["⇐", "\\Leftarrow"],
      ["⇔", "\\Leftrightarrow"], ["↦", "\\mapsto"], ["↑", "\\uparrow"], ["↓", "\\downarrow"], ["⟶", "\\longrightarrow"],
      ["⟹", "\\Longrightarrow"], ["↪", "\\hookrightarrow"],
    ],
    Structures: [
      ["a⁄b", "\\frac{@@}{}"], ["√x", "\\sqrt{@@}"], ["xⁿ", "^{@@}"], ["xₙ", "_{@@}"], ["x̂", "\\hat{@@}"], ["x̄", "\\bar{@@}"],
      ["x⃗", "\\vec{@@}"], ["ẋ", "\\dot{@@}"], ["ẍ", "\\ddot{@@}"], ["x̃", "\\tilde{@@}"], ["(·)", "\\left( @@ \\right)"],
      ["[·]", "\\left[ @@ \\right]"], ["{·}", "\\left\\{ @@ \\right\\}"], ["⟨·⟩", "\\langle @@ \\rangle"], ["|·|", "\\lvert @@ \\rvert"],
      ["‖·‖", "\\lVert @@ \\rVert"], ["lim", "\\lim_{@@}"], ["( )", "\\begin{pmatrix}\n  @@ & \\\\\n   & \n\\end{pmatrix}"],
      ["{ cases", "\\begin{cases}\n  @@ & \\text{if } \\\\\n   & \\text{otherwise}\n\\end{cases}"],
    ],
    "Sets & functions": [
      ["ℝ", "\\mathbb{R}"], ["ℂ", "\\mathbb{C}"], ["ℕ", "\\mathbb{N}"], ["ℤ", "\\mathbb{Z}"], ["ℚ", "\\mathbb{Q}"],
      ["𝒪", "\\mathcal{@@}"], ["𝐯", "\\mathbf{@@}"], ["rm", "\\mathrm{@@}"], ["sin", "\\sin"], ["cos", "\\cos"],
      ["tan", "\\tan"], ["log", "\\log"], ["ln", "\\ln"], ["exp", "\\exp"], ["det", "\\det"], ["Tr", "\\operatorname{Tr}"],
    ],
    Physics: [
      ["⟨ψ|", "\\langle @@ \\rvert"], ["|ψ⟩", "\\lvert @@ \\rangle"], ["⟨φ|ψ⟩", "\\langle @@ \\vert  \\rangle"],
      ["∂/∂x", "\\frac{\\partial @@}{\\partial }"], ["d/dx", "\\frac{\\mathrm{d} @@}{\\mathrm{d} }"], ["∇·", "\\nabla \\cdot"],
      ["∇×", "\\nabla \\times"], ["g_μν", "g_{\\mu\\nu}"], ["Γ^λ_μν", "\\Gamma^{\\lambda}_{\\mu\\nu}"], ["R_μν", "R_{\\mu\\nu}"],
      ["T^μν", "T^{\\mu\\nu}"], ["dx⊗dx", "\\mathrm{d}x \\otimes \\mathrm{d}x"],
    ],
  };

  const TOOLS = {
    bold: "\\textbf{@@}",
    italic: "\\emph{@@}",
    section: "\\section{@@}",
    itemize: "\\begin{itemize}\n  \\item @@\n\\end{itemize}",
    enumerate: "\\begin{enumerate}\n  \\item @@\n\\end{enumerate}",
    inline: "\\( @@ \\)",
    equation: "\\begin{equation}\n  @@\n\\end{equation}",
    align: "\\begin{align}\n  @@ &=  \\\\\n    &= \n\\end{align}",
    table: "\\begin{tabular}{lcr}\n  \\hline\n  @@ & b & c \\\\\n  d & e & f \\\\\n  \\hline\n\\end{tabular}",
    link: "\\href{https://@@}{text}",
  };

  // completion of commands: the symbols, the snippets and common commands
  const COMMON = [
    "\\section{@@}", "\\subsection{@@}", "\\subsubsection{@@}", "\\paragraph{@@}", "\\textbf{@@}", "\\textit{@@}",
    "\\emph{@@}", "\\underline{@@}", "\\texttt{@@}", "\\textsc{@@}", "\\item ", "\\label{@@}", "\\ref{@@}", "\\eqref{@@}",
    "\\cite{@@}", "\\footnote{@@}", "\\url{@@}", "\\href{@@}{}", "\\usepackage{@@}", "\\documentclass{@@}", "\\title{@@}",
    "\\author{@@}", "\\date{@@}", "\\maketitle", "\\newpage", "\\newline", "\\noindent", "\\hspace{@@}", "\\vspace{@@}",
    "\\quad", "\\qquad", "\\left", "\\right", "\\dfrac{@@}{}", "\\tfrac{@@}{}", "\\text{@@}", "\\mathrm{@@}",
    "\\mathbf{@@}", "\\mathbb{@@}", "\\mathcal{@@}", "\\mathfrak{@@}", "\\operatorname{@@}", "\\boldsymbol{@@}",
    "\\begin{itemize}\n  \\item @@\n\\end{itemize}", "\\begin{enumerate}\n  \\item @@\n\\end{enumerate}",
    "\\begin{equation}\n  @@\n\\end{equation}", "\\begin{align}\n  @@\n\\end{align}", "\\begin{center}\n  @@\n\\end{center}",
    "\\begin{figure}[h]\n  \\centering\n  @@\n  \\caption{}\n\\end{figure}", "\\begin{tabular}{@@}\n\\end{tabular}",
    "\\begin{abstract}\n  @@\n\\end{abstract}", "\\begin{document}\n@@\n\\end{document}", "\\end{@@}", "\\begin{@@}",
  ];
  const COMMANDS = (() => {
    const seen = new Map();
    const add = (snippet, glyph) => {
      const name = snippet.match(/^\\[a-zA-Z]+(\{[a-zA-Z*]+\})?/);
      if (!name) return;
      const key = name[0].startsWith("\\begin{") || name[0] === "\\begin" ? name[0] : name[0].replace(/\{.*$/, "");
      if (!seen.has(key)) seen.set(key, { text: key, snippet, glyph });
    };
    COMMON.forEach((s) => add(s));
    Object.values(SYMBOLS).flat().forEach(([glyph, snippet]) => add(snippet, glyph));
    return [...seen.values()].sort((a, b) => a.text.localeCompare(b.text));
  })();

  // ------------------------------------------------------------------ helpers
  const $ = (selector, root = document) => root.querySelector(selector);
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const kb = (bytes) => (bytes > 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} kB`);

  function magicEngine(source) {
    const head = source.split("\n", 8).join("\n");
    const m = head.match(/%\s*!\s*TEX\s+(?:TS-)?program\s*=\s*(pdflatex|xelatex|lualatex)/i);
    return m ? m[1].toLowerCase() : null;
  }

  let pdfjsPromise = null;
  function pdfjs() {
    if (!pdfjsPromise) {
      pdfjsPromise = import(`${PDFJS}pdf.min.mjs`).then((lib) => {
        lib.GlobalWorkerOptions.workerSrc = `${PDFJS}pdf.worker.min.mjs`;
        return lib;
      });
      pdfjsPromise.catch(() => (pdfjsPromise = null));
    }
    return pdfjsPromise;
  }

  // fair-use bookkeeping (in this browser): times of the requests of the last day, and a pause
  // asked by the service after a refusal
  function quota() {
    let q;
    try { q = JSON.parse(localStorage.getItem(QUOTA_STORE) || "null"); } catch (e) { q = null; }
    q = q && Array.isArray(q.times) ? q : { times: [], blockedUntil: 0 };
    const now = Date.now();
    q.times = q.times.filter((t) => typeof t === "number" && now - t < 86400000 && t <= now + 1000);
    return q;
  }
  function saveQuota(q) {
    try { localStorage.setItem(QUOTA_STORE, JSON.stringify(q)); } catch (e) { /* storage disabled */ }
  }
  // when the next request may go, and how many are left this hour
  function budget(auto) {
    const q = quota();
    const now = Date.now();
    const hour = q.times.filter((t) => now - t < 3600000);
    const last = q.times.length ? Math.max(...q.times) : 0;
    let next = Math.max(q.blockedUntil || 0, last + (auto ? AUTO_INTERVAL : MIN_INTERVAL));
    if (hour.length >= HOUR_CAP) next = Math.max(next, Math.min(...hour) + 3600000);
    if (q.times.length >= DAY_CAP) next = Math.max(next, Math.min(...q.times) + 86400000);
    return { next, left: Math.max(0, HOUR_CAP - hour.length), banned: (q.blockedUntil || 0) > now };
  }
  const clock = (t) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  // ------------------------------------------------------------------ the editor
  document.addEventListener("DOMContentLoaded", () => {
    const app = $(".latex-app");
    if (!app || !window.CodeMirror) return;
    const textarea = $("#latex-source", app);
    const engineSelect = $("#latex-engine", app);
    const templateSelect = $("#latex-template", app);
    const autoBox = $("#latex-auto", app);
    const statusEl = $(".latex-status", app);
    const pagesEl = $(".latex-pages", app);
    const pageInfo = $(".latex-pageinfo", app);
    const logEl = $(".latex-log", app);
    const logList = $(".latex-log-list", app);
    const logFull = $(".latex-log-full", app);
    const mainEl = $(".latex-main", app);
    const symbolsEl = $(".latex-symbols", app);
    const sendPanel = $(".latex-send", app);
    const sendForm = $("#latex-send-details", app);
    const sendStatus = $(".latex-send-status", app);
    const counter = $(".latex-count", app);
    const coarse = window.matchMedia("(pointer: coarse)").matches;

    const state = {
      inflight: false, queued: false, timer: null,
      pdf: null, pdfBlob: null, compiledSource: null, compiledEngine: null, docId: 0,
      zoom: 1, observer: null, renderTasks: new Set(),
    };

    // templates and engines
    const templates = window.LATEX_TEMPLATES || [];
    templateSelect.innerHTML = `<option value="">Start from a template…</option>${templates.map((t) => `<option value="${esc(t.id)}">${esc(t.label)}</option>`).join("")}`;
    engineSelect.innerHTML = Object.entries(ENGINES).map(([k, v]) => `<option value="${k}">${v}</option>`).join("");

    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(STORE) || "null"); } catch (e) { saved = null; }
    const first = saved && typeof saved.source === "string" ? saved : templates[0] || { source: "", engine: "pdflatex" };
    textarea.value = first.source;
    engineSelect.value = ENGINES[first.engine] ? first.engine : "pdflatex";

    const cm = window.CodeMirror.fromTextArea(textarea, {
      mode: "stex",
      lineNumbers: true,
      lineWrapping: true,
      matchBrackets: true,
      autoCloseBrackets: "()[]{}",
      styleActiveLine: true,
      indentUnit: 2,
      tabSize: 2,
      spellcheck: false,
      autocorrect: false,
      autocapitalize: false,
      inputStyle: coarse ? "contenteditable" : "textarea",
      extraKeys: {
        "Ctrl-Enter": () => compile(true),
        "Cmd-Enter": () => compile(true),
        "Ctrl-S": () => compile(true),
        "Cmd-S": () => compile(true),
        "Ctrl-/": "toggleComment",
        "Cmd-/": "toggleComment",
        "Ctrl-B": () => insertSnippet(TOOLS.bold),
        "Cmd-B": () => insertSnippet(TOOLS.bold),
        "Ctrl-I": () => insertSnippet(TOOLS.italic),
        "Cmd-I": () => insertSnippet(TOOLS.italic),
        "Ctrl-Space": (editor) => editor.showHint({ hint, completeSingle: false }),
        Tab: (editor) => (editor.somethingSelected() ? editor.indentSelection("add") : editor.replaceSelection("  ")),
      },
    });

    function insertSnippet(snippet, from, to) {
      const selected = from ? "" : cm.getSelection();
      const start = from || cm.getCursor("from");
      const indent = (cm.getLine(start.line).match(/^\s*/) || [""])[0];
      const text = snippet.replace(/\n/g, `\n${indent}`);
      const at = text.indexOf("@@");
      const final = text.replace("@@", selected);
      if (from) cm.replaceRange(final, from, to);
      else cm.replaceSelection(final);
      if (at >= 0) {
        const before = final.slice(0, at + selected.length).split("\n");
        const line = start.line + before.length - 1;
        const ch = (before.length === 1 ? start.ch : 0) + before[before.length - 1].length;
        cm.setCursor({ line, ch });
      }
      cm.focus();
    }

    function hint(editor) {
      const cur = editor.getCursor();
      const before = editor.getLine(cur.line).slice(0, cur.ch);
      const m = before.match(/\\[a-zA-Z]*$/);
      if (!m) return null;
      const word = m[0];
      const list = COMMANDS.filter((c) => c.text.startsWith(word) && c.text !== word).slice(0, 50);
      if (!list.length) return null;
      const from = window.CodeMirror.Pos(cur.line, cur.ch - word.length);
      return {
        from,
        to: cur,
        list: list.map((c) => ({
          text: c.text,
          displayText: c.glyph ? `${c.text}   ${c.glyph}` : c.text,
          hint: (ed, data) => insertSnippet(c.snippet.includes("@@") ? c.snippet : `${c.snippet}@@`, data.from, data.to),
        })),
      };
    }

    cm.on("inputRead", (editor, change) => {
      if (change.origin !== "+input") return;
      const cur = editor.getCursor();
      if (/\\[a-zA-Z]{0,30}$/.test(editor.getLine(cur.line).slice(0, cur.ch))) editor.showHint({ hint, completeSingle: false });
    });

    // ---------------------------------------------------------------- toolbar
    app.addEventListener("click", (event) => {
      const tool = event.target.closest("[data-tool]");
      if (tool) {
        insertSnippet(TOOLS[tool.dataset.tool]);
        return;
      }
      const sym = event.target.closest("[data-snippet]");
      if (sym) {
        insertSnippet(sym.dataset.snippet.includes("@@") ? sym.dataset.snippet : `${sym.dataset.snippet}@@`);
        return;
      }
      const action = event.target.closest("[data-action]");
      if (!action) return;
      const name = action.dataset.action;
      if (name === "compile") compile(true);
      else if (name === "symbols") {
        symbolsEl.hidden = !symbolsEl.hidden;
        action.setAttribute("aria-expanded", String(!symbolsEl.hidden));
        cm.refresh();
      } else if (name === "find") cm.execCommand("find");
      else if (name === "download-tex") download(new Blob([cm.getValue()], { type: "text/x-tex" }), "message.tex");
      else if (name === "download-pdf") {
        if (state.pdfBlob) download(state.pdfBlob, "message.pdf");
        else say("Compile the document first.", "error");
      } else if (name === "send") openSend(true);
      else if (name === "close-send") openSend(false);
      else if (name === "zoom-in") setZoom(state.zoom * 1.2);
      else if (name === "zoom-out") setZoom(state.zoom / 1.2);
      else if (name === "zoom-fit") setZoom(1);
      else if (name === "tab") showTab(action.dataset.tab);
      else if (name === "close-log") logEl.hidden = true;
    });

    // symbol palette
    const tabsEl = $(".latex-symtabs", symbolsEl);
    const gridEl = $(".latex-symgrid", symbolsEl);
    function showSymbols(group) {
      tabsEl.querySelectorAll("button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.group === group)));
      gridEl.innerHTML = SYMBOLS[group]
        .map(([glyph, snippet]) => `<button type="button" class="lt-sym" data-snippet="${esc(snippet)}" title="${esc(snippet.replace(/@@/g, "…"))}">${esc(glyph)}</button>`)
        .join("");
    }
    tabsEl.innerHTML = Object.keys(SYMBOLS).map((g) => `<button type="button" role="tab" data-group="${esc(g)}">${esc(g)}</button>`).join("");
    tabsEl.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-group]");
      if (b) showSymbols(b.dataset.group);
    });
    showSymbols("Greek");

    templateSelect.addEventListener("change", () => {
      const t = templates.find((x) => x.id === templateSelect.value);
      templateSelect.value = "";
      if (!t) return;
      if (cm.getValue().trim() && !window.confirm(`Replace the current text with the template “${t.label}”?`)) return;
      cm.setValue(t.source);
      engineSelect.value = t.engine;
      cm.clearHistory();
      cm.focus();
      store();
      if (autoBox.checked) scheduleCompile(400);
    });
    engineSelect.addEventListener("change", () => {
      store();
      if (autoBox.checked) scheduleCompile(300);
    });
    // automatic compilation is off unless the reader turns it on (each compilation counts in the
    // fair-use quota of the free compiler); the choice is remembered in this browser
    let autoPreference = null;
    try { autoPreference = localStorage.getItem(AUTO_STORE); } catch (e) { autoPreference = null; }
    autoBox.checked = autoPreference === "on";
    autoBox.addEventListener("change", () => {
      try { localStorage.setItem(AUTO_STORE, autoBox.checked ? "on" : "off"); } catch (e) { /* storage disabled */ }
      if (autoBox.checked) scheduleCompile(300);
    });

    // ---------------------------------------------------------------- state, saving, status
    let storeTimer = null;
    function store() {
      clearTimeout(storeTimer);
      storeTimer = setTimeout(() => {
        try {
          localStorage.setItem(STORE, JSON.stringify({ source: cm.getValue(), engine: engineSelect.value, time: Date.now() }));
        } catch (e) { /* storage full or disabled: nothing to do */ }
      }, 600);
    }

    function updateCount() {
      const n = cm.getValue().length;
      counter.textContent = `${n.toLocaleString("en")} characters`;
      counter.classList.toggle("over", n > MAX_SOURCE);
    }

    function say(text, kind) {
      statusEl.textContent = text;
      statusEl.dataset.kind = kind || "";
    }

    cm.on("changes", () => {
      store();
      updateCount();
      const magic = magicEngine(cm.getValue());
      if (magic && engineSelect.value !== magic) engineSelect.value = magic;
      if (autoBox.checked) scheduleCompile(AUTO_DELAY);
    });
    updateCount();
    const magic0 = magicEngine(cm.getValue());
    if (magic0) engineSelect.value = magic0;

    // ---------------------------------------------------------------- compilation
    function scheduleCompile(delay) {
      clearTimeout(state.timer);
      state.timer = setTimeout(() => compile(false), delay);
    }

    async function compile(manual) {
      clearTimeout(state.timer);
      if (state.inflight) {
        // automatic: compile again when this one ends; asked for (button, sending): wait, then compile the latest text
        if (!manual) {
          state.queued = true;
          return state.inflight;
        }
        await state.inflight;
      }
      const source = cm.getValue();
      const engine = magicEngine(source) || engineSelect.value;
      if (!manual && source === state.compiledSource && engine === state.compiledEngine) return true;
      if (source.length > MAX_SOURCE) {
        say(`The document is too long to compile here (${source.length.toLocaleString("en")} characters, at most ${MAX_SOURCE.toLocaleString("en")}).`, "error");
        return false;
      }
      if (!/\\begin\s*\{document\}/.test(source)) {
        say("The document needs \\begin{document} … \\end{document}.", "error");
        return false;
      }
      // the fair-use budget
      const b = budget(!manual);
      const wait = b.next - Date.now();
      if (wait > 0) {
        if (!manual) {
          if (wait <= AUTO_INTERVAL) scheduleCompile(wait + 200);
          else say(`Automatic compilation paused until ${clock(b.next)} (fair use of the free compiler). The text is saved.`, "");
          return false;
        }
        if (wait > MAX_WAIT) {
          say(b.banned
            ? `The free LaTeX compiler asked to wait until ${clock(b.next)} (fair-use limit). You can still send me the source (.tex).`
            : `Compilation limit for now (fair use of the free compiler): next one at ${clock(b.next)}. You can still send me the source (.tex).`, "error");
          return false;
        }
      }
      let resolveRun;
      state.inflight = new Promise((r) => (resolveRun = r));
      let ok = false;
      try {
        if (wait > 0) {
          say(`Waiting ${Math.ceil(wait / 1000)} s for the compiler (fair use)…`, "busy");
          await sleep(wait);
        }
        say(`Compiling with ${ENGINES[engine]}…`, "busy");
        app.classList.add("compiling");
        const t0 = performance.now();
        const q = quota();
        q.times.push(Date.now());
        saveQuota(q);
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), TIMEOUT);
        let response;
        try {
          // multipart, explicit resources (https://latex.ytotech.com/docs/guides/browser-multipart/)
          const body = new FormData();
          body.append("compiler", engine);
          body.append("resources", JSON.stringify([{ main: true, path: TEX_NAME, multipart: "main" }]));
          body.append("main", new Blob([source], { type: "text/x-tex" }), TEX_NAME);
          response = await fetch(COMPILE_URL, { method: "POST", body, signal: controller.signal });
        } finally {
          clearTimeout(timer);
        }
        const type = response.headers.get("Content-Type") || "";
        if (response.status === 429) {
          // refused: never retry now (that would turn into a ban); wait for the time the service asks
          const data = await response.json().catch(() => ({}));
          const seconds = Number((data.quota && data.quota.retry_after) || response.headers.get("Retry-After")) || 60;
          const until = Date.now() + seconds * 1000;
          const qq = quota();
          qq.blockedUntil = Math.max(qq.blockedUntil || 0, until);
          saveQuota(qq);
          say(`The free LaTeX compiler asked to wait until ${clock(until)} (fair-use limit). Your text is saved; you can still send me the source (.tex).`, "error");
        } else if (response.ok && type.includes("pdf")) {
          const blob = await response.blob();
          if (blob.size > MAX_PDF) {
            say(`The PDF is too large to show here (${kb(blob.size)}).`, "error");
          } else {
            state.pdfBlob = blob;
            state.compiledSource = source;
            state.compiledEngine = engine;
            const pages = await showPdf(blob);
            logEl.hidden = true;
            $(".latex-tab-pdf", app)?.classList.add("fresh");
            const left = budget(false).left;
            say(`Compiled with ${ENGINES[engine]} in ${((performance.now() - t0) / 1000).toFixed(1)} s · ${pages} page${pages === 1 ? "" : "s"} · ${kb(blob.size)} · ${left} compilation${left === 1 ? "" : "s"} left this hour`, "ok");
            ok = true;
          }
        } else {
          const data = await response.json().catch(() => ({}));
          showLog(data, response.status);
          say(data.error === "COMPILATION_TIMEOUT"
            ? "The compilation took too long and was stopped."
            : `LaTeX found errors (${ENGINES[engine]}). See the log below the preview.`, "error");
        }
      } catch (error) {
        say(error.name === "AbortError"
          ? "The compiler did not answer in time; try again later."
          : "Could not reach the free LaTeX compiler (no connection, or it is refusing this network for a while: fair use). Your text is saved; try later, or send me the source (.tex).", "error");
      } finally {
        app.classList.remove("compiling");
        state.inflight = false;
        resolveRun(ok);
        if (state.queued) {
          state.queued = false;
          scheduleCompile(AUTO_DELAY);
        }
      }
      return ok;
    }

    function showLog(data, status) {
      const log = String(data.logs || "") + "\n" + Object.values(data.log_files || {}).join("\n");
      // TeX's own messages ("! ...", with "l.<n>" below them) first, then the file:line:error lines
      const lines = log.split("\n");
      const errors = [];
      const add = (line, message) => {
        message = message.trim();
        if (message && errors.length < 12 && !errors.some((e) => e.message === message)) errors.push({ line, message });
      };
      lines.forEach((text, i) => {
        if (!text.startsWith("! ")) return;
        let line = null;
        for (let k = i + 1; k < Math.min(lines.length, i + 14); k++) {
          const m = lines[k].match(/^l\.(\d+)/);
          if (m) { line = Number(m[1]); break; }
        }
        add(line, text.slice(2));
      });
      const generic = /^(Emergency stop|==> Fatal error occurred)/;
      lines.forEach((text) => {
        const m = text.match(/^(?:\.\/)?[\w.\-]+\.tex:(\d+):\s*(.+)$/);
        if (m && !generic.test(m[2]) && !errors.some((e) => m[2].includes(e.message) || e.message.includes(m[2]))) add(Number(m[1]), m[2]);
      });
      if (!errors.length) {
        const m = log.match(/[\w.\-]+\.tex:(\d+):\s*(.+)/);
        errors.push({ line: m ? Number(m[1]) : null, message: m ? m[2] : data.error ? `${data.error} (HTTP ${status})` : `HTTP ${status}` });
      }
      logList.innerHTML = errors
        .map((e) => `<li>${e.line ? `<button type="button" class="lt-line" data-line="${e.line}">line ${e.line}</button> ` : ""}${esc(e.message)}</li>`)
        .join("");
      logFull.textContent = log.trim().slice(-20000);
      logEl.hidden = false;
    }
    logList.addEventListener("click", (e) => {
      const b = e.target.closest("[data-line]");
      if (!b) return;
      const line = Number(b.dataset.line) - 1;
      showTab("source");
      cm.setCursor({ line, ch: 0 });
      cm.scrollIntoView({ line, ch: 0 }, 80);
      cm.focus();
    });

    // ---------------------------------------------------------------- preview (PDF.js)
    async function showPdf(blob) {
      const lib = await pdfjs();
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const pdf = await lib.getDocument({ data: bytes, isEvalSupported: false }).promise;
      const scrollRatio = pagesEl.scrollHeight > pagesEl.clientHeight ? pagesEl.scrollTop / (pagesEl.scrollHeight - pagesEl.clientHeight) : 0;
      state.renderTasks.forEach((t) => t.cancel());
      state.renderTasks.clear();
      if (state.observer) state.observer.disconnect();
      if (state.pdf) state.pdf.destroy();
      state.pdf = pdf;
      const docId = ++state.docId;
      const count = Math.min(pdf.numPages, MAX_PAGES);
      const frag = document.createDocumentFragment();
      for (let n = 1; n <= count; n++) {
        const page = await pdf.getPage(n);
        const vp = page.getViewport({ scale: 1 });
        const sheet = document.createElement("div");
        sheet.className = "latex-sheet";
        sheet.style.aspectRatio = `${vp.width} / ${vp.height}`;
        sheet.dataset.page = String(n);
        frag.appendChild(sheet);
      }
      if (pdf.numPages > MAX_PAGES) {
        const note = document.createElement("p");
        note.className = "latex-more";
        note.textContent = `Showing the first ${MAX_PAGES} of ${pdf.numPages} pages (download the PDF for the rest).`;
        frag.appendChild(note);
      }
      pagesEl.replaceChildren(frag);
      pagesEl.scrollTop = scrollRatio * Math.max(0, pagesEl.scrollHeight - pagesEl.clientHeight);
      state.observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) renderSheet(entry.target, docId);
        });
      }, { root: pagesEl, rootMargin: "300px 0px" });
      pagesEl.querySelectorAll(".latex-sheet").forEach((s) => state.observer.observe(s));
      pageInfo.textContent = `${pdf.numPages} page${pdf.numPages === 1 ? "" : "s"}`;
      return pdf.numPages;
    }

    async function renderSheet(sheet, docId) {
      const key = `${docId}:${state.zoom.toFixed(3)}`;
      if (sheet.dataset.rendered === key || sheet.dataset.rendering === key || docId !== state.docId) return;
      sheet.dataset.rendering = key;
      try {
        const page = await state.pdf.getPage(Number(sheet.dataset.page));
        const base = page.getViewport({ scale: 1 });
        const pixels = Math.min(sheet.clientWidth * Math.min(window.devicePixelRatio || 1, 2), MAX_CANVAS_WIDTH);
        const viewport = page.getViewport({ scale: Math.max(pixels, 200) / base.width });
        const canvas = document.createElement("canvas");
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.setAttribute("role", "img");
        canvas.setAttribute("aria-label", `Page ${sheet.dataset.page}`);
        const task = page.render({ canvasContext: canvas.getContext("2d"), viewport });
        state.renderTasks.add(task);
        await task.promise;
        state.renderTasks.delete(task);
        if (docId !== state.docId) return;
        const [vx, vy, vx2, vy2] = base.viewBox;
        const links = (await page.getAnnotations())
          .filter((a) => a.subtype === "Link" && a.url)
          .map((a) => {
            const [x1, y1, x2, y2] = a.rect;
            const l = document.createElement("a");
            l.href = a.url;
            l.target = "_blank";
            l.rel = "noopener noreferrer";
            l.title = a.url;
            l.style.left = `${((Math.min(x1, x2) - vx) / (vx2 - vx)) * 100}%`;
            l.style.top = `${((vy2 - Math.max(y1, y2)) / (vy2 - vy)) * 100}%`;
            l.style.width = `${(Math.abs(x2 - x1) / (vx2 - vx)) * 100}%`;
            l.style.height = `${(Math.abs(y2 - y1) / (vy2 - vy)) * 100}%`;
            return l;
          });
        sheet.replaceChildren(canvas, ...links);
        sheet.dataset.rendered = key;
      } catch (error) {
        if (error && error.name !== "RenderingCancelledException") console.warn(error);
      } finally {
        if (sheet.dataset.rendering === key) delete sheet.dataset.rendering;
      }
    }

    function setZoom(z) {
      state.zoom = Math.min(3, Math.max(0.5, z));
      pagesEl.style.setProperty("--lt-zoom", state.zoom);
      $(".latex-zoom-level", app).textContent = `${Math.round(state.zoom * 100)}%`;
      if (!state.pdf) return;
      pagesEl.querySelectorAll(".latex-sheet").forEach((s) => {
        delete s.dataset.rendered;
        const r = s.getBoundingClientRect();
        const box = pagesEl.getBoundingClientRect();
        if (r.bottom > box.top - 300 && r.top < box.bottom + 300) renderSheet(s, state.docId);
      });
    }

    let resizeTimer = null;
    new ResizeObserver(() => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        cm.refresh();
        if (state.pdf) setZoom(state.zoom);
      }, 250);
    }).observe(mainEl);

    // ---------------------------------------------------------------- phone tabs
    function showTab(tab) {
      mainEl.dataset.tab = tab;
      app.querySelectorAll("[data-action=tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === tab)));
      if (tab === "pdf") $(".latex-tab-pdf", app)?.classList.remove("fresh");
      if (tab === "source") setTimeout(() => cm.refresh(), 0);
      if (tab === "pdf" && state.pdf) setTimeout(() => setZoom(state.zoom), 0);
    }
    showTab("source");

    // ---------------------------------------------------------------- downloads
    function download(blob, name) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    }

    // ---------------------------------------------------------------- sending (messages-send.js)
    function openSend(open) {
      sendPanel.hidden = !open;
      if (open) {
        sendStatus.textContent = "";
        sendPanel.scrollIntoView({ block: "nearest", behavior: "smooth" });
        $("input[name=name]", sendForm).focus();
      }
    }

    function sendSay(text, kind) {
      sendStatus.textContent = text;
      sendStatus.dataset.kind = kind || "";
    }

    sendForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!sendForm.reportValidity() || !window.sendWebsiteMessage) return;
      const button = $("button[type=submit]", sendForm);
      button.disabled = true;
      try {
        const source = cm.getValue();
        let pdfReady = state.pdfBlob && state.compiledSource === source;
        if (!pdfReady) {
          sendSay("Compiling the latest version…", "busy");
          pdfReady = await compile(true);
          pdfReady = pdfReady && state.compiledSource === source;
        }
        const withTex = $("input[name=attach_tex]", sendForm).checked;
        if (!pdfReady) {
          if (!window.confirm("The PDF could not be made right now (see the message above the editor). Send the LaTeX source (.tex) without the PDF?")) {
            sendSay("Not sent. Fix the errors shown in the log and try again, or send the source (.tex) only.", "error");
            return;
          }
        }
        if (pdfReady && state.pdfBlob.size > MAX_ATTACHMENT) {
          if (!window.confirm(`The PDF (${kb(state.pdfBlob.size)}) is larger than e-mail attachments allow here (${kb(MAX_ATTACHMENT)}). Send the LaTeX source (.tex) only?`)) return;
          pdfReady = false;
        }
        const files = [];
        if (pdfReady) files.push(new File([state.pdfBlob], "message.pdf", { type: "application/pdf" }));
        if (withTex || !pdfReady) files.push(new File([source], TEX_NAME, { type: "text/x-tex" }));
        const names = files.map((f) => f.name).join(" and ");

        const fields = new FormData(sendForm);
        const note = String(fields.get("note") || "").trim();
        const engine = ENGINES[magicEngine(source) || engineSelect.value];
        const message = [
          note,
          `[Sent from the LaTeX editor of mraianeto.github.io (${engine}); attached: ${names}.]`,
          source.length <= INLINE_SOURCE_LIMIT ? `\n----- ${TEX_NAME} -----\n${source}` : "",
        ].filter(Boolean).join("\n\n");

        const mailer = Boolean((window.MESSAGES || {}).endpoint);
        if (!mailer) files.forEach((f) => download(f, f.name)); // to attach by hand in the e-mail program
        sendSay("Sending…", "busy");
        const result = await window.sendWebsiteMessage({
          name: fields.get("name"),
          email: fields.get("email"),
          subject: fields.get("subject") || "LaTeX message from mraianeto.github.io",
          message,
          files,
          honey: fields.get("website"),
          mailtoNote: `(Please attach ${names}, which were just downloaded.)`,
        });
        if (result.ok && result.mode === "sent") {
          sendSay(`Sent! I received ${names}. Thank you${fields.get("email") ? ", I will answer you by e-mail" : ""}.`, "ok");
        } else if (result.ok) {
          sendSay(`${names} were downloaded and your e-mail program was opened: attach them to the e-mail and press Send.`, "ok");
        } else {
          sendSay(`${result.error} Please try again, or download the PDF and write to ${(window.MESSAGES || {}).address}.`, "error");
        }
      } finally {
        button.disabled = false;
      }
    });

    // first compilation
    if (autoBox.checked) {
      say("Ready.", "");
      scheduleCompile(600);
    } else {
      say("Press Compile (Ctrl/Cmd + Enter) to see the PDF. Automatic compilation is off, to save your compilations of the hour.", "");
    }
  });
})();
