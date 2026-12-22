// The message editor of /messages/: rich text that arrives in my Gmail exactly as written.
//
//   text: bold, italic, underline, strike-through, superscript, subscript, colour, highlight, headings,
//         quotes, lists, links; a palette of symbols (Greek, ⊗ and the other math signs, arrows,
//         super/subscript digits, ASCII, typography) and emojis, typed into the text as Unicode;
//   math: equations in LaTeX (MathJax, loaded when first needed), inline or on their own line, with a
//         palette and a builder of tensor indices (upper, lower and mixed, staggered); each equation is
//         sent as a sharp PNG (with its LaTeX source as alt text, and listed at the end of the e-mail),
//         so it arrives with every index in place;
//   code: code blocks in a monospace (Courier) font that keep indentation: Tab / Shift+Tab indent, Enter
//         keeps the indentation of the line (Enter on an empty last line leaves the block), ``` opens a block, `text` makes inline code, and pasted
//         code is recognised and kept as a block;
//   files: images, PDFs and compressed files, up to 25 MB in all (Gmail's limit for attachments).
//
// window.RichEditor.collect() returns { empty, text, doc, equations, files } for messages.js: doc is a
// small structured description of the message (paragraphs, runs of formatted text, lists, code, ...),
// which my mailer (tools/messages-mailer.gs) turns into the HTML of the e-mail; text is the plain version.
// The draft is kept in this browser (localStorage) until it is sent.
(function () {
  "use strict";

  const MAX_TOTAL = 25 * 1024 * 1024; // bytes: Gmail's limit for the attachments of one e-mail
  const MAX_FILES = 20;
  const EX_PX = 7.2; // px per TeX ex of the equations in the e-mail (about 15 px text)
  const PNG_SCALE = 3; // equation images are drawn at 3× for sharp text on any screen
  const PNG_PAD = 2; // px of white around each equation image
  const INK = "#202124"; // default text colour of the editor and of the e-mail
  const DRAFT = "msg-rich-draft-v1";
  // MathJax: the site's own copy first (it loads wherever the site loads), the CDN only as a fallback.
  const MATHJAX = [
    { src: "/assets/vendor/mathjax-3.2.2/tex-svg.js" },
    { src: "https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/tex-svg.js", integrity: "sha384-KKWa9jJ1MZvssLeOoXG6FiOAZfAgmzsIIfw8BXwI9+kYm0lPCbC6yTQPBC00F1/L" },
  ];

  // ------------------------------------------------------------------ palettes
  const sp = (s) => s.trim().split(/\s+/);

  // Characters typed into the text (Unicode, so they arrive as they are).
  const CHARS = {
    Greek: sp("α β γ δ ε ϵ ζ η θ ϑ ι κ λ μ ν ξ ο π ϖ ρ ϱ σ ς τ υ φ ϕ χ ψ ω Α Β Γ Δ Ε Ζ Η Θ Ι Κ Λ Μ Ν Ξ Ο Π Ρ Σ Τ Υ Φ Χ Ψ Ω"),
    Math: sp("± ∓ × ÷ · ∘ ∙ ⊗ ⊕ ⊖ ⊙ ⊘ ⨂ ⨁ ∗ ⋆ † ‡ ∇ ∂ ∆ ∫ ∬ ∭ ∮ ∯ ∑ ∏ ∐ √ ∛ ∜ ∞ ℏ ℓ ∧ ∨ ⋀ ⋁ □ ◇ △ ▽ ⟂ ∠ ′ ″ ‴ ° ‰ ∝ ∴ ∵ ∎ ⌊ ⌋ ⌈ ⌉ ⟨ ⟩ ‖ ⟦ ⟧"),
    Relations: sp("= ≠ ≈ ≉ ≡ ≢ ∼ ≃ ≅ ≐ ≔ ≜ ≝ ≤ ≥ ≦ ≧ ≪ ≫ ≺ ≻ ⪯ ⪰ ∈ ∉ ∋ ∌ ⊂ ⊃ ⊆ ⊇ ⊊ ⊋ ∪ ∩ ∖ ∅ ∀ ∃ ∄ ¬ ⊥ ⊤ ∥ ∦ ⊢ ⊨ ⋉ ⋊"),
    Arrows: sp("→ ← ↑ ↓ ↔ ↕ ⇒ ⇐ ⇑ ⇓ ⇔ ⇕ ↦ ↤ ⟶ ⟵ ⟷ ⟹ ⟸ ⟺ ↪ ↩ ⇀ ⇁ ⇌ ⇄ ⇆ ↗ ↘ ↙ ↖ ↻ ↺ ⇝"),
    Scripts: sp("⁰ ¹ ² ³ ⁴ ⁵ ⁶ ⁷ ⁸ ⁹ ⁺ ⁻ ⁼ ⁽ ⁾ ⁿ ⁱ ᵃ ᵇ ᶜ ᵈ ᵉ ᶠ ᵍ ʰ ʲ ᵏ ˡ ᵐ ᵒ ᵖ ʳ ˢ ᵗ ᵘ ᵛ ʷ ˣ ʸ ᶻ ᵝ ᵞ ᵟ ᶿ ᵠ ᵡ ₀ ₁ ₂ ₃ ₄ ₅ ₆ ₇ ₈ ₉ ₊ ₋ ₌ ₍ ₎ ₐ ₑ ₕ ᵢ ⱼ ₖ ₗ ₘ ₙ ₒ ₚ ᵣ ₛ ₜ ᵤ ᵥ ₓ ᵦ ᵧ ᵨ ᵩ ᵪ"),
    Letters: sp("ℝ ℂ ℕ ℤ ℚ ℍ ℙ 𝔼 𝔽 𝟙 ℒ ℋ ℱ ℰ ℳ 𝒜 ℬ 𝒞 𝒟 𝒢 𝒦 𝒩 𝒪 𝒫 𝒮 𝒯 𝒰 𝒱 𝒲 ℘ ℑ ℜ ℵ ℶ Å ð ı ȷ"),
    ASCII: sp("! \" # $ % & ' ( ) * + , - . / : ; < = > ? @ [ \\ ] ^ _ ` { | } ~"),
    Typography: sp("© ® ™ § ¶ • ‣ … – — « » ‹ › “ ” „ ‘ ’ ‚ ¡ ¿ € £ ¥ ¢ ₹ ₽ ½ ⅓ ⅔ ¼ ¾ µ ※ ☐ ☑ ☒ ✓ ✗ ★ ☆ ♠ ♣ ♥ ♦ ♪ ♫ ⚠ ✉ ☎ ⌘ ⏎"),
  };

  const EMOJI = {
    "😀": sp("😀 😃 😄 😁 😆 😅 😂 🤣 🙂 🙃 😉 😊 😇 🥰 😍 🤩 😘 😋 😛 😜 🤪 🤓 😎 🥳 🤔 🤨 😐 😑 😶 🙄 😏 😌 😔 😴 🤯 😮 😲 😳 🥺 😢 😭 😤 😡 🤬 😱 😨 🤗 🤭 🫡 🤐 😷 🤒 🤕 🤠 👻 💀 🤖 👽"),
    "👍": sp("👍 👎 👌 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ ✋ 🤚 🖐️ 🖖 👋 👏 🙌 🫶 👐 🤲 🙏 ✍️ 💪 🧠 👀 🧑‍🔬 👩‍🔬 👨‍🔬 🧑‍🏫 🧑‍💻 🧑‍🎓 🧑‍🚀"),
    "⚛️": sp("⚛️ 🔭 🔬 🧪 🧫 🧬 ⚗️ 🧮 📐 📏 🧲 💡 🔋 🔌 💻 🖥️ ⌨️ 💾 📡 🛰️ 🚀 🛸 🌌 🌠 ☄️ 🪐 🌍 🌎 🌏 🌞 🌝 🌛 ⭐ 🌟 ✨ ⚡ 🔥 💧 🌊 🌀 🌈 ❄️ ☀️ ⛅ 🌙"),
    "📚": sp("📚 📖 📝 ✏️ ✒️ 🖊️ 📄 📃 📑 📊 📈 📉 📋 📌 📍 📎 🖇️ ✂️ 🗂️ 📁 📂 🗓️ 📅 ⏰ ⏳ ⌛ 🔍 🔎 🔑 🔒 🔓 🎓 🏫 🏆 🥇 🎯 🧩 🎲 ♟️ 🎵 🎶 🎸 🎨 🎬 📷 ☕ 🍵 🍕 🍰 🎂 🎉 🎊 🎁"),
    "❤️": sp("❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💯 ✅ ☑️ ✔️ ❌ ❎ ⚠️ 🚫 ⛔ ❓ ❔ ❗ ❕ ‼️ ⁉️ ➕ ➖ ➗ ✖️ ♾️ 🔴 🟠 🟡 🟢 🔵 🟣 ⚫ ⚪ 🟥 🟩 🟦 ⬛ ⬜ 🔺 🔻 🔸 🔹 ➡️ ⬅️ ⬆️ ⬇️ ↔️ ↕️ 🔄 🔁 ♻️"),
    "🌸": sp("🐱 🐶 🦊 🐼 🐨 🦁 🐯 🐸 🐵 🐧 🐦 🦉 🦋 🐝 🐞 🌸 🌹 🌻 🌷 🌱 🌿 🍀 🌳 🌲 🍁 🍂 🌵"),
    "🏁": sp("🇧🇷 🇵🇹 🇺🇸 🇬🇧 🇫🇷 🇩🇪 🇮🇹 🇪🇸 🇯🇵 🇨🇳 🇮🇳 🇵🇱 🇳🇱 🇨🇭 🇦🇷 🇨🇦 🏳️‍🌈 🏁"),
  };
  const EMOJI_NAMES = { "😀": "Smileys", "👍": "People", "⚛️": "Science", "📚": "Study and objects", "❤️": "Symbols", "🌸": "Nature", "🏁": "Flags" };

  // LaTeX snippets of the equation editor: [label, TeX]; "@@" is where the cursor (or selection) goes.
  const TEX = {
    Greek: [
      ["α", "\\alpha"], ["β", "\\beta"], ["γ", "\\gamma"], ["δ", "\\delta"], ["ϵ", "\\epsilon"], ["ε", "\\varepsilon"],
      ["ζ", "\\zeta"], ["η", "\\eta"], ["θ", "\\theta"], ["ϑ", "\\vartheta"], ["ι", "\\iota"], ["κ", "\\kappa"],
      ["λ", "\\lambda"], ["μ", "\\mu"], ["ν", "\\nu"], ["ξ", "\\xi"], ["π", "\\pi"], ["ρ", "\\rho"], ["σ", "\\sigma"],
      ["τ", "\\tau"], ["υ", "\\upsilon"], ["ϕ", "\\phi"], ["φ", "\\varphi"], ["χ", "\\chi"], ["ψ", "\\psi"], ["ω", "\\omega"],
      ["Γ", "\\Gamma"], ["Δ", "\\Delta"], ["Θ", "\\Theta"], ["Λ", "\\Lambda"], ["Ξ", "\\Xi"], ["Π", "\\Pi"],
      ["Σ", "\\Sigma"], ["Υ", "\\Upsilon"], ["Φ", "\\Phi"], ["Ψ", "\\Psi"], ["Ω", "\\Omega"],
    ],
    Tensors: [
      ["Tᵘ_ν", "T^{@@}{}_{}"], ["T_μ^ν", "T_{@@}{}^{}"], ["Tᵘᵛ", "T^{@@}"], ["T_μν", "T_{@@}"],
      ["⊗", "\\otimes"], ["⨂", "\\bigotimes_{@@}"], ["dxᵘ⊗dxᵛ", "\\mathrm{d}x^{\\mu} \\otimes \\mathrm{d}x^{\\nu}"],
      ["∧", "\\wedge"], ["dxᵘ∧dxᵛ", "\\mathrm{d}x^{\\mu} \\wedge \\mathrm{d}x^{\\nu}"], ["g_μν", "g_{\\mu\\nu}"],
      ["gᵘᵛ", "g^{\\mu\\nu}"], ["η_μν", "\\eta_{\\mu\\nu}"], ["δᵘ_ν", "\\delta^{\\mu}{}_{\\nu}"],
      ["ε_μνρσ", "\\epsilon_{\\mu\\nu\\rho\\sigma}"], ["Γᵏ_μν", "\\Gamma^{\\lambda}{}_{\\mu\\nu}"],
      ["Rᵖ_σμν", "R^{\\rho}{}_{\\sigma\\mu\\nu}"], ["R_μν", "R_{\\mu\\nu}"], ["G_μν", "G_{\\mu\\nu}"], ["F_μν", "F_{\\mu\\nu}"],
      ["∇_μ", "\\nabla_{@@}"], ["∂_μ", "\\partial_{@@}"], ["Vᵘ;ν", "V^{\\mu}{}_{;\\nu}"], ["Vᵘ,ν", "V^{\\mu}{}_{,\\nu}"],
      ["ℒ_X", "\\mathcal{L}_{@@}"], ["ds²", "\\mathrm{d}s^2 = g_{\\mu\\nu}\\,\\mathrm{d}x^{\\mu}\\,\\mathrm{d}x^{\\nu}"],
      ["∇V", "\\nabla_{\\mu} V^{\\nu} = \\partial_{\\mu} V^{\\nu} + \\Gamma^{\\nu}{}_{\\mu\\lambda} V^{\\lambda}"],
    ],
    Operators: [
      ["±", "\\pm"], ["∓", "\\mp"], ["×", "\\times"], ["÷", "\\div"], ["·", "\\cdot"], ["∘", "\\circ"], ["⊗", "\\otimes"],
      ["⊕", "\\oplus"], ["⊖", "\\ominus"], ["⊙", "\\odot"], ["∗", "\\ast"], ["⋆", "\\star"], ["†", "^\\dagger"],
      ["∇", "\\nabla"], ["∂", "\\partial"], ["∑", "\\sum_{@@}^{}"], ["∏", "\\prod_{@@}^{}"], ["∫", "\\int_{@@}^{}"],
      ["∮", "\\oint"], ["∬", "\\iint"], ["∞", "\\infty"], ["ℏ", "\\hbar"], ["ℓ", "\\ell"], ["∨", "\\vee"], ["□", "\\Box"],
    ],
    Relations: [
      ["≠", "\\neq"], ["≈", "\\approx"], ["≡", "\\equiv"], ["∼", "\\sim"], ["≃", "\\simeq"], ["≅", "\\cong"], ["∝", "\\propto"],
      ["≤", "\\leq"], ["≥", "\\geq"], ["≪", "\\ll"], ["≫", "\\gg"], ["∈", "\\in"], ["∉", "\\notin"], ["⊂", "\\subset"],
      ["⊆", "\\subseteq"], ["∪", "\\cup"], ["∩", "\\cap"], ["∅", "\\emptyset"], ["∀", "\\forall"], ["∃", "\\exists"],
      ["¬", "\\neg"], ["⊥", "\\perp"], ["∥", "\\parallel"], ["≔", "\\coloneqq"],
    ],
    Arrows: [
      ["→", "\\to"], ["←", "\\leftarrow"], ["↔", "\\leftrightarrow"], ["⇒", "\\Rightarrow"], ["⇐", "\\Leftarrow"],
      ["⇔", "\\Leftrightarrow"], ["↦", "\\mapsto"], ["↑", "\\uparrow"], ["↓", "\\downarrow"], ["⟶", "\\longrightarrow"],
      ["⟹", "\\Longrightarrow"], ["↪", "\\hookrightarrow"],
    ],
    Structures: [
      ["a⁄b", "\\frac{@@}{}"], ["√x", "\\sqrt{@@}"], ["ⁿ√x", "\\sqrt[@@]{}"], ["xⁿ", "^{@@}"], ["xₙ", "_{@@}"],
      ["x̂", "\\hat{@@}"], ["x̄", "\\bar{@@}"], ["x⃗", "\\vec{@@}"], ["ẋ", "\\dot{@@}"], ["ẍ", "\\ddot{@@}"], ["x̃", "\\tilde{@@}"],
      ["(·)", "\\left( @@ \\right)"], ["[·]", "\\left[ @@ \\right]"], ["{·}", "\\left\\{ @@ \\right\\}"],
      ["⟨·⟩", "\\langle @@ \\rangle"], ["|·|", "\\lvert @@ \\rvert"], ["‖·‖", "\\lVert @@ \\rVert"], ["lim", "\\lim_{@@}"],
      ["( )", "\\begin{pmatrix} @@ & \\\\ & \\end{pmatrix}"], ["{ cases", "\\begin{cases} @@ & \\text{if } \\\\ & \\text{otherwise} \\end{cases}"],
      ["a=b", "\\begin{aligned} @@ &= \\\\ &= \\end{aligned}"], ["text", "\\text{@@}"],
    ],
    "Sets, functions": [
      ["ℝ", "\\mathbb{R}"], ["ℂ", "\\mathbb{C}"], ["ℕ", "\\mathbb{N}"], ["ℤ", "\\mathbb{Z}"], ["ℚ", "\\mathbb{Q}"],
      ["𝒪", "\\mathcal{@@}"], ["𝐯", "\\mathbf{@@}"], ["rm", "\\mathrm{@@}"], ["sin", "\\sin"], ["cos", "\\cos"],
      ["tan", "\\tan"], ["log", "\\log"], ["ln", "\\ln"], ["exp", "\\exp"], ["det", "\\det"], ["Tr", "\\operatorname{Tr}"],
    ],
    Physics: [
      ["⟨ψ|", "\\langle @@ \\rvert"], ["|ψ⟩", "\\lvert @@ \\rangle"], ["⟨φ|ψ⟩", "\\langle @@ \\vert  \\rangle"],
      ["∂/∂x", "\\frac{\\partial @@}{\\partial }"], ["d/dx", "\\frac{\\mathrm{d} @@}{\\mathrm{d} }"], ["∇·", "\\nabla \\cdot"],
      ["∇×", "\\nabla \\times"], ["Ĥψ", "\\hat{H}\\psi = E\\psi"], ["[A,B]", "[\\hat{A}, \\hat{B}]"],
    ],
  };

  const COLOURS = [
    "#202124", "#5f6368", "#9aa0a6", "#c62828", "#e65100", "#f9a825", "#2e7d32", "#00838f", "#1565c0", "#283593", "#6a1b9a", "#ad1457",
    "#000000", "#795548", "#ef5350", "#ff9800", "#fdd835", "#66bb6a", "#26c6da", "#42a5f5", "#5c6bc0", "#ab47bc", "#ec407a", "#8d6e63",
  ];
  const HIGHLIGHTS = ["#fff59d", "#ffe0b2", "#ffcdd2", "#f8bbd0", "#e1bee7", "#c5cae9", "#b3e5fc", "#b2dfdb", "#c8e6c9", "#eeeeee"];

  // Greek names and letters -> TeX, for the tensor builder ("mu", "μ" -> \mu)
  const GREEK = "alpha beta gamma delta epsilon varepsilon zeta eta theta vartheta iota kappa lambda mu nu xi omicron pi varpi rho varrho sigma varsigma tau upsilon phi varphi chi psi omega Gamma Delta Theta Lambda Xi Pi Sigma Upsilon Phi Psi Omega".split(" ");
  const GREEK_CHAR = { α: "alpha", β: "beta", γ: "gamma", δ: "delta", ε: "varepsilon", ϵ: "epsilon", ζ: "zeta", η: "eta", θ: "theta", ϑ: "vartheta", ι: "iota", κ: "kappa", λ: "lambda", μ: "mu", ν: "nu", ξ: "xi", π: "pi", ϖ: "varpi", ρ: "rho", ϱ: "varrho", σ: "sigma", ς: "varsigma", τ: "tau", υ: "upsilon", φ: "varphi", ϕ: "phi", χ: "chi", ψ: "psi", ω: "omega", Γ: "Gamma", Δ: "Delta", Θ: "Theta", Λ: "Lambda", Ξ: "Xi", Π: "Pi", Σ: "Sigma", Υ: "Upsilon", Φ: "Phi", Ψ: "Psi", Ω: "Omega" };
  function symbolTeX(s) {
    const t = String(s || "").trim();
    if (!t) return "";
    if (GREEK.includes(t) && t !== "omicron") return `\\${t}`;
    return [...t].map((ch) => (GREEK_CHAR[ch] ? `\\${GREEK_CHAR[ch]} ` : ch)).join("").replace(/\s+/g, " ").trim();
  }
  // Tensor with indices in order; staggered: each change between upper and lower opens a new column.
  function tensorTeX(kernel, slots, staggered) {
    const groups = [];
    for (const s of slots) {
      const tex = symbolTeX(s.name);
      if (!tex) continue;
      const last = groups[groups.length - 1];
      if (last && last.up === s.up) last.items.push(tex);
      else groups.push({ up: s.up, items: [tex] });
    }
    let out = symbolTeX(kernel) || "T";
    if (staggered) {
      groups.forEach((g, k) => {
        out += `${k ? "{}" : ""}${g.up ? "^" : "_"}{${g.items.join(" ")}}`;
      });
    } else {
      const up = groups.filter((g) => g.up).flatMap((g) => g.items);
      const down = groups.filter((g) => !g.up).flatMap((g) => g.items);
      if (up.length) out += `^{${up.join(" ")}}`;
      if (down.length) out += `_{${down.join(" ")}}`;
    }
    return out;
  }

  // ------------------------------------------------------------------ helpers
  const $ = (sel, root = document) => root.querySelector(sel);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const kb = (n) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
  const exec = (cmd, value = null) => document.execCommand(cmd, false, value);

  function el(tag, attrs = {}, children = []) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "text") e.textContent = v;
      else if (k === "html") e.innerHTML = v;
      else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else if (v !== undefined && v !== null && v !== false) e.setAttribute(k, v === true ? "" : v);
    }
    for (const c of [].concat(children)) if (c) e.append(c);
    return e;
  }

  // Colour -> #rrggbb, or "" for none / transparent.
  const probe = document.createElement("canvas").getContext("2d");
  function hexColour(c) {
    if (!c) return "";
    c = String(c).trim().toLowerCase();
    if (!c || c === "transparent" || c === "inherit" || c === "initial" || c === "currentcolor") return "";
    const rgba = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+%?))?\s*\)$/.exec(c);
    if (rgba) {
      if (rgba[4] !== undefined && parseFloat(rgba[4]) === 0) return "";
      return `#${[rgba[1], rgba[2], rgba[3]].map((x) => Number(x).toString(16).padStart(2, "0")).join("")}`;
    }
    probe.fillStyle = "#000001";
    probe.fillStyle = c;
    const v = probe.fillStyle;
    if (/^#[0-9a-f]{6}$/.test(v)) return v === "#000001" && c !== "#000001" ? "" : v;
    return hexColour(v.startsWith("rgba") ? v : "");
  }

  // ------------------------------------------------------------------ MathJax (SVG output), on demand
  let mathjaxPromise = null;
  function mathjax() {
    if (window.MathJax && window.MathJax.tex2svgPromise) return Promise.resolve(window.MathJax);
    if (mathjaxPromise) return mathjaxPromise;
    window.MathJax = { svg: { fontCache: "none" }, startup: { typeset: false }, options: { enableMenu: false } };
    const load = (k) =>
      new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = MATHJAX[k].src;
        if (MATHJAX[k].integrity) {
          s.integrity = MATHJAX[k].integrity;
          s.crossOrigin = "anonymous";
        }
        s.async = true;
        s.onload = () => window.MathJax.startup.promise.then(() => resolve(window.MathJax), reject);
        s.onerror = () => {
          s.remove();
          if (k + 1 < MATHJAX.length) resolve(load(k + 1));
          else reject(new Error("The equation renderer (MathJax) could not be loaded; check the connection."));
        };
        document.head.appendChild(s);
      });
    mathjaxPromise = load(0).catch((error) => {
      mathjaxPromise = null;
      throw error;
    });
    return mathjaxPromise;
  }

  // TeX -> MathJax SVG element (throws with MathJax's message on a TeX error).
  async function texSVG(tex, display) {
    const MJ = await mathjax();
    const node = await MJ.tex2svgPromise(tex, { display });
    const svg = node.querySelector("svg");
    const err = node.querySelector('[data-mml-node="merror"]');
    if (err) throw new Error(err.getAttribute("title") || err.textContent || "TeX error");
    return svg;
  }

  // SVG of an equation -> PNG for the e-mail: { blob, w, h, va } (CSS px; va: vertical-align).
  async function equationPNG(tex, display, colour) {
    const svg = (await texSVG(tex, display)).cloneNode(true);
    const exW = parseFloat(svg.getAttribute("width"));
    const exH = parseFloat(svg.getAttribute("height"));
    const shift = parseFloat((svg.style.verticalAlign || "0").replace("ex", "")) || 0;
    const w = Math.ceil(exW * EX_PX + 2 * PNG_PAD);
    const h = Math.ceil(exH * EX_PX + 2 * PNG_PAD);
    svg.setAttribute("width", String(exW * EX_PX * PNG_SCALE));
    svg.setAttribute("height", String(exH * EX_PX * PNG_SCALE));
    svg.setAttribute("style", `color: ${colour || INK}`);
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" }));
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = w * PNG_SCALE;
      canvas.height = h * PNG_SCALE;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, PNG_PAD * PNG_SCALE, PNG_PAD * PNG_SCALE, exW * EX_PX * PNG_SCALE, exH * EX_PX * PNG_SCALE);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      return { blob, w, h, va: Math.round((shift * EX_PX - PNG_PAD) * 10) / 10 };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  // ------------------------------------------------------------------ the editor
  function build(host) {
    const form = host.closest("form");
    const state = { files: [], range: null, editing: null, colourMode: "fore" };

    // toolbar
    const tb = (name, title, content, extra = {}) =>
      el("button", { type: "button", class: "rte-btn", "data-act": name, title, "aria-label": title, html: content, ...extra });
    const sep = () => el("span", { class: "rte-sep", "aria-hidden": "true" });
    const blockSelect = el("select", { class: "rte-block", "aria-label": "Paragraph style", title: "Paragraph style" }, [
      el("option", { value: "p", text: "Normal text" }),
      el("option", { value: "h3", text: "Heading" }),
      el("option", { value: "blockquote", text: "Quote" }),
      el("option", { value: "pre", text: "Code block" }),
    ]);
    const colourBar = el("span", { class: "rte-colour-bar" });
    const toolbar = el("div", { class: "rte-toolbar", role: "toolbar", "aria-label": "Formatting of the message" }, [
      tb("undo", "Undo (Ctrl+Z)", '<i class="fa-solid fa-rotate-left"></i>'),
      tb("redo", "Redo (Ctrl+Y)", '<i class="fa-solid fa-rotate-right"></i>'),
      sep(),
      blockSelect,
      sep(),
      tb("bold", "Bold (Ctrl+B)", '<i class="fa-solid fa-bold"></i>'),
      tb("italic", "Italic (Ctrl+I)", '<i class="fa-solid fa-italic"></i>'),
      tb("underline", "Underline (Ctrl+U)", '<i class="fa-solid fa-underline"></i>'),
      tb("strikeThrough", "Strike-through", '<i class="fa-solid fa-strikethrough"></i>'),
      tb("superscript", "Superscript (upper index)", '<i class="fa-solid fa-superscript"></i>'),
      tb("subscript", "Subscript (lower index)", '<i class="fa-solid fa-subscript"></i>'),
      sep(),
      tb("fore", "Colour of the letters", '<span class="rte-a">A</span>', { "aria-haspopup": "true", "aria-expanded": "false" }),
      tb("hilite", "Highlight", '<i class="fa-solid fa-highlighter"></i>', { "aria-haspopup": "true", "aria-expanded": "false" }),
      sep(),
      tb("insertUnorderedList", "Bulleted list", '<i class="fa-solid fa-list-ul"></i>'),
      tb("insertOrderedList", "Numbered list", '<i class="fa-solid fa-list-ol"></i>'),
      tb("outdent", "Decrease indent", '<i class="fa-solid fa-outdent"></i>'),
      tb("indent", "Increase indent", '<i class="fa-solid fa-indent"></i>'),
      tb("link", "Link (Ctrl+K)", '<i class="fa-solid fa-link"></i>', { "aria-haspopup": "true", "aria-expanded": "false" }),
      sep(),
      tb("code", "Inline code (or type `code`)", '<i class="fa-solid fa-code"></i>'),
      tb("codeblock", "Code block (or type ```)", '<span class="rte-mono">{&thinsp;}</span>'),
      sep(),
      tb("chars", "Symbols: Greek, ⊗ and other math signs, arrows, indices, ASCII", '<span class="rte-omega">Ω</span>', { "aria-haspopup": "true", "aria-expanded": "false" }),
      tb("emoji", "Emoji", '<i class="fa-regular fa-face-smile"></i>', { "aria-haspopup": "true", "aria-expanded": "false" }),
      tb("equation", "Equation in LaTeX (Ctrl+M)", '<span class="rte-math-icon">∑</span>'),
      tb("tensor", "Tensor with upper, lower and mixed indices", '<span class="rte-math-icon">T<sup>μ</sup><sub>ν</sub></span>'),
      sep(),
      tb("attach", "Attach images, PDFs or compressed files (up to 25 MB)", '<i class="fa-solid fa-paperclip"></i>'),
      tb("removeFormat", "Clear formatting", '<i class="fa-solid fa-text-slash"></i>'),
    ]);
    $('[data-act="fore"]', toolbar).append(colourBar);

    const area = el("div", {
      class: "rte-area is-empty",
      contenteditable: "true",
      role: "textbox",
      "aria-multiline": "true",
      "aria-label": "Message",
      spellcheck: "true",
      "data-placeholder": "Write your message… (Ctrl+M: equation · ``` code block · `inline code`)",
    });
    area.innerHTML = "<p><br></p>";
    const pop = el("div", { class: "rte-pop", hidden: true });
    const fileInput = el("input", {
      type: "file",
      multiple: true,
      hidden: true,
      accept: "image/*,application/pdf,.pdf,.zip,.rar,.7z,.tar,.gz,.tgz,.bz2,.tbz2,.xz,.txz,.zst",
    });
    const fileList = el("ul", { class: "rte-files", "aria-label": "Attached files" });
    const fileInfo = el("p", { class: "rte-files-info", "aria-live": "polite" });
    const drop = el("div", { class: "rte-drop", hidden: true, text: "Drop the files here to attach them" });
    host.append(toolbar, pop, area, drop, fileList, fileInfo, fileInput);

    // ---------------- selection
    const inArea = (node) => node && (node === area || area.contains(node));
    function saveRange() {
      const s = getSelection();
      if (s.rangeCount && inArea(s.anchorNode)) state.range = s.getRangeAt(0).cloneRange();
    }
    function restoreRange() {
      area.focus({ preventScroll: true });
      if (!state.range) return;
      const s = getSelection();
      s.removeAllRanges();
      s.addRange(state.range);
    }
    function closest(tagRe) {
      const s = getSelection();
      if (!s.rangeCount) return null;
      let n = s.anchorNode;
      while (n && n !== area) {
        if (n.nodeType === 1 && tagRe.test(n.tagName)) return n;
        n = n.parentNode;
      }
      return null;
    }
    const inCode = () => closest(/^PRE$/);

    document.execCommand("defaultParagraphSeparator", false, "p");
    exec("styleWithCSS", true);

    // ---------------- toolbar state
    function refresh() {
      const s = getSelection();
      if (!s.rangeCount || !inArea(s.anchorNode)) return;
      for (const cmd of ["bold", "italic", "underline", "strikeThrough", "superscript", "subscript", "insertUnorderedList", "insertOrderedList"]) {
        let on = false;
        try {
          on = document.queryCommandState(cmd);
        } catch (e) {
          /* not supported */
        }
        const b = $(`[data-act="${cmd}"]`, toolbar);
        b.classList.toggle("on", on);
        b.setAttribute("aria-pressed", String(on));
      }
      const pre = inCode();
      $('[data-act="codeblock"]', toolbar).classList.toggle("on", Boolean(pre));
      $('[data-act="code"]', toolbar).classList.toggle("on", Boolean(closest(/^CODE$/)));
      blockSelect.value = pre ? "pre" : closest(/^BLOCKQUOTE$/) ? "blockquote" : closest(/^H[1-6]$/) ? "h3" : "p";
      let fore = "";
      try {
        fore = hexColour(document.queryCommandValue("foreColor"));
      } catch (e) {
        /* ignore */
      }
      colourBar.style.background = fore || INK;
    }
    document.addEventListener("selectionchange", () => {
      if (inArea(getSelection().anchorNode)) {
        saveRange();
        refresh();
      }
    });

    // ---------------- popovers
    let popFor = null;
    function closePop() {
      pop.hidden = true;
      pop.replaceChildren();
      if (popFor) popFor.setAttribute("aria-expanded", "false");
      popFor = null;
    }
    function openPop(button, content) {
      if (popFor === button) return closePop();
      closePop();
      saveRange();
      popFor = button;
      button.setAttribute("aria-expanded", "true");
      pop.append(content);
      pop.hidden = false;
      const left = Math.max(0, Math.min(button.offsetLeft, host.clientWidth - pop.offsetWidth));
      pop.style.left = `${left}px`;
      pop.style.top = `${toolbar.offsetTop + toolbar.offsetHeight + 4}px`;
    }
    const outside = (e) => {
      if (!pop.hidden && !pop.contains(e.target) && !(popFor && popFor.contains(e.target))) closePop();
    };
    document.addEventListener("mousedown", outside);
    document.addEventListener("touchstart", outside, { passive: true });
    host.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !pop.hidden) {
        const b = popFor;
        closePop();
        if (b) b.focus();
      }
    });

    function tabbedGrid(tabs, onPick, { cls = "", names = {} } = {}) {
      const box = el("div", { class: `rte-grid-box ${cls}` });
      const bar = el("div", { class: "rte-tabs", role: "tablist" });
      const grid = el("div", { class: "rte-grid" });
      const show = (name) => {
        bar.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.tab === name));
        grid.replaceChildren(
          ...tabs[name].map((item) => {
            const [label, value, tip] = Array.isArray(item) ? [item[0], item[1], item[1]] : [item, item, item];
            return el("button", { type: "button", class: "rte-cell", title: tip, text: label, onclick: () => onPick(value) });
          }),
        );
      };
      for (const name of Object.keys(tabs)) {
        bar.append(el("button", { type: "button", role: "tab", "data-tab": name, title: names[name] || name, text: name, onclick: () => show(name) }));
      }
      box.append(bar, grid);
      show(Object.keys(tabs)[0]);
      return box;
    }

    function insertText(text) {
      restoreRange();
      exec("insertText", text);
      saveRange();
    }

    function colourBox(mode) {
      const list = mode === "fore" ? COLOURS : HIGHLIGHTS;
      const apply = (c) => {
        restoreRange();
        if (mode === "fore") exec("foreColor", c || INK);
        else exec("hiliteColor", c || "transparent");
        saveRange();
        refresh();
        closePop();
      };
      const custom = el("input", { type: "color", value: mode === "fore" ? "#1565c0" : "#fff59d", title: "Any colour" });
      custom.addEventListener("change", () => apply(custom.value));
      return el("div", { class: "rte-colours" }, [
        el("div", { class: "rte-swatches" }, list.map((c) => el("button", { type: "button", class: "rte-swatch", style: `background:${c}`, title: c, "aria-label": c, onclick: () => apply(c) }))),
        el("div", { class: "rte-colour-row" }, [
          el("button", { type: "button", class: "rte-small", text: mode === "fore" ? "Automatic" : "None", onclick: () => apply("") }),
          el("label", {}, ["Other colour: ", custom]),
        ]),
      ]);
    }

    function linkBox() {
      const a = closest(/^A$/);
      const input = el("input", { type: "url", placeholder: "https://…", value: a ? a.getAttribute("href") : "", "aria-label": "Address of the link" });
      const apply = () => {
        let url = input.value.trim();
        if (!url) return;
        if (!/^(https?:|mailto:)/i.test(url)) url = /@/.test(url) && !/\//.test(url) ? `mailto:${url}` : `https://${url}`;
        restoreRange();
        const s = getSelection();
        if (s.isCollapsed && !a) exec("insertHTML", `<a href="${esc(url)}">${esc(url)}</a>`);
        else exec("createLink", url);
        closePop();
      };
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          apply();
        }
      });
      const box = el("div", { class: "rte-link" }, [
        input,
        el("button", { type: "button", class: "rte-small primary", text: "Apply", onclick: apply }),
        a ? el("button", { type: "button", class: "rte-small", text: "Remove link", onclick: () => { restoreRange(); exec("unlink"); closePop(); } }) : null,
      ]);
      setTimeout(() => input.focus(), 0);
      return box;
    }

    // ---------------- code
    function toggleCodeBlock() {
      restoreRange();
      if (inCode()) exec("formatBlock", "p");
      else exec("formatBlock", "pre");
      ensureTrailingParagraph();
      refresh();
    }
    function toggleInlineCode() {
      restoreRange();
      const code = closest(/^CODE$/);
      const s = getSelection();
      if (code) {
        const r = document.createRange();
        r.selectNode(code);
        s.removeAllRanges();
        s.addRange(r);
        exec("insertHTML", esc(code.textContent));
      } else if (!s.isCollapsed) {
        exec("insertHTML", `<code>${esc(s.toString())}</code>\u200b`);
      } else {
        exec("insertHTML", "<code>\u200b</code>");
      }
      refresh();
    }
    // Text of the line of the caret in a code block, up to the caret.
    function lineBeforeCaret() {
      const s = getSelection();
      const r = s.getRangeAt(0).cloneRange();
      const pre = inCode();
      r.setStart(pre, 0);
      const frag = r.cloneContents();
      let text = "";
      const walk = (n) => {
        if (n.nodeType === 3) text += n.data;
        else if (n.nodeName === "BR") text += "\n";
        else n.childNodes.forEach(walk);
      };
      frag.childNodes.forEach(walk);
      return text.slice(text.lastIndexOf("\n") + 1);
    }
    // A new line inside a code block. Safari (WebKit) turns an inserted "\n" into a new block, so a real
    // line break is used where the browser has it.
    function codeNewline(indent) {
      let done = false;
      try {
        done = document.queryCommandSupported("insertLineBreak") && exec("insertLineBreak");
      } catch (e) {
        done = false;
      }
      if (!done) exec("insertText", "\n");
      if (indent) exec("insertText", indent);
    }
    // Several lines into a code block (pasting).
    function insertCodeText(text) {
      text.replace(/\r\n?/g, "\n").split("\n").forEach((line, k) => {
        if (k) codeNewline("");
        if (line) exec("insertText", line);
      });
    }
    // Indents (dir = 1) or dedents (dir = -1) the line of the caret in a code block by 4 spaces; the
    // caret keeps its place in the text. (Tab / Shift+Tab, and the indent buttons, for phones.)
    function shiftLine(dir) {
      const line = lineBeforeCaret();
      const s = getSelection();
      s.collapseToEnd();
      for (let k = 0; k < line.length; k += 1) s.modify("move", "backward", "character");
      let n = 0;
      if (dir > 0) {
        exec("insertText", "    ");
        n = -4;
      } else {
        for (; n < 4; n += 1) {
          s.modify("extend", "forward", "character");
          if (s.toString().slice(-1) !== " ") {
            s.modify("extend", "backward", "character");
            break;
          }
        }
        if (n) exec("delete");
      }
      for (let k = 0; k < line.length - n - (dir > 0 ? 4 : 0); k += 1) s.modify("move", "forward", "character");
    }
    function codeKey(e) {
      const pre = inCode();
      if (!pre) return false;
      if (e.key === "Tab") {
        e.preventDefault();
        if (e.shiftKey) shiftLine(-1);
        else exec("insertText", "    ");
        return true;
      }
      if ((e.key === "}" || e.key === "]" || e.key === ")") && !e.ctrlKey && !e.metaKey) {
        // a closing bracket on a blank line goes back one level of indentation
        const line = lineBeforeCaret();
        if (line && !line.trim() && getSelection().isCollapsed) for (let k = 0; k < Math.min(4, line.length); k += 1) exec("delete");
        return false; // the character itself is typed as usual
      }
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        const line = lineBeforeCaret();
        const s = getSelection();
        // Enter on an empty last line leaves the block
        const after = document.createRange();
        after.setStart(s.getRangeAt(0).endContainer, s.getRangeAt(0).endOffset);
        after.setEnd(pre, pre.childNodes.length);
        const rest = after.toString().replace(/\u200b/g, "");
        if (!line.trim() && !rest.trim()) {
          // remove the empty line, then a new paragraph after the block
          for (let k = 0; k < line.length; k += 1) exec("delete");
          // drop the line break(s) and blanks left at the end of the block (browsers differ here)
          while (pre.lastChild && (pre.lastChild.nodeName === "BR" || (pre.lastChild.nodeType === 3 && !pre.lastChild.data.replace(/[\s\u200b]/g, "")))) pre.lastChild.remove();
          const p = el("p", {}, [el("br")]);
          pre.after(p);
          const r = document.createRange();
          r.setStart(p, 0);
          s.removeAllRanges();
          s.addRange(r);
          return true;
        }
        const indent = /^[ \t]*/.exec(line)[0] + (/[{[(:]\s*$/.test(line) ? "    " : "");
        codeNewline(indent);
        return true;
      }
      return false;
    }
    // `code` -> inline code; ``` at the start of an empty line -> code block
    function markdownTriggers(e) {
      if (e.inputType !== "insertText" || e.data !== "`" || inCode()) return;
      const s = getSelection();
      const node = s.anchorNode;
      if (!node || node.nodeType !== 3) return;
      const before = node.data.slice(0, s.anchorOffset);
      const block = closest(/^(P|DIV|H[1-6]|LI)$/);
      if (block && block.textContent.replace(/\u200b/g, "").trim() === "```") {
        block.textContent = "";
        block.append(el("br"));
        const r = document.createRange();
        r.setStart(block, 0);
        s.removeAllRanges();
        s.addRange(r);
        exec("formatBlock", "pre");
        ensureTrailingParagraph();
        return;
      }
      const m = /(^|[^`])`([^`\n]+)`$/.exec(before);
      if (!m || closest(/^CODE$/)) return;
      const start = s.anchorOffset - m[2].length - 2;
      const r = document.createRange();
      r.setStart(node, start);
      r.setEnd(node, s.anchorOffset);
      s.removeAllRanges();
      s.addRange(r);
      exec("insertHTML", `<code>${esc(m[2])}</code>\u200b`);
    }
    function ensureTrailingParagraph() {
      const last = area.lastElementChild;
      if (!last || /^(PRE|BLOCKQUOTE|UL|OL|H[1-6])$/.test(last.tagName) || last.querySelector('img.rte-eq[data-display="1"]')) area.append(el("p", {}, [el("br")]));
    }

    // Plain text that looks like program code (for pasting).
    function looksLikeCode(text) {
      const lines = text.split(/\r?\n/).filter((l) => l.trim());
      if (lines.length < 2) return false;
      const codey = lines.filter((l) =>
        /^(\t| {2,})\S/.test(l) ||
        /[;{}]\s*$/.test(l) ||
        /^\s*(def|class|import|from|return|if|elif|else|for|while|function|const|let|var|public|private|static|void|int|double|float|#include|using|namespace|module|end|subroutine|program|do|\\begin|\\end|SELECT|print\(|echo|sudo|cd|git)\b/.test(l) ||
        /(==|!=|=>|->|::|\+\+|&&|\|\|)/.test(l),
      );
      return codey.length >= Math.max(2, Math.ceil(lines.length * 0.6));
    }

    // ---------------- equations
    const dlg = buildEquationDialog();
    // An equation in the text is an image of its SVG (an atomic inline object: browsers place, select and
    // delete it reliably, unlike a non-editable span, which Chrome pushes out of a paragraph's end).
    function eqHTML(svg, tex, display, colour) {
      const copy = svg.cloneNode(true);
      const style = `width:${copy.getAttribute("width")};height:${copy.getAttribute("height")};vertical-align:${copy.style.verticalAlign || "0"}`;
      copy.setAttribute("style", `color:${colour || INK}`);
      const xml = new XMLSerializer().serializeToString(copy);
      const src = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(xml)))}`;
      return `<img class="rte-eq" src="${src}" alt="${esc(tex)}" title="${esc(tex)} (click to edit)" data-tex="${esc(tex)}" ` +
        `data-display="${display ? 1 : 0}"${colour ? ` data-colour="${esc(colour)}"` : ""} style="${style}">`;
    }
    async function insertEquation(tex, display, colour, target) {
      const svg = await texSVG(tex, display);
      restoreRange();
      if (target && area.contains(target)) {
        const r = document.createRange();
        r.selectNode(target);
        const s = getSelection();
        s.removeAllRanges();
        s.addRange(r);
      }
      exec("insertHTML", eqHTML(svg, tex, display, colour).replace("<img ", '<img data-fresh="1" '));
      const img = area.querySelector('img[data-fresh="1"]');
      if (img) {
        img.removeAttribute("data-fresh");
        if (display) {
          // continue on a new line under an equation that stands on its own line
          let block = img;
          while (block.parentNode !== area && !/^(P|DIV|LI|H[1-6]|BLOCKQUOTE)$/.test(block.parentNode.tagName)) block = block.parentNode;
          block = block.parentNode === area ? block : block.parentNode;
          let next = block.nextElementSibling;
          if (!next || next.textContent.trim() || next.querySelector("img") || next.tagName !== "P") {
            next = el("p", {}, [el("br")]);
            block.after(next);
          }
          const r = document.createRange();
          r.setStart(next, 0);
          const s = getSelection();
          s.removeAllRanges();
          s.addRange(r);
        }
      }
      ensureTrailingParagraph();
      saveRange();
      changed();
    }
    area.addEventListener("click", (e) => {
      const eq = e.target.closest(".rte-eq");
      if (!eq || !area.contains(eq)) return;
      dlg.open({ tex: eq.dataset.tex, display: eq.dataset.display === "1", colour: eq.dataset.colour || "", target: eq });
    });

    function buildEquationDialog() {
      const tex = el("textarea", { class: "rte-tex", rows: "3", spellcheck: "false", "aria-label": "Equation in LaTeX", placeholder: "e.g.  T^{\\mu}{}_{\\nu} = g^{\\mu\\alpha} T_{\\alpha\\nu}" });
      const preview = el("div", { class: "rte-preview", "aria-live": "polite" });
      const error = el("p", { class: "rte-tex-error" });
      const inline = el("input", { type: "radio", name: "rte-eq-mode", value: "0", checked: true });
      const block = el("input", { type: "radio", name: "rte-eq-mode", value: "1" });
      let colour = "";
      const swatches = el("div", { class: "rte-swatches small" }, [
        el("button", { type: "button", class: "rte-swatch auto on", title: "Automatic (text colour)", "aria-label": "Automatic colour", text: "A" }),
        ...COLOURS.slice(3, 12).map((c) => el("button", { type: "button", class: "rte-swatch", style: `background:${c}`, title: c, "aria-label": c, "data-c": c })),
      ]);
      swatches.addEventListener("click", (e) => {
        const b = e.target.closest(".rte-swatch");
        if (!b) return;
        colour = b.dataset.c || "";
        swatches.querySelectorAll(".rte-swatch").forEach((x) => x.classList.toggle("on", x === b));
        render();
      });

      // snippets into the TeX box
      const put = (snippet) => {
        const a = tex.selectionStart;
        const b = tex.selectionEnd;
        const sel = tex.value.slice(a, b);
        const [pre, post = ""] = snippet.split("@@");
        const glue = /\\[a-zA-Z]+$/.test(pre) && /^[a-zA-Z]/.test(tex.value.slice(b)) ? " " : "";
        tex.value = tex.value.slice(0, a) + pre + sel + post + glue + tex.value.slice(b);
        const caret = a + pre.length + sel.length + (snippet.includes("@@") ? 0 : post.length + glue.length);
        tex.focus();
        tex.setSelectionRange(caret, caret);
        render();
      };
      const palette = tabbedGrid(TEX, put, { cls: "rte-texgrid" });

      // tensor builder
      const kernel = el("input", { type: "text", value: "T", class: "rte-kernel", "aria-label": "Tensor symbol", title: "Symbol (Greek names such as Gamma or Γ work)" });
      const slotsBox = el("div", { class: "rte-slots" });
      const stagger = el("input", { type: "checkbox", checked: true });
      const tPreview = el("code", { class: "rte-tensor-tex" });
      let slots = [{ up: true, name: "mu" }, { up: false, name: "nu" }];
      const drawSlots = () => {
        slotsBox.replaceChildren(
          ...slots.map((s, k) =>
            el("span", { class: `rte-slot ${s.up ? "up" : "down"}` }, [
              el("button", { type: "button", class: "rte-slot-pos", title: s.up ? "Upper index (click: lower)" : "Lower index (click: upper)", text: s.up ? "▲" : "▼", onclick: () => { s.up = !s.up; drawSlots(); } }),
              el("input", { type: "text", value: s.name, size: "4", "aria-label": `Index ${k + 1}`, title: "Letter, number, Greek name (mu, nu, alpha…) or Greek letter", oninput: (e) => { s.name = e.target.value; tPreview.textContent = currentTensor(); } }),
              el("button", { type: "button", class: "rte-slot-x", title: "Remove this index", "aria-label": "Remove this index", text: "×", onclick: () => { slots.splice(k, 1); drawSlots(); } }),
            ]),
          ),
        );
        tPreview.textContent = currentTensor();
      };
      const currentTensor = () => tensorTeX(kernel.value, slots, stagger.checked);
      kernel.addEventListener("input", () => (tPreview.textContent = currentTensor()));
      stagger.addEventListener("change", () => (tPreview.textContent = currentTensor()));
      const tensor = el("div", { class: "rte-tensor" }, [
        el("div", { class: "rte-tensor-row" }, [
          el("label", {}, ["Symbol ", kernel]),
          slotsBox,
          el("button", { type: "button", class: "rte-small", text: "+ upper", onclick: () => { slots.push({ up: true, name: "" }); drawSlots(); slotsBox.lastChild.querySelector("input").focus(); } }),
          el("button", { type: "button", class: "rte-small", text: "+ lower", onclick: () => { slots.push({ up: false, name: "" }); drawSlots(); slotsBox.lastChild.querySelector("input").focus(); } }),
        ]),
        el("div", { class: "rte-tensor-row" }, [
          el("label", { class: "rte-small-label" }, [stagger, " staggered (indices keep their order)"]),
          tPreview,
          el("button", { type: "button", class: "rte-small primary", text: "Put into the equation", onclick: () => put(currentTensor()) }),
        ]),
      ]);
      drawSlots();

      let timer = null;
      let seq = 0;
      async function render() {
        clearTimeout(timer);
        timer = setTimeout(async () => {
          const my = (seq += 1);
          const t = tex.value.trim();
          error.textContent = "";
          if (!t) {
            preview.replaceChildren(el("span", { class: "rte-preview-empty", text: "The equation appears here as it will be sent." }));
            return;
          }
          preview.classList.add("busy");
          try {
            const svg = await texSVG(t, block.checked);
            if (my !== seq) return;
            preview.replaceChildren(svg.cloneNode(true));
            preview.style.color = colour || INK;
          } catch (err) {
            if (my !== seq) return;
            error.textContent = err.message;
          } finally {
            preview.classList.remove("busy");
          }
        }, 180);
      }
      tex.addEventListener("input", render);
      inline.addEventListener("change", render);
      block.addEventListener("change", render);
      tex.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          ok.click();
        }
      });

      const ok = el("button", { type: "button", class: "msg-send rte-ok", text: "Insert" });
      const cancel = el("button", { type: "button", class: "rte-small", text: "Cancel" });
      const dialog = el("dialog", { class: "rte-dialog", "aria-label": "Equation" }, [
        el("div", { class: "rte-dlg-head" }, [
          el("strong", { text: "Equation (LaTeX)" }),
          el("button", { type: "button", class: "rte-x", "aria-label": "Close", title: "Close", text: "×", onclick: () => dialog.close() }),
        ]),
        palette,
        el("details", { class: "rte-tensor-box" }, [el("summary", { text: "Tensor indices: upper, lower and mixed" }), tensor]),
        tex,
        preview,
        error,
        el("div", { class: "rte-dlg-row" }, [
          el("label", { class: "rte-small-label" }, [inline, " in the text"]),
          el("label", { class: "rte-small-label" }, [block, " on its own line (centred)"]),
          el("span", { class: "rte-small-label", text: "colour:" }),
          swatches,
        ]),
        el("div", { class: "rte-dlg-actions" }, [
          el("span", { class: "rte-hint", text: "Ctrl+Enter inserts. Indices: x^{2}, T_{\\mu\\nu}, mixed T^{\\mu}{}_{\\nu}." }),
          cancel,
          ok,
        ]),
      ]);
      document.body.append(dialog);
      if (typeof dialog.showModal !== "function") {
        // browsers without <dialog> (Safari before 15.4, Firefox before 98): the same window, by hand
        dialog.classList.add("rte-dialog-fallback");
        const backdrop = el("div", { class: "rte-backdrop", hidden: true, onclick: () => dialog.close() });
        document.body.append(backdrop);
        dialog.showModal = () => {
          dialog.setAttribute("open", "");
          backdrop.hidden = false;
        };
        dialog.close = () => {
          if (!dialog.hasAttribute("open")) return;
          dialog.removeAttribute("open");
          backdrop.hidden = true;
          dialog.dispatchEvent(new Event("close"));
        };
        dialog.addEventListener("keydown", (e) => {
          if (e.key === "Escape") dialog.close();
        });
      }
      cancel.addEventListener("click", () => dialog.close());
      dialog.addEventListener("close", () => restoreRange());
      ok.addEventListener("click", async () => {
        const t = tex.value.trim();
        if (!t) return dialog.close();
        const target = state.editing;
        ok.disabled = true;
        try {
          dialog.close();
          await insertEquation(t, block.checked, colour, target);
        } catch (err) {
          dialog.showModal();
          error.textContent = err.message;
        } finally {
          ok.disabled = false;
        }
      });

      return {
        open({ tex: t = "", display = false, colour: c = "", tensorOpen = false, target = null } = {}) {
          state.editing = target;
          if (!target) saveRange();
          tex.value = t;
          (display ? block : inline).checked = true;
          colour = c;
          swatches.querySelectorAll(".rte-swatch").forEach((x) => x.classList.toggle("on", (x.dataset.c || "") === c));
          $(".rte-tensor-box", dialog).open = tensorOpen;
          dialog.showModal();
          preview.replaceChildren(el("span", { class: "rte-preview-empty", text: "Loading the equation renderer…" }));
          mathjax().then(render, (err) => (error.textContent = err.message));
          (tensorOpen ? kernel : tex).focus();
        },
      };
    }
    function openEquation(tensorOpen) {
      saveRange();
      const s = getSelection();
      const selected = s.rangeCount && inArea(s.anchorNode) && !s.isCollapsed ? s.toString().trim() : "";
      dlg.open({ tex: selected, tensorOpen });
    }

    // ---------------- files
    const ARCHIVE = /\.(zip|rar|7z|tar|gz|tgz|bz2|tbz2?|xz|txz|zst)$/i;
    const allowed = (f) => /^image\//.test(f.type) || f.type === "application/pdf" || /\.pdf$/i.test(f.name) || ARCHIVE.test(f.name);
    const total = () => state.files.reduce((s, f) => s + f.size, 0);
    function addFiles(list) {
      const problems = [];
      for (const f of list) {
        if (!allowed(f)) problems.push(`${f.name}: only images, PDFs and compressed files can be attached`);
        else if (state.files.length >= MAX_FILES) problems.push(`${f.name}: at most ${MAX_FILES} files`);
        else if (total() + f.size > MAX_TOTAL) problems.push(`${f.name} (${kb(f.size)}): the attachments would pass 25 MB, Gmail's limit`);
        else if (state.files.some((g) => g.name === f.name && g.size === f.size)) problems.push(`${f.name} is already attached`);
        else state.files.push(f);
      }
      drawFiles(problems);
    }
    function drawFiles(problems = []) {
      fileList.replaceChildren(
        ...state.files.map((f, k) => {
          const icon = /^image\//.test(f.type)
            ? el("img", { src: URL.createObjectURL(f), alt: "", onload: (e) => URL.revokeObjectURL(e.target.src) })
            : el("i", { class: `fa-solid ${/pdf/.test(f.type) || /\.pdf$/i.test(f.name) ? "fa-file-pdf" : "fa-file-zipper"}`, "aria-hidden": "true" });
          return el("li", {}, [
            icon,
            el("span", { class: "rte-file-name", text: f.name, title: f.name }),
            el("span", { class: "rte-file-size", text: kb(f.size) }),
            el("button", { type: "button", class: "rte-x", title: `Remove ${f.name}`, "aria-label": `Remove ${f.name}`, text: "×", onclick: () => { state.files.splice(k, 1); drawFiles(); } }),
          ]);
        }),
      );
      const info = state.files.length ? `${state.files.length} file${state.files.length > 1 ? "s" : ""}, ${kb(total())} of 25 MB` : "";
      fileInfo.textContent = [info, ...problems].filter(Boolean).join(" · ");
      fileInfo.classList.toggle("error", problems.length > 0);
    }
    fileInput.addEventListener("change", () => {
      addFiles([...fileInput.files]);
      fileInput.value = "";
    });
    let dragDepth = 0;
    host.addEventListener("dragenter", (e) => {
      if (![...(e.dataTransfer.types || [])].includes("Files")) return;
      dragDepth += 1;
      drop.hidden = false;
    });
    host.addEventListener("dragleave", () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (!dragDepth) drop.hidden = true;
    });
    host.addEventListener("dragover", (e) => {
      if ([...(e.dataTransfer.types || [])].includes("Files")) e.preventDefault();
    });
    host.addEventListener("drop", (e) => {
      dragDepth = 0;
      drop.hidden = true;
      if (e.dataTransfer.files && e.dataTransfer.files.length) {
        e.preventDefault();
        addFiles([...e.dataTransfer.files]);
      }
    });

    // ---------------- events
    toolbar.addEventListener("mousedown", (e) => {
      if (e.target.closest("button")) e.preventDefault(); // keep the selection in the text
    });
    toolbar.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-act]");
      if (!b) return;
      const act = b.dataset.act;
      if (["fore", "hilite", "chars", "emoji", "link"].includes(act)) {
        const content =
          act === "fore" ? colourBox("fore")
          : act === "hilite" ? colourBox("hilite")
          : act === "chars" ? tabbedGrid(CHARS, insertText, { cls: "rte-chargrid" })
          : act === "emoji" ? tabbedGrid(EMOJI, insertText, { cls: "rte-emojigrid", names: EMOJI_NAMES })
          : linkBox();
        openPop(b, content);
        return;
      }
      closePop();
      if (act === "equation") return openEquation(false);
      if (act === "tensor") return openEquation(true);
      if (act === "attach") return fileInput.click();
      if (act === "codeblock") return toggleCodeBlock();
      if (act === "code") return toggleInlineCode();
      restoreRange();
      if ((act === "indent" || act === "outdent") && inCode()) {
        shiftLine(act === "indent" ? 1 : -1);
        saveRange();
        return changed();
      }
      exec(act);
      saveRange();
      refresh();
      changed();
    });
    blockSelect.addEventListener("change", () => {
      restoreRange();
      const v = blockSelect.value;
      if (v === "blockquote" && closest(/^BLOCKQUOTE$/)) return;
      if (v !== "blockquote" && closest(/^BLOCKQUOTE$/)) exec("outdent");
      exec("formatBlock", v);
      ensureTrailingParagraph();
      refresh();
      changed();
    });

    area.addEventListener("keydown", (e) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && !e.shiftKey && (e.key === "m" || e.key === "M")) {
        e.preventDefault();
        return openEquation(false);
      }
      if (mod && (e.key === "k" || e.key === "K")) {
        e.preventDefault();
        return openPop($('[data-act="link"]', toolbar), linkBox());
      }
      if (mod && e.key === "`") {
        e.preventDefault();
        return toggleInlineCode();
      }
      if (codeKey(e)) return;
      if (e.key === "Tab" && closest(/^LI$/)) {
        e.preventDefault();
        exec(e.shiftKey ? "outdent" : "indent");
      }
    });
    area.addEventListener("input", (e) => {
      markdownTriggers(e);
      changed();
    });
    area.addEventListener("paste", (e) => {
      const cd = e.clipboardData;
      if (!cd) return;
      const files = [...(cd.files || [])];
      const text = cd.getData("text/plain");
      if (files.length && !text) {
        e.preventDefault();
        addFiles(files);
        return;
      }
      e.preventDefault();
      if (!text) return;
      if (inCode()) insertCodeText(text);
      else if (looksLikeCode(text)) {
        exec("insertHTML", `<pre>${esc(text.replace(/\r\n?/g, "\n").replace(/\n+$/, "")).replace(/\n/g, "<br>")}</pre><p><br></p>`);
      } else exec("insertText", text);
      changed();
    });

    // ---------------- draft
    let saveTimer = null;
    function changed() {
      const empty = !area.textContent.replace(/[\u200b\s]/g, "") && !area.querySelector(".rte-eq");
      area.classList.toggle("is-empty", empty);
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        try {
          if (empty) localStorage.removeItem(DRAFT);
          else localStorage.setItem(DRAFT, area.innerHTML);
        } catch (e) {
          /* storage full or blocked: the draft is simply not kept */
        }
      }, 400);
    }
    try {
      const saved = localStorage.getItem(DRAFT);
      if (saved) {
        const t = document.createElement("template");
        t.innerHTML = saved;
        t.content.querySelectorAll("script, style, iframe, object, embed, link, meta").forEach((n) => n.remove());
        t.content.querySelectorAll("*").forEach((n) => [...n.attributes].forEach((a) => /^on/i.test(a.name) && n.removeAttribute(a.name)));
        area.replaceChildren(t.content);
        changed();
      }
    } catch (e) {
      /* no storage */
    }

    // ---------------- serialization (for messages.js)
    // doc: blocks { t: "p" | "h", c: inlines } | { t: "quote", c: blocks } | { t: "ul" | "ol", items: blocks[] }
    //      | { t: "code", v } | { t: "eq", id } ; inlines: { t: "text", v, b, i, u, s, sup, sub, code, c, bg, a }
    //      | { t: "br" } | { t: "eq", id }
    function serialize() {
      const eqs = [];
      const eqIds = new Map();
      const eqId = (node) => {
        const key = `${node.dataset.display}|${node.dataset.colour || ""}|${node.dataset.tex}`;
        if (!eqIds.has(key)) {
          eqIds.set(key, `eq${eqs.length + 1}`);
          eqs.push({ id: `eq${eqs.length + 1}`, tex: node.dataset.tex, display: node.dataset.display === "1", colour: node.dataset.colour || "" });
        }
        return eqIds.get(key);
      };
      const isEq = (n) => n.nodeType === 1 && n.classList.contains("rte-eq");
      const isDisplayEq = (n) => isEq(n) && n.dataset.display === "1";
      const BLOCK = /^(P|DIV|H[1-6]|BLOCKQUOTE|PRE|UL|OL|LI|SECTION|ARTICLE|HEADER|FOOTER|TABLE)$/;
      const isBlock = (n) => n.nodeType === 1 && (BLOCK.test(n.tagName) || isDisplayEq(n));

      function fmtOf(n, f) {
        const g = { ...f };
        const tag = n.tagName;
        if (tag === "B" || tag === "STRONG") g.b = 1;
        if (tag === "I" || tag === "EM") g.i = 1;
        if (tag === "U" || tag === "INS") g.u = 1;
        if (tag === "S" || tag === "STRIKE" || tag === "DEL") g.s = 1;
        if (tag === "SUP") (g.sup = 1), delete g.sub;
        if (tag === "SUB") (g.sub = 1), delete g.sup;
        if (tag === "CODE" || tag === "KBD" || tag === "SAMP" || tag === "TT") g.code = 1;
        if (tag === "A" && n.getAttribute("href")) g.a = n.getAttribute("href");
        if (tag === "FONT" && n.getAttribute("color")) g.c = hexColour(n.getAttribute("color"));
        const st = n.style;
        if (st) {
          if (/bold|bolder|[6-9]00/.test(st.fontWeight)) g.b = 1;
          else if (/normal|[1-4]00/.test(st.fontWeight)) delete g.b;
          if (st.fontStyle === "italic" || st.fontStyle === "oblique") g.i = 1;
          else if (st.fontStyle === "normal") delete g.i;
          const deco = `${st.textDecoration} ${st.textDecorationLine}`;
          if (/underline/.test(deco)) g.u = 1;
          if (/line-through/.test(deco)) g.s = 1;
          if (st.verticalAlign === "super") (g.sup = 1), delete g.sub;
          if (st.verticalAlign === "sub") (g.sub = 1), delete g.sup;
          if (st.color) g.c = hexColour(st.color);
          if (st.backgroundColor) g.bg = hexColour(st.backgroundColor);
        }
        if (g.c === INK || !g.c) delete g.c;
        if (!g.bg) delete g.bg;
        return g;
      }

      function pushText(out, v, f) {
        v = v.replace(/\u200b/g, "").replace(/[\t\r\n]+/g, " ");
        if (!v) return;
        const last = out[out.length - 1];
        const key = JSON.stringify(f);
        if (last && last.t === "text" && last._k === key) last.v += v;
        else out.push({ t: "text", v, ...f, _k: key });
      }
      function inlines(node, f, out) {
        for (const ch of node.childNodes) {
          if (ch.nodeType === 3) pushText(out, ch.data, f);
          else if (ch.nodeType !== 1) continue;
          else if (ch.tagName === "BR") out.push({ t: "br" });
          else if (isEq(ch)) out.push({ t: "eq", id: eqId(ch) });
          else if (/^(SCRIPT|STYLE|SVG|IMG)$/i.test(ch.tagName)) continue;
          else inlines(ch, fmtOf(ch, f), out);
        }
        return out;
      }
      function tidy(runs) {
        while (runs.length && runs[runs.length - 1].t === "br") runs.pop();
        runs.forEach((r) => delete r._k);
        return runs;
      }
      function codeText(pre) {
        let s = "";
        const walk = (n) => {
          if (n.nodeType === 3) s += n.data;
          else if (n.nodeName === "BR") s += "\n";
          else if (n.nodeType === 1) {
            if (/^(DIV|P)$/.test(n.tagName) && s && !s.endsWith("\n")) s += "\n";
            n.childNodes.forEach(walk);
          }
        };
        pre.childNodes.forEach(walk);
        return s.replace(/\u200b/g, "").replace(/\u00a0/g, " ").replace(/(\n[ \t]*)+$/, ""); // no blank lines at the end
      }
      function list(node, f) {
        const items = [];
        for (const ch of node.children) {
          if (ch.tagName === "LI") items.push(blocks(ch, f, []));
          else if (ch.tagName === "UL" || ch.tagName === "OL") {
            if (!items.length) items.push([]);
            items[items.length - 1].push(list(ch, f));
          }
        }
        return { t: node.tagName === "OL" ? "ol" : "ul", items };
      }
      function blocks(container, f, out) {
        let pending = [];
        const flush = () => {
          const runs = tidy(pending.reduce((acc, n) => (n.nodeType === 3 ? (pushText(acc, n.data, f), acc) : n.tagName === "BR" ? (acc.push({ t: "br" }), acc) : isEq(n) ? (acc.push({ t: "eq", id: eqId(n) }), acc) : inlines(n, fmtOf(n, f), acc)), []));
          if (runs.length) out.push({ t: "p", c: runs });
          pending = [];
        };
        for (const ch of container.childNodes) {
          if (!isBlock(ch)) {
            if (ch.nodeType === 3 || ch.nodeType === 1) pending.push(ch);
            continue;
          }
          flush();
          const tag = ch.tagName;
          if (isDisplayEq(ch)) out.push({ t: "eq", id: eqId(ch) });
          else if (tag === "PRE") out.push({ t: "code", v: codeText(ch) });
          else if (tag === "BLOCKQUOTE") out.push({ t: "quote", c: blocks(ch, fmtOf(ch, f), []) });
          else if (tag === "UL" || tag === "OL") out.push(list(ch, f));
          else if (/^H[1-6]$/.test(tag)) out.push({ t: "h", c: tidy(inlines(ch, fmtOf(ch, f), [])) });
          else {
            const before = out.length;
            blocks(ch, fmtOf(ch, f), out);
            if (out.length === before && tag !== "LI") out.push({ t: "p", c: [] }); // an empty line
          }
        }
        flush();
        return out;
      }
      const doc = blocks(area, {}, []);
      while (doc.length && doc[doc.length - 1].t === "p" && !doc[doc.length - 1].c.length) doc.pop();
      while (doc.length && doc[0].t === "p" && !doc[0].c.length) doc.shift();
      return { doc, eqs };
    }

    // Plain-text version (also the text of the e-mail program, when my mailer is not set up).
    function plainText(doc, eqs) {
      const tex = Object.fromEntries(eqs.map((e) => [e.id, e.tex]));
      const runText = (runs) =>
        runs.map((r) => {
          if (r.t === "br") return "\n";
          if (r.t === "eq") return `$${tex[r.id]}$`;
          let v = r.v.replace(/\u00a0/g, " ");
          if (r.code) v = `\`${v}\``;
          if (r.sup) v = v.length > 1 ? `^{${v}}` : `^${v}`;
          if (r.sub) v = v.length > 1 ? `_{${v}}` : `_${v}`;
          if (r.a && r.a !== r.v && r.a !== `mailto:${r.v}`) v += ` (${r.a})`;
          return v;
        }).join("");
      const blockText = (b, indent = "") => {
        switch (b.t) {
          case "p":
          case "h":
            return indent + runText(b.c).replace(/\n/g, `\n${indent}`);
          case "eq":
            return `${indent}$$ ${tex[b.id]} $$`;
          case "code":
            return `${indent}\`\`\`\n${b.v}\n${indent}\`\`\``;
          case "quote":
            return b.c.map((x) => blockText(x)).join("\n").split("\n").map((l) => `${indent}> ${l}`).join("\n");
          case "ul":
          case "ol":
            return b.items.map((item, k) => {
              const mark = b.t === "ol" ? `${k + 1}. ` : "• ";
              const inner = item.map((x) => blockText(x, `${indent}   `)).join("\n").replace(new RegExp(`^${indent}   `), "");
              return `${indent}${mark}${inner}`;
            }).join("\n");
          default:
            return "";
        }
      };
      return doc.map((b) => blockText(b)).join("\n");
    }

    // images: false skips the equation PNGs (the e-mail program fallback carries the plain text only).
    async function collect({ images = true } = {}) {
      const { doc, eqs } = serialize();
      const text = plainText(doc, eqs).trim();
      const equations = [];
      for (const e of images ? eqs : []) {
        try {
          equations.push({ ...e, ...(await equationPNG(e.tex, e.display, e.colour)) });
        } catch (error) {
          equations.push({ ...e }); // no image (old browser, renderer unreachable): the mailer writes its LaTeX
        }
      }
      return { empty: !doc.length, text, doc, equations, files: state.files.slice() };
    }
    function clear() {
      area.innerHTML = "<p><br></p>";
      state.files = [];
      drawFiles();
      changed();
      try {
        localStorage.removeItem(DRAFT);
      } catch (e) {
        /* ignore */
      }
    }

    // focus the editor from its label, and resize
    ensureTrailingParagraph();
    return { collect, clear, area, get size() { return total(); }, serialize };
  }

  document.addEventListener("DOMContentLoaded", () => {
    const host = document.querySelector("[data-rich-editor]");
    if (!host) return;
    window.RichEditor = build(host);
    window.RichEditor.tensorTeX = tensorTeX;
    window.RichEditor.equationPNG = equationPNG;
  });
})();
