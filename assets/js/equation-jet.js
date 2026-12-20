// "Equation of the Semester" (about page): the equation in the jet colormap, left to right.
//
// After MathJax has typeset the page, every glyph (mjx-c) and every fraction bar (mjx-line, drawn
// as a border) of the equation takes the jet colour of its position along the line. Colouring the
// glyphs one by one works in every browser (a CSS gradient clipped to MathJax's nested text can
// leave the equation invisible in some); without this script the equation keeps the text colour.
(function () {
  // matplotlib's "jet" (key points of its segment data)
  const JET = [
    [0, [0, 0, 128]], [0.11, [0, 0, 255]], [0.125, [0, 0, 255]], [0.34, [0, 219, 255]],
    [0.35, [0, 229, 255]], [0.375, [20, 255, 226]], [0.64, [238, 255, 8]], [0.66, [255, 236, 0]],
    [0.89, [255, 19, 0]], [0.91, [232, 0, 0]], [1, [128, 0, 0]],
  ];

  function jet(t) {
    t = Math.min(1, Math.max(0, t));
    let k = 1;
    while (k < JET.length - 1 && JET[k][0] < t) k++;
    const [t0, c0] = JET[k - 1];
    const [t1, c1] = JET[k];
    const f = t1 > t0 ? (t - t0) / (t1 - t0) : 0;
    return `rgb(${c0.map((v, i) => Math.round(v + f * (c1[i] - v))).join(", ")})`;
  }

  function paint() {
    const math = document.querySelector(".equation-math mjx-math");
    if (!math) return;
    const box = math.getBoundingClientRect();
    if (!box.width) return;
    for (const el of math.querySelectorAll("mjx-c, mjx-line")) {
      const r = el.getBoundingClientRect();
      if (!r.width && !r.height) continue;
      const colour = jet(((r.left + r.right) / 2 - box.left) / box.width);
      if (el.tagName === "MJX-LINE") el.style.borderTopColor = colour;
      else el.style.color = colour;
    }
  }

  function whenTypeset(tries = 0) {
    const startup = window.MathJax && window.MathJax.startup;
    if (startup && startup.promise) startup.promise.then(paint);
    else if (tries < 200) setTimeout(() => whenTypeset(tries + 1), 100);
  }

  document.addEventListener("DOMContentLoaded", () => whenTypeset());
})();
