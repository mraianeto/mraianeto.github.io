// "View the CV here" button of the cv page: opens a box that shows assets/pdf/cv.pdf on the page.
//
// Computers with a built-in PDF reader (and a mouse) get the browser's own reader in an iframe.
// Phones and tablets (Android has no PDF reader for iframes; iOS shows only part of the file) and
// browsers without one get the pages drawn by PDF.js (loaded from the CDN only when the box is first
// opened), with the links of the PDF kept clickable. If that fails too, the box says so and keeps the
// "Open in a new tab" and "Download" links. Nothing is loaded until the button is clicked.
(function () {
  const PDFJS = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build/";
  const MAX_RENDER_WIDTH = 1600; // canvas pixels per page (sharp on phones, bounded memory)

  const nativeReader = () => navigator.pdfViewerEnabled === true && !window.matchMedia("(pointer: coarse)").matches;

  function showIframe(viewer, url) {
    const frame = document.createElement("iframe");
    frame.title = "CV (PDF)";
    frame.src = `${url}#view=FitH&navpanes=0`;
    viewer.classList.add("cv-pdf-native");
    viewer.replaceChildren(frame);
  }

  async function showPages(viewer, url) {
    viewer.classList.add("cv-pdf-pages");
    viewer.innerHTML = `<p class="cv-pdf-status" role="status"><span class="cv-pdf-spinner" aria-hidden="true"></span> Loading the PDF…</p>`;
    const lib = await import(`${PDFJS}pdf.min.mjs`);
    lib.GlobalWorkerOptions.workerSrc = `${PDFJS}pdf.worker.min.mjs`;
    const pdf = await lib.getDocument({ url, isEvalSupported: false }).promise;
    const status = viewer.querySelector(".cv-pdf-status");
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const [vx, vy, vw, vh] = [base.viewBox[0], base.viewBox[1], base.viewBox[2] - base.viewBox[0], base.viewBox[3] - base.viewBox[1]];
      const pixels = Math.min(Math.max(viewer.clientWidth, 320) * (window.devicePixelRatio || 1), MAX_RENDER_WIDTH);
      const viewport = page.getViewport({ scale: pixels / base.width });

      const sheet = document.createElement("div");
      sheet.className = "cv-pdf-page";
      sheet.style.aspectRatio = `${base.width} / ${base.height}`;
      const canvas = document.createElement("canvas");
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.setAttribute("role", "img");
      canvas.setAttribute("aria-label", `CV, page ${n} of ${pdf.numPages}`);
      sheet.appendChild(canvas);
      viewer.insertBefore(sheet, status);
      await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;

      // The links of the page (ORCID, Lattes, DOIs, ...) as transparent boxes over the drawing.
      for (const note of await page.getAnnotations()) {
        if (note.subtype !== "Link" || !note.url) continue;
        const [x1, y1, x2, y2] = lib.Util.normalizeRect(note.rect);
        const link = document.createElement("a");
        link.href = note.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.title = note.url;
        link.setAttribute("aria-label", note.url);
        link.style.left = `${((x1 - vx) / vw) * 100}%`;
        link.style.top = `${((vy + vh - y2) / vh) * 100}%`;
        link.style.width = `${((x2 - x1) / vw) * 100}%`;
        link.style.height = `${((y2 - y1) / vh) * 100}%`;
        sheet.appendChild(link);
      }
      page.cleanup();
    }
    status.remove();
  }

  document.addEventListener("DOMContentLoaded", () => {
    const button = document.querySelector(".cv-pdf-view");
    const box = button && document.getElementById(button.getAttribute("aria-controls"));
    if (!box) return;
    const viewer = box.querySelector(".cv-pdf-viewer");
    const label = button.querySelector(".cv-pdf-view-label");
    let started = false;

    function setOpen(open) {
      box.hidden = !open;
      button.setAttribute("aria-expanded", String(open));
      button.classList.toggle("open", open);
      if (label) label.textContent = open ? "Hide the PDF" : "View the CV here";
      if (!open || started) return;
      started = true;
      const url = viewer.dataset.pdf;
      if (nativeReader()) {
        showIframe(viewer, url);
        return;
      }
      showPages(viewer, url).catch((error) => {
        console.error(error);
        viewer.innerHTML = `<p class="cv-pdf-status">The PDF could not be shown here (${error.message || error}). Open it in a new tab or download it with the buttons below.</p>`;
      });
    }

    button.addEventListener("click", () => setOpen(box.hidden));
    box.querySelector(".cv-pdf-close")?.addEventListener("click", () => {
      setOpen(false);
      button.focus();
      button.scrollIntoView({ block: "nearest" });
    });
  });
})();
