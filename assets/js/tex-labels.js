// LaTeX for the physics widgets on the about page (Kerr geodesics, accretion disks): labels laid over
// a canvas (axis titles, ticks, legends, notes), status lines and tooltips.
//
// MathJax (loaded by the page) converts each TeX string once with MathJax.tex2chtml, which is
// synchronous, and the result is cloned from a cache afterwards; the CHTML style sheet is then updated
// for any new glyphs. Strings with inline math \( ... \) mixed with HTML go through TexText.html.
// Until MathJax has loaded (or if it cannot load) a plain-text rendering of the same TeX is shown, and
// the widgets redraw once it is ready (TexText.onReady).
(function () {
  const MAX = 800; // cached conversions (oldest dropped first)
  const cache = new Map();
  let ready = false;
  let dirty = false; // new glyphs since the style sheet was last updated
  const waiting = [];

  // ---- plain-text fallback (also used for aria-labels)
  const WORDS = {
    alpha: "α", beta: "β", gamma: "γ", delta: "δ", eta: "η", theta: "θ", lambda: "λ", mu: "μ", nu: "ν",
    pi: "π", rho: "ρ", sigma: "σ", tau: "τ", phi: "ϕ", varphi: "φ", omega: "ω", Delta: "Δ", Sigma: "Σ",
    odot: "⊙", le: "≤", ge: "≥", times: "×", circ: "°", infty: "∞", to: "→", pm: "±", cdot: "·",
    ldots: "…", blacktriangleleft: "◀", blacktriangleright: "▶", max: "max", cos: "cos", bar: "", quad: " ",
  };
  const SUP = { 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹", "-": "⁻", "+": "⁺", "°": "°" };
  const SUB = { 0: "₀", 1: "₁", 2: "₂", 3: "₃", 4: "₄", 5: "₅", 6: "₆", 7: "₇", 8: "₈", 9: "₉", "+": "₊", "-": "₋", "*": "*" };
  const script = (s, map, mark) => {
    const chars = [...s.trim()];
    return chars.length && chars.every((c) => c in map) ? chars.map((c) => map[c]).join("") : `${mark}${s}`;
  };

  function plain(tex) {
    return tex
      .replace(/\\(?:mathrm|textrm|text|mathit|rm)\s*\{([^{}]*)\}/g, "$1")
      .replace(/\\rm\s*/g, "")
      .replace(/\\[,;:! ]|~/g, " ")
      .replace(/\\([A-Za-z]+)\s*/g, (m, w) => (w in WORDS ? WORDS[w] : w))
      .replace(/\^\{([^{}]*)\}|\^(\S)/g, (m, g, c) => script(g !== undefined ? g : c, SUP, "^"))
      .replace(/_\{([^{}]*)\}|_(\S)/g, (m, g, c) => script(g !== undefined ? g : c, SUB, "_"))
      .replace(/[{}]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }
  const MATH = /\\\(([\s\S]+?)\\\)/g;
  // HTML with inline math -> plain text (tags dropped).
  function plainHTML(html) {
    const t = document.createElement("template");
    t.innerHTML = html.replace(MATH, (m, tex) => plain(tex));
    return t.content.textContent.replace(/\s+/g, " ").trim();
  }

  // ---- MathJax conversion
  function convert(tex) {
    let node = cache.get(tex);
    if (!node) {
      try {
        node = window.MathJax.tex2chtml(tex, { display: false, em: 16, ex: 8, containerWidth: 1280 });
      } catch (error) {
        return null;
      }
      if (cache.size >= MAX) cache.delete(cache.keys().next().value);
      cache.set(tex, node);
      dirty = true;
    }
    return node.cloneNode(true);
  }

  // Adds the CSS of glyphs used for the first time (MathJax's CHTML output only writes what is used).
  function flush() {
    if (!dirty || !ready) return;
    dirty = false;
    try {
      const doc = window.MathJax.startup.document;
      if (typeof doc.documentStyleSheet === "function") doc.documentStyleSheet();
      else doc.outputJax.styleSheet(doc);
    } catch (error) {
      /* the math is still there, possibly with a missing glyph style */
    }
  }

  function mathNode(tex) {
    const node = ready ? convert(tex) : null;
    if (node) return node;
    const span = document.createElement("span");
    span.className = "tex-fallback";
    span.textContent = plain(tex);
    return span;
  }

  const tpl = document.createElement("template");
  function appendHTML(frag, s) {
    if (!s) return;
    tpl.innerHTML = s;
    frag.appendChild(tpl.content);
  }

  // Sets the content of el to html, whose inline math \( ... \) is typeset. Does nothing if the same
  // html is already shown in the same mode (MathJax or fallback). An opening bracket just before the
  // math and punctuation just after it stay on its line (a typeset formula is a box, and browsers
  // would otherwise break a line between it and a following comma).
  function setHTML(el, html) {
    const tag = (ready ? "T" : "P") + html;
    if (el.__tex === tag) return;
    el.__tex = tag;
    const frag = document.createDocumentFragment();
    const parts = html.split(MATH); // text, tex, text, tex, ..., text
    for (let k = 1; k < parts.length; k += 2) {
      const open = /[([]$/.exec(parts[k - 1]);
      const close = /^[,.;:!?)\]]+/.exec(parts[k + 1]);
      if (open) parts[k - 1] = parts[k - 1].slice(0, -1);
      if (close) parts[k + 1] = parts[k + 1].slice(close[0].length);
      appendHTML(frag, parts[k - 1]);
      const glue = document.createElement("span");
      glue.className = "tex-nowrap";
      if (open) glue.append(open[0]);
      glue.appendChild(mathNode(parts[k]));
      if (close) glue.append(close[0]);
      frag.appendChild(glue);
      parts[k - 1] = "";
    }
    appendHTML(frag, parts[parts.length - 1]);
    el.replaceChildren(frag);
    flush();
  }

  // Labels over a canvas. host: an absolutely positioned element covering the canvas drawing area.
  // Per redraw: begin(); tex(key, tex, x, y, opts) or html(...) for each label; end() hides the rest.
  // opts: ax, ay (anchor as a fraction of the label's width and height: 0 left/top, 0.5 centre,
  // 1 right/bottom), rotate (degrees), cls (extra class), maxWidth (px; lets the label wrap).
  function layer(host) {
    const items = new Map();
    let used = new Set();
    function item(key) {
      let el = items.get(key);
      if (!el) {
        el = document.createElement("span");
        el.className = "tex-label";
        host.appendChild(el);
        items.set(key, el);
      }
      used.add(key);
      return el;
    }
    function place(el, x, y, o) {
      const ax = o.ax === undefined ? 0.5 : o.ax;
      const ay = o.ay === undefined ? 0.5 : o.ay;
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
      el.style.transform = `translate(${-100 * ax}%, ${-100 * ay}%)${o.rotate ? ` rotate(${o.rotate}deg)` : ""}`;
      el.style.maxWidth = o.maxWidth ? `${o.maxWidth}px` : "";
      const cls = `tex-label${o.cls ? ` ${o.cls}` : ""}${o.maxWidth ? " wrap" : ""}`;
      if (el.className !== cls) el.className = cls;
      el.hidden = false;
      return el;
    }
    return {
      begin() {
        used = new Set();
      },
      tex(key, tex, x, y, o = {}) {
        const el = item(key);
        setHTML(el, `\\(${tex}\\)`);
        return place(el, x, y, o);
      },
      html(key, html, x, y, o = {}) {
        const el = item(key);
        setHTML(el, html);
        return place(el, x, y, o);
      },
      end() {
        for (const [key, el] of items) if (!used.has(key)) el.hidden = true;
        flush();
      },
    };
  }

  function onReady(fn) {
    if (ready) setTimeout(fn, 0);
    else waiting.push(fn);
  }

  (function poll(tries) {
    const MJ = window.MathJax;
    if (MJ && MJ.startup && MJ.startup.promise) {
      MJ.startup.promise.then(() => {
        if (typeof MJ.tex2chtml !== "function") return;
        ready = true;
        waiting.splice(0).forEach((fn) => {
          try {
            fn();
          } catch (error) {
            console.error(error);
          }
        });
      });
    } else if (tries < 600) {
      setTimeout(() => poll(tries + 1), 100);
    }
  })(0);

  window.TexText = {
    layer, html: setHTML, plain, plainHTML, onReady,
    get ready() { return ready; },
  };
})();
