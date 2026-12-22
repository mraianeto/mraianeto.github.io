# mraianeto.github.io

Personal academic website of Mário Raia Neto, live at <https://mraianeto.github.io>.

It looks like the [al-folio](https://github.com/alshedivat/al-folio) Jekyll theme, but it is plain HTML, CSS and JavaScript: no Ruby, no Jekyll, no build step. GitHub Pages serves the files as they are (the empty `.nojekyll` file turns Jekyll off).

## Structure

```
index.html                    about page: bio, news, selected publications, "Fun: Kerr Geodesics",
                              "Fun: Black Hole Accretion Disks"
publications/index.html       publications, rendered from assets/bibliography/papers.bib
studies/index.html            reports, notes and talks, rendered from assets/bibliography/studies.bib
cv/index.html                 CV, rendered from assets/json/cv.json
messages/index.html           contact form with the rich message editor (to my e-mail) + the button to the LaTeX editor
messages/latex/index.html     LaTeX message editor: source, PDF preview, symbols; sends me the PDF and the .tex
404.html                      "page not found" + redirects from the old addresses (/cv.html, /assets/cv.pdf, ...)
assets/
  bibliography/papers.bib     publications (al-folio's papers.bib format)
  bibliography/studies.bib    reports / study notes
  json/cv.json                CV data (al-folio's _data/cv.yml schema, as JSON)
  css/main.css                al-folio styles ported to plain CSS (+ the Kerr widget)
  js/theme.js                 light / dark / system theme toggle
  js/common.js                mobile menu, ABS/BIB buttons, footer year
  js/bibliography.js          BibTeX -> al-folio publication list (+ the "Slides" box of talks)
  js/cv.js                    cv.json -> al-folio CV cards
  js/cv-pdf.js                "View the CV here": the PDF on the cv page
  js/messages.js              contact form
  js/rich-editor.js           the message editor: formatting, colours, symbols, emojis, LaTeX equations (tensor
                              indices), code blocks, attachments up to 25 MB
  js/messages-send.js         sends a message (and its files) to my e-mail through my mailer, from the page
  js/messages-config.js       the address of my mailer (tools/messages-mailer.gs) and my e-mail
  js/latex-editor.js          the LaTeX editor (compile, preview, log, symbols, sending)
  js/latex-templates.js       starting documents of the editor (English, Portuguese, Unicode, CJK, Arabic, ...)
  js/equation-jet.js          "Equation of the Semester" in the jet colormap
  vendor/codemirror-5.65.18/  CodeMirror 5 (MIT), the editor component
  vendor/bootstrap-4.6.2/, vendor/mdbootstrap-4.20.0/, vendor/fontawesome-6.5.2/, vendor/roboto/,
  vendor/mathjax-3.2.2/       self-hosted copies (same files as the CDNs, checked by their hashes) used by the
                              messages pages, so they load wherever the site loads
  js/compat.js                stand-ins for features older browsers lack (messages pages)
  js/tex-labels.js            LaTeX (MathJax) text for both widgets: canvas labels, status lines, tooltips
  js/kerr-geodesics.js        Kerr geodesic widget
  js/accretion-disk.js        accretion-disk widget (ipole maps -> images and spectra; radii ray traced on the image)
  data/disk/                  ipole maps of the disk widget (index.json + one gzipped .dat per spin, inclination)
  img/                        profile photo, favicon, figures
  img/publication_preview/    thumbnails for publications
  pdf/                        CV and paper PDFs
  pdf/slides/                 slide decks (see slides_versions below)
  fonts/                      K22 Gadget (currently unused)
tools/make_disk_maps.py       makes assets/data/disk/ with ipole (see "Accretion disk widget" below)
tools/make_cv_pdf.py          assets/json/cv.json -> assets/pdf/cv.pdf (XeLaTeX)
tools/messages-mailer.gs      Google Apps Script (in my Google account) that e-mails me the site's messages
```

Bootstrap 4.6.2, MDB 4.20.0, Font Awesome 6.5.2, Academicons 1.9.4 and MathJax 3.2.2 are loaded from CDNs with pinned versions, the same libraries al-folio uses.

## Messages (my mailer and LaTeX-on-HTTP)

- **E-mail:** the contact form and the LaTeX editor send through `assets/js/messages-send.js` to the URL in
  `assets/js/messages-config.js` (`endpoint`): a Google Apps Script web app in my own Google account
  (`tools/messages-mailer.gs`) that e-mails each message to mraianeto@gmail.com, with `message.pdf` and
  `message.tex` attached, from my own account (no other service). Name and e-mail are optional (anonymous
  messages). `~/Desktop/gitSITE/deploy_mailer.sh` deploys it (Google's clasp; I only sign in and authorize
  once) and points the site at it; manual steps are in the comment at the top of the script. The pages always
  send by themselves and never open the visitor's e-mail program; while `endpoint` is empty, Send only says
  that sending is not available yet, and the message stays on the page.
- **Message editor** (`assets/js/rich-editor.js`, on /messages/): bold, italic, underline, strike-through,
  super/subscript, letter colour and highlight, headings, quotes, lists, links; palettes of symbols (Greek,
  ⊗ and the other math signs, arrows, index digits, ASCII, typography) and emojis; LaTeX equations (MathJax,
  loaded when first needed) inline or on their own line, with a builder of upper, lower and mixed tensor
  indices; code blocks in Courier that keep indentation (Tab, Shift+Tab, Enter keeps the indentation, ```
  opens a block, `code` makes inline code, pasted code is recognised); images, PDFs and compressed files up
  to 25 MB in all. The page sends the mailer a structured description of the message (never HTML), and the
  mailer writes the HTML e-mail from it, with each equation as an inline PNG (LaTeX source as alt text and
  listed at the end). This needs the mailer of December 2026 or later deployed (Deploy -> Manage deployments
  -> New version).
- **Any device, anywhere:** the messages pages load nothing from other servers (Bootstrap, MDB, Font Awesome,
  Roboto and MathJax are self-hosted), have stand-ins for older browsers (`replaceChildren`, `<dialog>`), and
  were tested in Chromium, Firefox and WebKit, on desktop, Android and iPhone emulation. Sending retries once
  after a network failure, with a message id the mailer uses to never send twice, and tries the addresses in
  `endpoints` in turn (room for a second relay outside Google, for countries where Google is blocked).
- **Compiling:** the editor uses the public [LaTeX-on-HTTP](https://github.com/YtoTech/latex-on-http) service
  (`latex.ytotech.com`, TeX Live, pdfLaTeX / XeLaTeX / LuaLaTeX). It has a fair-use quota per IP (6 a minute,
  40 an hour, 150 a day; insisting after a refusal leads to a ban of up to a day), so the editor keeps below it
  (10 s between compilations, 30 an hour, automatic ones at most once a minute) and never retries a refusal.
  Do not script compilations against it while testing. Requests are multipart (no CORS preflight), so a refusal
  can be read and explained to the visitor.
- **Templates:** `assets/js/latex-templates.js`; each was compiled once before being listed.

## Common edits

- **News:** in `index.html`, copy a `<tr>` in the news table to the top and change the date and text.
- **New paper:** add a BibTeX entry to `assets/bibliography/papers.bib`. The comment at the top of that file lists the extra fields (`abbr`, `abstract`, `arxiv`, `pdf`, `preview`, `bibtex_show`, `selected`, ...). Put the PDF in `assets/pdf/` and the thumbnail in `assets/img/publication_preview/`. `selected = {true}` also shows it on the about page.
- **New report / study:** same, in `assets/bibliography/studies.bib`.
- **Slides of a talk:** in `studies.bib`, give the entry
  `slides_versions = {Full deck, 66 pages | slides/full.pdf}` (files in `assets/pdf/`). The entry gets a
  **Slides** button; the box with the PDF reader and Download / Open-in-a-new-tab links stays closed until
  that button is clicked (`slides_open = {true}` would open it when the page loads). Several versions,
  `{label | file ; label | file ; ...}`, add a version picker; the first version is shown first.
  The seminar currently shows only the 66-page deck, `slides/relativistic-disks-full.pdf`, compiled from
  `~/Desktop/AccretionDisksRadiativePresentation/presentation/00sstyle/00style_ipole/presentation_00style_white_ipole.pdf`
  (the old address of the 60-page deck, `slides/relativistic-disks-full-v2.pdf`, redirects to it from `404.html`).
- **CV:** edit `assets/json/cv.json`, then run `python3 tools/make_cv_pdf.py`, which rebuilds the downloadable `assets/pdf/cv.pdf` from the same data, with the sections in the same order as the page (XeLaTeX, Lato, the plasma colormap; see the comment at the top of the script) and stamps the PDF links of `cv/index.html` with the new file (`?v=<hash>`, a dated download name, the "updated" date), so phones do not show a cached old PDF. Commit both files. A highlighted box at the top of a `time_table` (as "Current projects" in Research Projects): `{"highlight": "Title", "items": ["...", "..."]}`, one item per row. `"institution_url"` links the university's name and `"institution_icon"` (files in `assets/img/institutions/`) adds its small logo after the name, also linked (in Education: purple degree names, the university in black, the department or group in italic grey, advisor and dissertation in grey). The logos come from the universities' sites (UNIVESP), Wikimedia Commons (UFABC, UFSCar) and the Portuguese Wikipedia (UNICID, 2012 logo). `"completed": true` on an entry (the bachelor's degree) gives it a purple bar with a graduation-cap icon and the title in a plasma gradient, on the page and in the PDF. The "View the CV here" button of the cv page (`assets/js/cv-pdf.js`) shows the PDF on the page: the browser's own reader on computers, pages drawn by PDF.js (from the CDN, loaded only when the button is clicked, links kept clickable) on phones and tablets. Names of professors may carry ORCID / Lattes / Google Scholar icon links: `Name <a class="cv-id" href="..." title="ORCID: Name"><i class="ai ai-orcid"></i></a>` (`ai-lattes`, `ai-google-scholar`). Section types are `map`, `time_table`, `list` and `nested_list` (as in al-folio); strings may contain HTML. JSON does not allow trailing commas.
- **Equation of the Semester:** in `index.html`, the TeX inside `<div class="equation-math">` (one line, MathJax); `assets/js/equation-jet.js` colours it with the jet colormap, left to right, and its size follows the page width (`.equation-math` in `main.css`).
- **Bio, photo, links:** in `index.html`. The navbar is repeated in each page (there is no footer), so a new menu item has to be added to all five HTML files.
- **Colours:** the `:root` (light) and `html[data-theme="dark"]` blocks at the top of `assets/css/main.css`. Both themes use al-folio's cyan `#2698ba` as the accent colour.

- **After changing any CSS or JS file:** bump the `?v=...` tag on its `<link>`/`<script>` in all five
  HTML files (search for `?v=`), so browsers that cached the old file load the new one.

## Preview locally

The pages use absolute paths (`/assets/...`) and load data with `fetch`, so open them through a local server, not by double-clicking the file:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

## Kerr geodesics widget

The integration is a JavaScript port of the single-geodesic part of the Wolfram code PP_Kerr_vWolfram_Equatorial.wl (integrarGeodesica, metricaInversa and its derivatives, criarCovetor, calcularConstantes, potencialRadial, haRetornoExterior; the Penrose process is not included). It integrates Hamilton's equations for H = ½ g^{μν} p_μ p_ν in Boyer–Lindquist coordinates and Mino time, stops at r₊ + 10⁻³ M, at r_escape or near the poles, and uses an adaptive Dormand–Prince 5(4) scheme with the notebook's NDSolve settings (accuracy and precision goals 10, maximum step 1/500 of the interval). Checked against the Wolfram code itself: endpoints agree to about 1e-9. Photon orbits, ISCOs (Bardeen, Press & Teukolsky 1972), critical impact parameters and the capture band are computed in closed form. The geodesic starts on the equator at the chosen point (t₀, r₀, φ₀) moving inward, with the chosen E and L (or b for photons); p_r follows from the mass shell and the integration runs forward in Mino time. `window.Kerr` exposes the functions in the browser console.

## Accretion disk widget

A Novikov–Thorne thin disk (inner edge at the ISCO, outer edge 20 GM/c², camera at 1000 GM/c²), for spins
0, 0.3, 0.5, 0.7, 0.9, 0.99, 0.998 and inclinations 5°–85° (49 maps). For each pair, ipole rendered the disk
once (320×320 pixels, model `thin_disk_web`, output mode 4) and stored, per pixel, the emission radius r, the
redshift g = ν_obs/ν_emit and the emission angle. `assets/js/accretion-disk.js` evaluates ipole's own
emission formula on these maps, I_ν = g³ f⁻⁴ B_ν(ν/g, f T(r)) [× Chandrasekhar limb darkening], so mass,
accretion rate, photon energy, colour correction and limb darkening are continuous controls. The spectrum
is the sum over pixels, next to the same disk in flat space without relativistic effects.

It opens at a* = 0.7, i = 85°, M = 3.16 M⊙, Ṁ = 0.2 Ṁ_Edd, f_col = 1, E = 1 keV. The spectrum, the
readouts and the secondary controls (bolometric and radius views, colour correction, limb darkening,
photon energy, presets) are in a part that slides open below the image ("spectrum and more settings"),
closed at first. Four toggles draw radii on the image where the observer sees them: the shadow edge is
the critical curve (Bardeen 1973); the prograde photon orbit, the ISCO and the outer horizon are
equatorial circles, ray traced in the browser (exact θ integral with Carlson's R_F, radial motion in
Mino time with a Dormand–Prince step; their direct image, plus the secondary one below the hole where
the first crossing passes outside the disk). Against the ipole maps' own emission radius this ray tracer
agrees to a median 0.05–0.3 % (99th percentile < 0.8 %) for spins 0–0.998 and inclinations 5°–85°.
All text on both widgets' canvases is LaTeX, typeset by MathJax (`assets/js/tex-labels.js`).

```bash
python3 tools/make_disk_maps.py run     # ipole runs -> ../disk_runs/ (outside the repo), skips existing ones
python3 tools/make_disk_maps.py pack    # -> assets/data/disk/*.dat + index.json
python3 tools/make_disk_maps.py check   # direct ipole mode-0 images vs the maps -> assets/data/disk/check.json
```

The ipole source and its build are with the seminar decks, in
`~/Desktop/AccretionDisksRadiativePresentation/presentation/00sstyle/00style_ipole/` (`ipole/model/thin_disk_web/`,
`build_web/ipole`). One map takes about 40 s on 12 cores (about 80 s when a ray needs more than 12000 steps,
at small inclination or high spin; the script retries with 40000). `check` agreement: median |ΔI|/I a few
1e-5, 99th percentile ≤ 6e-4, total flux 1e-6.

## Credits

Design: [al-folio](https://github.com/alshedivat/al-folio) (MIT License). Theme-toggle icons: [Tabler Icons](https://tabler.io/icons) (MIT License).
