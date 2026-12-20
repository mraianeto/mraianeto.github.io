#!/usr/bin/env python3
"""Builds the PDF CV (assets/pdf/cv.pdf) from the same data as the cv page (assets/json/cv.json).

    python3 tools/make_cv_pdf.py            writes assets/pdf/cv.pdf
    python3 tools/make_cv_pdf.py --tex      also keeps the generated cv.tex next to the build files

It also stamps the PDF links of cv/index.html with the new file (?v=<hash>, a dated download name and
the "updated" date), so phones and browsers do not keep showing a cached old PDF.

Needs xelatex (TeX Live), the Lato font (/usr/share/fonts/truetype/lato) and Pillow (for the photo). The icon fonts
(Academicons 1.9.4 and Font Awesome 6.5.2 Free, the versions the site loads) are downloaded once
into ../resources/cv/fonts/, outside the repository; the LaTeX build runs in ../resources/cv/build/.

The colours are matplotlib's "plasma" colormap, the usual one for GRMHD density and image maps.
Sections appear in the order of cv.json, as on the web page (General Information becomes the header).
Strings in cv.json may contain the HTML the page uses (<a>, <em>, <b>, <u>, <br>, academicon <i>):
they are converted to LaTeX here. A { "highlight": title, "items": [...] } entry becomes a shaded box;
an entry with "completed": true (a finished degree) gets a tinted bar, a graduation-cap icon and a plasma-gradient title.
"""
import datetime
import hashlib
import html.parser
import json
import re
import shutil
import subprocess
import sys
import unicodedata
import urllib.request
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
SITE = "https://mraianeto.github.io"
DATA = REPO / "assets/json/cv.json"
OUT = REPO / "assets/pdf/cv.pdf"
PAGE = REPO / "cv/index.html"  # its links to the PDF get a version stamp
WORK = REPO.parent / "resources/cv"
FONTS = WORK / "fonts"
BUILD = WORK / "build"
LATO = Path("/usr/share/fonts/truetype/lato")
PHOTO = REPO / "assets/img/prof_pic.jpg"  # the whole photo, as on the about page (800 x 1494)
PHOTO_HEIGHT_CM = 6.4  # in the header; the width follows from the photo's proportions

FONT_URLS = {
    "academicons.ttf": "https://cdnjs.cloudflare.com/ajax/libs/academicons/1.9.4/fonts/academicons.ttf",
    "fa-solid-900.ttf": "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/webfonts/fa-solid-900.ttf",
    "fa-brands-400.ttf": "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/webfonts/fa-brands-400.ttf",
}

# Sections of degrees: purple titles, the university in black with an icon and its link
# ("institution_url"), the department or group in italic grey, and the details (advisor,
# dissertation) in grey.
DEGREES = {"Education"}

# Sections set one entry per line (title — place · details), like the lists of the original PDF.
COMPACT = {
    "Teaching Experience",
    "Funding",
    "Research Presentations and Scientific Events",
    "Distinguished Courses",
    "Advanced Courses",
    "Schools and Internships",
    "Miscellanea",
}

# matplotlib plasma at 0, 0.1, ..., 1
PLASMA = ["0D0887", "41049D", "6A00A8", "8F0DA4", "B12A90", "CC4778", "E16462", "F2844B", "FCA636", "FCCE25", "F0F921"]

ICONS = {  # academicon class -> LaTeX macro
    "ai-orcid": r"\aiorcid",
    "ai-lattes": r"\ailattes",
    "ai-google-scholar": r"\aischolar",
}


# ------------------------------------------------------------------ text

def esc(s):
    """Escape LaTeX special characters in plain text."""
    out = []
    for ch in s:
        if ch in "&%$#_{}":
            out.append("\\" + ch)
        elif ch == "~":
            out.append(r"\textasciitilde{}")
        elif ch == "^":
            out.append(r"\textasciicircum{}")
        elif ch == "\\":
            out.append(r"\textbackslash{}")
        elif ch == "∼":  # "of the order of" (Lato has no U+223C)
            out.append(r"$\sim$")
        else:
            out.append(ch)
    return "".join(out)


def esc_url(url):
    if url.startswith("/"):
        url = SITE + url
    return url.replace("\\", "/").replace("#", r"\#").replace("%", r"\%")


class _HtmlToLatex(html.parser.HTMLParser):
    """The small HTML subset of cv.json -> LaTeX."""

    WRAP = {"em": (r"\emph{", "}"), "i": (r"\emph{", "}"), "b": (r"\textbf{", "}"), "strong": (r"\textbf{", "}"), "u": (r"\cvself{", "}")}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out = []
        self.stack = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "br":
            self.out.append(r"\newline ")
            return
        if tag == "i" and "ai" in a.get("class", "").split():
            icon = next((ICONS[c] for c in a["class"].split() if c in ICONS), "")
            self.out.append(icon)
            self.stack.append(("icon", None, None))
            return
        if tag == "a":
            href = a.get("href", "")
            self.stack.append(("a", len(self.out), href))
            return
        if tag in self.WRAP:
            self.out.append(self.WRAP[tag][0])
            self.stack.append((tag, None, None))
            return
        self.stack.append((tag, None, None))

    def handle_endtag(self, tag):
        if tag == "br":
            return
        while self.stack:
            name, start, href = self.stack.pop()
            if name == "a":
                inner = "".join(self.out[start:])
                del self.out[start:]
                if inner.startswith("\\ai"):  # profile icon link
                    self.out.append(r"\cvid{%s}{%s}" % (esc_url(href), inner))
                else:
                    self.out.append(r"\href{%s}{%s}" % (esc_url(href), inner))
            elif name in self.WRAP:
                self.out.append(self.WRAP[name][1])
            if name == tag or (tag == "i" and name == "icon"):
                break

    def handle_data(self, data):
        self.out.append(esc(data))


def tex(s):
    if not s:
        return ""
    parser = _HtmlToLatex()
    parser.feed(s)
    parser.close()
    text = "".join(parser.out)
    # a person's icons follow the name after a normal space: keep them on the same line
    return re.sub(r" (?=\\cvid)", "~", text)


# --------------------------------------------------------------- sections

def items_tex(items, muted=False):
    rows = []
    for item in items:
        if isinstance(item, dict) and item.get("contents"):
            sub = "\n".join(r"\item %s" % tex(c) for c in item["contents"])
            rows.append(r"\item %s" % tex(item["title"]) + "\n" + r"\begin{cvenum}" + "\n" + sub + "\n" + r"\end{cvenum}")
        else:
            rows.append(r"\item %s" % tex(item))
    body = r"\begin{cvitems}" + "\n" + "\n".join(rows) + "\n" + r"\end{cvitems}"
    return r"{\color{muted}" + body + "}" if muted else body


def inline_items(items):
    """Descriptions on one line, for compact sections: "a · b · Lectures given: (1) x; (2) y"."""
    out = []
    for item in items:
        if isinstance(item, dict) and item.get("contents"):
            out.append(tex(item["title"]) + " " + "; ".join(r"\textcolor{pl4}{(%d)}~%s" % (k, tex(c)) for k, c in enumerate(item["contents"], 1)))
        else:
            out.append(tex(item))
    return r" \cvdot{} ".join(out)


def place_tex(c):
    place = r" \cvdot{} ".join(tex(c[k]) for k in ("institution", "department") if c.get(k))
    if c.get("location"):
        place += (r" \cvdot{} " if place else "") + r"\cvloc{%s}" % esc(c["location"])
    return place


def logo_file(c):
    """The university logo of an entry ("institution_icon"), copied into the build folder
    (the dots of the repository's folder name would confuse \\includegraphics)."""
    if not c.get("institution_icon"):
        return None
    src = REPO / c["institution_icon"].lstrip("/")
    name = "logo-" + src.name
    shutil.copyfile(src, BUILD / name)
    return name


def institution_tex(c):
    """Degree sections: the university's name in black and its small logo, both linked to
    "institution_url", the rest of the place, then the department or group in italic grey."""
    name, comma, rest = c.get("institution", "").partition(", ")
    name, rest = tex(name), tex(comma + rest)
    url = esc_url(c["institution_url"]) if c.get("institution_url") else None
    logo = logo_file(c)
    if url:
        name = r"\href{%s}{\textcolor{ink}{%s}}" % (url, name)
    if logo:
        name += r"\cvlogo{%s}{%s}" % (url or "", logo)
    else:
        name = r"\makebox[1.3em][l]{\textcolor{pl3}{\fainstitution}}" + name
    line = name + rest
    if c.get("department"):
        line += r" \cvdot{} \cvdept{%s}" % tex(c["department"])
    if c.get("location"):
        line += r" \cvdot{} \cvloc{%s}" % esc(c["location"])
    return r"\cvinstitution{%s}" % line


def entry_lines(c, compact=False):
    """Rough height of an entry in lines (for \\Needspace: entries and headings do not split from what follows)."""
    if c.get("highlight"):
        return 2 + sum(1 + len(i) // 95 for i in c.get("items", []))
    if compact:  # one paragraph of about 100 characters per line
        parts = [c.get(k, "") for k in ("title", "institution", "department", "location", "maindescription")]
        for d in c.get("description", []) + c.get("items", []):
            parts += [d.get("title", "")] + d.get("contents", []) if isinstance(d, dict) else [d]
        return max(1, -(-len(re.sub(r"<[^>]+>", "", " ".join(parts))) // 100))
    return 1 + bool(place_tex(c)) + -(-len(c.get("maindescription", "")) // 100) + len(c.get("description", [])) + bool(c.get("linkitems"))


def entry_tex(c, compact=False, degree=False):
    label = r"\cvdate{%s}" % esc(c["year"]) if c.get("year") else ""
    if c.get("completed") and not compact:  # a finished degree: tinted bar, diploma icon, gradient title
        label = r"\cvdonedate{%s}" % esc(c.get("year", ""))
    if compact:
        line = r"\textbf{%s}" % tex(c.get("title", ""))
        place = place_tex(c)
        if place:
            line += r" \textcolor{muted}{\,—\, %s}" % place
        details = inline_items(c.get("description", []) + c.get("items", []))
        if c.get("maindescription"):
            details = tex(c["maindescription"]) + (r" \cvdot{} " + details if details else "")
        if details:
            line += r" \cvdot{} " + details
        return r"\Needspace{%d\baselineskip}" % (entry_lines(c, True) + 1) + "\n" + r"\item[%s] \cvcompact{%s}" % (label, line)
    lines = entry_lines(c)
    parts = []
    if c.get("title") and c.get("completed"):
        parts.append(r"\cvdonetitle{%s}" % tex(c["title"]))
    elif c.get("title"):
        parts.append((r"\cvdegree{%s}" if degree else r"\cvtitle{%s}") % tex(c["title"]))
    if degree and c.get("institution"):
        parts.append(institution_tex(c))
    elif place_tex(c):
        parts.append(r"\cvplace{%s}" % place_tex(c))
    if c.get("maindescription"):
        parts.append(r"\cvtext{%s}" % tex(c["maindescription"]))
    if c.get("description"):
        parts.append(items_tex(c["description"], muted=degree))
    if c.get("items"):
        parts.append(items_tex(c["items"]))
    if c.get("linkitems"):
        parts.append(r"\cvlinks{%s}" % r"\,".join(r"\cvlink{%s}{%s}" % (esc_url(l["link"]), esc(l["linkname"])) for l in c["linkitems"] if l.get("link")))
    space = r"\vspace{2.5pt}" if c.get("completed") else ""  # room above the tinted bar
    return r"\Needspace{%d\baselineskip}" % min(lines + 1, 10) + space + "\n" + r"\item[%s]" % label + "\n" + "\n".join(parts)


def highlight_tex(c):
    """A shaded box with a plasma bar: its title, then one row per item, rows divided by a thin rule."""
    rows = r"\cvhlrule ".join(r"\cvhlitem{%s}" % tex(i) for i in c.get("items", []))
    return r"\Needspace{%d\baselineskip}" % (entry_lines(c) + 1) + "\n" + r"\begin{cvhighlight}{%s}%s\end{cvhighlight}" % (tex(c["highlight"]), rows)


def section_tex(section):
    contents = section.get("contents", [])
    compact = section["title"] in COMPACT

    def need_after(k):  # lines of the first entry at or after position k
        nxt = next((c for c in contents[k:] if isinstance(c, dict) and not c.get("subheading")), None)
        return entry_lines(nxt, compact) if nxt else 1

    lines = [r"\Needspace{%d\baselineskip}" % (need_after(0) + 2 + 2 * bool(section.get("intro"))), r"\cvsection{%s}" % esc(section["title"])]
    if section.get("intro"):
        lines.append(r"\cvintro{%s}" % tex(section["intro"]))
    if section["type"] == "list":
        lines.append(r"\begin{cvplainlist}" + "".join(r"\item %s" % tex(c) for c in section["contents"]) + r"\end{cvplainlist}")
        return "\n".join(lines)
    open_list = False
    for k, c in enumerate(contents):
        if c.get("highlight"):
            if open_list:
                lines.append(r"\end{cventries}")
                open_list = False
            lines.append(highlight_tex(c))
            continue
        if c.get("subheading"):
            if open_list:
                lines.append(r"\end{cventries}")
                open_list = False
            lines.append(r"\Needspace{%d\baselineskip}" % (need_after(k + 1) + 2))
            lines.append(r"\cvsub{%s}" % tex(c["subheading"]))
            continue
        if not open_list:
            lines.append(r"\begin{cventries}" if not compact else r"\begin{cventries}[compact]")
            open_list = True
        lines.append(entry_tex(c, compact, degree=section["title"] in DEGREES))
    if open_list:
        lines.append(r"\end{cventries}")
    return "\n".join(lines)


# ------------------------------------------------------------------ header

def header_tex(info):
    get = {c["name"]: c for c in info["contents"]}
    first, _, rest = get["Full Name"]["value"].partition(" ")
    positions = [esc(x) for x in get["Position"]["value"].split(" · ")]
    affiliations = [r"\cvcontact{\fainstitution}{}{%s}" % tex(a) for a in get["Affiliation"]["value"].split("<br>")]
    emails = re.findall(r'href="mailto:([^"]+)"', get["Email"]["value"])
    links = {l["name"]: l["link"] for l in get["Profiles"]["links"]}
    orcid_id = links["ORCID"].rstrip("/").rsplit("/", 1)[-1]
    github_user = links["GitHub"].rstrip("/").rsplit("/", 1)[-1]
    col1 = [
        r"\cvcontact{\falocation}{}{%s}" % esc(get["Location"]["value"]),
        *[r"\cvcontact{\faenvelope}{mailto:%s}{%s}" % (e, esc(e)) for e in emails],
        r"\cvcontact{\faglobe}{%s}{%s}" % (SITE, esc(SITE.split("//", 1)[1])),
    ]
    col2 = [
        r"\cvcontact{\aiorcid}{%s}{ORCID %s}" % (esc_url(links["ORCID"]), esc(orcid_id)),
        r"\cvcontact{\ailattes}{%s}{Lattes}" % esc_url(links["Lattes"]),
        r"\cvcontact{\aischolar}{%s}{Google Scholar}" % esc_url(links["Google Scholar"]),
        r"\cvcontact{\fagithub}{%s}{GitHub %s}" % (esc_url(links["GitHub"]), esc(github_user)),
    ]
    return (
        r"\cvheader{%s}{%s}{%s}{%s}" % (esc(first), esc(rest), r"\\".join(positions), r"\\".join(affiliations)) + "\n"
        + r"\cvinfo{%s}{%s}" % (r"\\".join(col1), r"\\".join(col2))
    )


def make_photo():
    """The whole profile photo of the site (as on the about page), at about 300 dpi in the header.
    Returns its width in cm for PHOTO_HEIGHT_CM."""
    try:
        from PIL import Image
    except ImportError:
        sys.exit("Pillow is needed for the photo (pip install pillow)")
    with Image.open(PHOTO) as img:
        width = round(img.width * 760 / img.height)
        img.convert("RGB").resize((width, 760), Image.LANCZOS).save(BUILD / "photo.jpg", quality=90)
        return PHOTO_HEIGHT_CM * img.width / img.height


PREAMBLE = r"""
\documentclass[10pt,a4paper]{article}
\usepackage[a4paper,left=1.7cm,right=1.7cm,top=1.6cm,bottom=2.0cm,footskip=1.0cm]{geometry}
\usepackage{fontspec}
\setmainfont{Lato-Regular.ttf}[Path=@LATO@/, BoldFont=Lato-Bold.ttf, ItalicFont=Lato-Italic.ttf, BoldItalicFont=Lato-BoldItalic.ttf]
\newfontfamily\aifont{academicons.ttf}[Path=@FONTS@/]
\newfontfamily\fasolid{fa-solid-900.ttf}[Path=@FONTS@/]
\newfontfamily\fabrands{fa-brands-400.ttf}[Path=@FONTS@/]
\usepackage{graphicx,xcolor,tikz,enumitem,fancyhdr,lastpage,needspace,microtype,ragged2e}
\usetikzlibrary{calc}
\usepackage{tcolorbox}
\tcbuselibrary{skins}

% ---- plasma colormap
@COLORS@
\colorlet{ink}{pl0!35!black}
\definecolor{muted}{HTML}{5C5872}
\colorlet{subcol}{pl6!88!black}      % subheadings (ACADEMIC, REFEREED, NATIONAL, ...): plasma coral, apart from the dates
\definecolor{deptcol}{HTML}{2F2C42}  % departments and research groups: near-black, darker than the grey details
\colorlet{rulecol}{pl2!18}
\pgfdeclarehorizontalshading{plasma}{100bp}{@STOPS@}
\pgfdeclareverticalshading{plasmabar}{100bp}{color(0bp)=(pl8); color(50bp)=(pl4); color(100bp)=(pl0)}
% (TikZ fits the middle 25-75bp of a shading to the path: the title gradient runs pl0 -> pl5 there)
\pgfdeclarehorizontalshading{plasmatext}{100bp}{color(0bp)=(pl0); color(25bp)=(pl0); color(42bp)=(pl2); color(60bp)=(pl4); color(75bp)=(pl5); color(100bp)=(pl5)}

\usepackage[colorlinks,urlcolor=pl2,linkcolor=pl2,pdfusetitle]{hyperref}
\hypersetup{
  pdftitle={Curriculum Vitae — @NAME@},
  pdfauthor={@NAME@},
  pdfsubject={Curriculum vitae},
  pdfkeywords={black holes, GRMHD, accretion disks, relativistic jets, Penrose process, general relativity},
  pdfcreator={tools/make\textunderscore cv\textunderscore pdf.py (XeLaTeX), @SITE@},
}

% ---- icons
\newcommand\aiorcid{{\aifont\char"E9D9}}
\newcommand\ailattes{{\aifont\char"E9B3}}
\newcommand\aischolar{{\aifont\char"E9D4}}
\newcommand\faenvelope{{\fasolid\char"F0E0}}
\newcommand\faglobe{{\fasolid\char"F0AC}}
\newcommand\falocation{{\fasolid\char"F3C5}}
\newcommand\fainstitution{{\fasolid\char"F19C}}
\newcommand\fagithub{{\fabrands\char"F09B}}
\newcommand\fagradcap{{\fasolid\char"F19D}}

% ---- text styles
\color{ink}
\setlength\parindent{0pt}
\setlength\emergencystretch{1.5em}
\linespread{1.0}
\newcommand\cvself[1]{\textbf{#1}}
\newcommand\cvid[2]{\href{#1}{\textcolor{pl3}{\small #2}}}

% ---- header (first page): name, a short plasma strip, position and affiliations; the photo on the right
\newlength\cvphotow \setlength\cvphotow{@PHOTOW@cm}
\newlength\cvphotoh \setlength\cvphotoh{@PHOTOH@cm}
\newlength\cvleftw \setlength\cvleftw{\dimexpr\textwidth-\cvphotow-0.7cm\relax}
\newcommand\cvheader[4]{%
  \begin{tikzpicture}[remember picture,overlay]
    \coordinate (ph) at ($(current page.north east)+(-1.7cm,-1.55cm)$);
    \begin{scope}
      \clip[rounded corners=4pt] (ph) rectangle ++(-\cvphotow,-\cvphotoh);
      \node[anchor=north east,inner sep=0] at (ph) {\includegraphics[width=\cvphotow,height=\cvphotoh]{photo.jpg}};
    \end{scope}
    \draw[pl2!40, line width=0.8pt, rounded corners=4pt] (ph) rectangle ++(-\cvphotow,-\cvphotoh);
  \end{tikzpicture}%
  \begin{minipage}[t]{\cvleftw}
    {\color{pl0}\fontsize{26}{29}\selectfont\textbf{#1} #2\par}
    \vspace{7pt}
    \tikz\shade[shading=plasma, rounded corners=1pt] (0,0) rectangle (4.2cm,2.4pt);\par
    \vspace{8pt}
    {\fontsize{11.5}{15}\selectfont #3\par}
    \vspace{7pt}
    {\fontsize{9.8}{13.5}\selectfont\color{muted}#4\par}
  \end{minipage}\par}
\newcommand\cvcontact[3]{\mbox{\makebox[1.35em][l]{\textcolor{pl3}{#1}}\ifx\relax#2\relax #3\else\href{#2}{#3}\fi}}
\newcommand\cvinfo[2]{\par\vspace{12pt}%
  {\fontsize{9.8}{14.2}\selectfont\noindent
   \begin{minipage}[t]{0.5\cvleftw}#1\end{minipage}%
   \begin{minipage}[t]{0.5\cvleftw}#2\end{minipage}\par}\vspace{4pt}}

% ---- sections
\newcommand\cvsection[1]{%
  \par\addvspace{6pt}%
  \noindent\raisebox{-0.5pt}{\tikz\shade[shading=plasmabar] (0,0) rectangle (3.4pt,11pt);}\hspace{7pt}%
  {\large\bfseries\color{pl0}\addfontfeature{LetterSpace=6}\MakeUppercase{#1}}\hspace{9pt}%
  {\color{rulecol}\leaders\hbox{\rule[0.32em]{1pt}{0.8pt}}\hfill}\par\nobreak\vspace{3pt}\nobreak}
\newcommand\cvintro[1]{\leavevmode{\small\itshape\color{muted}#1\par}\nobreak\vspace{2pt}\nobreak}
\newcommand\cvsub[1]{\par\addvspace{4pt}%
  \leavevmode{\footnotesize\bfseries\color{subcol}\addfontfeature{LetterSpace=8}\MakeUppercase{#1}\par}\nobreak\vspace{2pt}\nobreak}

% ---- entries: date column on the left, content on the right
\newlength\cvdatewidth \setlength\cvdatewidth{2.15cm}
\newcommand\cvdate[1]{\parbox[t]{\cvdatewidth}{\RaggedLeft\leavevmode\textcolor{pl4}{\small\bfseries #1}}}
\newcommand\cvloc[1]{\mbox{\falocation\,#1}}
\newcommand\cvdot{\textcolor{pl5}{·}}
\newcommand\cvnohyph{\hyphenpenalty=10000\exhyphenpenalty=10000\tolerance=4000\emergencystretch=2em\relax}
\newcommand\cvcompact[1]{{\small\RaggedRight\cvnohyph #1\par}}
\newenvironment{cventries}[1][]{\begin{list}{}{%
    \setlength\labelwidth{\cvdatewidth}\setlength\labelsep{0.42cm}%
    \setlength\leftmargin{\dimexpr\cvdatewidth+0.42cm\relax}%
    \ifx\relax#1\relax\setlength\itemsep{3pt}\else\setlength\itemsep{1.5pt}\fi
    \setlength\topsep{1pt}\setlength\parsep{0pt}\setlength\partopsep{0pt}%
    \renewcommand\makelabel[1]{##1}}}{\end{list}}
\newcommand\cvtitle[1]{{\bfseries\RaggedRight\cvnohyph #1\par}}
\newcommand\cvdegree[1]{{\bfseries\color{pl2}\RaggedRight\cvnohyph #1\par}}
\newcommand\cvinstitution[1]{{\small\RaggedRight\cvnohyph\leavevmode#1\par}}
% a university's logo after its name: small (a little taller than the capitals), in proportion, linked
\newcommand\cvlogo[2]{\hspace{0.32em}\ifx\relax#1\relax\cvlogoimg{#2}\else\href{#1}{\cvlogoimg{#2}}\fi}
\newcommand\cvlogoimg[1]{\raisebox{-0.2em}{\includegraphics[height=1.08em]{#1}}}
\newcommand\cvdept[1]{{\itshape\color{deptcol}#1}}
\newcommand\cvplace[1]{\leavevmode\textcolor{muted}{\small #1}\par}
\newcommand\cvtext[1]{{\small #1}\par}
\newcommand\cvbullet{\raisebox{0.28ex}{\tikz\fill[pl5] (0,0) circle (1.05pt);}}
\newenvironment{cvitems}{\begin{itemize}[nosep,leftmargin=0.85em,labelsep=0.4em,label=\cvbullet,font=\small]\small}{\end{itemize}}
\newenvironment{cvenum}{\begin{enumerate}[nosep,leftmargin=1.7em,label={\color{pl4}(\arabic*)}]}{\end{enumerate}}
\newenvironment{cvplainlist}{\begin{itemize}[nosep,leftmargin=\dimexpr\cvdatewidth+0.42cm+0.85em\relax,labelsep=0.4em,label=\cvbullet]}{\end{itemize}}
\newcommand\cvlink[2]{\tikz[baseline=(t.base)]\node[draw=pl3,rounded corners=2pt,inner xsep=3.2pt,inner ysep=1.6pt,
  font=\scriptsize\bfseries](t){\href{#1}{\textcolor{pl3}{#2}}};}
\newcommand\cvlinks[1]{\vspace{2.5pt}#1\par}

% ---- a finished degree: a bar tinted with plasma purple behind the first line (drawn from the label,
%      so under the text), a graduation-cap icon next to the year, and the title in a plasma gradient
\newlength\cvbarw
\newcommand\cvdonedate[1]{%
  \setlength\cvbarw{\dimexpr\linewidth+\cvdatewidth+0.42cm+8pt\relax}%
  \rlap{\tikz[overlay]\fill[pl2!9, rounded corners=3pt] (-4pt,-4.6pt) rectangle ++(\cvbarw,16.4pt);}%
  \parbox[t]{\cvdatewidth}{\RaggedLeft\leavevmode\textcolor{pl3}{\small\fagradcap}\hspace{4pt}\textcolor{pl3}{\small\bfseries #1}}}
% gradient text: the text is set in clipping mode (7 Tr, so it stays searchable and copyable), the
% plasma shading is painted inside the clip, and q/Q end the clip; plain PDF that every reader
% (PDF.js, PDFium, MuPDF, Acrobat) draws the same way
\newlength\cvgw \newlength\cvgh \newlength\cvgd
\newcommand\cvgradtext[1]{\leavevmode % (in the paragraph, after the label: the clip must not take the whole line)
  \settowidth\cvgw{#1}\settoheight\cvgh{#1}\settodepth\cvgd{#1}%
  \special{pdf:literal direct q 7 Tr}#1\special{pdf:literal direct 0 Tr}%
  \hskip-\cvgw
  \tikz[overlay]\shade[shading=plasmatext] (0,-\cvgd-0.6pt) rectangle (\cvgw,\cvgh+0.6pt);%
  \special{pdf:literal direct Q}%
  \hskip\cvgw}
\newcommand\cvdonetitle[1]{{\bfseries\RaggedRight\cvnohyph\cvgradtext{#1}\par}\vspace{1.5pt}}

% ---- highlighted box (e.g. current projects): light plasma tint, a plasma bar on the left, rows divided by rules
\newenvironment{cvhighlight}[1]{%
  \par\addvspace{3pt}%
  \begin{tcolorbox}[enhanced, frame hidden, boxrule=0pt, arc=3pt, colback=pl2!5,
      left=13pt, right=10pt, top=5pt, bottom=4.5pt, before skip=0pt, after skip=5pt,
      overlay={\begin{scope}\clip[rounded corners=3pt] (frame.south west) rectangle (frame.north east);
        \shade[shading=plasmabar] (frame.south west) rectangle ([xshift=3.4pt]frame.north west);\end{scope}}]
  {\footnotesize\bfseries\color{pl4}\addfontfeature{LetterSpace=8}\MakeUppercase{#1}\par}\vspace{3pt}}%
  {\end{tcolorbox}}
\newcommand\cvhlitem[1]{{\fontsize{10.5}{13.5}\selectfont\RaggedRight\cvnohyph\hangindent=1.45em\hangafter=1
  \noindent\makebox[1.45em][l]{\textcolor{pl5}{\footnotesize\fasolid\char"F061}}#1\par}}
\newcommand\cvhlrule{\par\vspace{3.5pt}{\color{pl2!20}\hrule height 0.5pt}\vspace{3.5pt}}

% ---- footer
\pagestyle{fancy}
\fancyhf{}
\renewcommand\headrulewidth{0pt}
\fancyfoot[L]{\rlap{\raisebox{4ex}{\tikz\shade[shading=plasma] (0,0) rectangle (\textwidth,0.7pt);}}%
  {\scriptsize\color{muted}@NAME@ \,·\, Curriculum Vitae \,·\, @DATE@ \,·\, \href{@SITE@/cv/}{@SITEHOST@/cv}}}
\fancyfoot[R]{{\scriptsize\color{muted}\thepage\,/\,\pageref*{LastPage}}}
"""


def build_tex(cv, photo_width_cm):
    by_title = {s["title"]: s for s in cv}
    info = by_title["General Information"]
    name = next(c["value"] for c in info["contents"] if c["name"] == "Full Name")
    ordered = [s for s in cv if s["title"] != "General Information"]  # same order as the web page
    colors = "\n".join(r"\definecolor{pl%d}{HTML}{%s}" % (k, c) for k, c in enumerate(PLASMA))
    stops = "; ".join("color(%dbp)=(pl%d)" % (10 * k, k) for k in range(len(PLASMA)))
    preamble = (
        PREAMBLE.replace("@LATO@", str(LATO)).replace("@FONTS@", str(FONTS)).replace("@COLORS@", colors)
        .replace("@STOPS@", stops).replace("@NAME@", esc(name)).replace("@SITEHOST@", SITE.split("//", 1)[1])
        .replace("@SITE@", SITE).replace("@DATE@", datetime.date.today().strftime("%B %Y"))
        .replace("@PHOTOW@", "%.3f" % photo_width_cm).replace("@PHOTOH@", "%.3f" % PHOTO_HEIGHT_CM)
    )
    body = [header_tex(info)] + [section_tex(s) for s in ordered]
    return preamble + "\n\\begin{document}\n" + "\n\n".join(body) + "\n\\end{document}\n"


def stamp_page_links(cv):
    """Points the PDF links of cv/index.html at this build: ?v=<hash>, a dated download name, the date."""
    digest = hashlib.sha256(OUT.read_bytes()).hexdigest()[:10]
    page = PAGE.read_text()
    if f"cv.pdf?v={digest}" in page:
        return
    today = datetime.date.today()
    name = next(c["value"] for c in cv[0]["contents"] if c["name"] == "Full Name")
    ascii_name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().replace(" ", "_")
    page = re.sub(r'/assets/pdf/cv\.pdf(\?v=[0-9a-f]+)?"', f'/assets/pdf/cv.pdf?v={digest}"', page)
    page = re.sub(r'download="[^"]*"', f'download="{ascii_name}_CV_{today:%Y-%m-%d}.pdf"', page)
    page = re.sub(r'(<span class="cv-updated">)[^<]*(</span>)', rf"\g<1>{today:%B} {today.day}, {today.year}\g<2>", page)
    PAGE.write_text(page)
    print(f"stamped the PDF links of {PAGE.relative_to(REPO)} (v={digest})")


def ensure_fonts():
    FONTS.mkdir(parents=True, exist_ok=True)
    for name, url in FONT_URLS.items():
        target = FONTS / name
        if not target.exists():
            print(f"downloading {name}")
            with urllib.request.urlopen(url, timeout=60) as response:
                target.write_bytes(response.read())


def main():
    keep_tex = "--tex" in sys.argv[1:]
    if not shutil.which("xelatex"):
        sys.exit("xelatex not found (install TeX Live)")
    ensure_fonts()
    cv = json.loads(DATA.read_text())
    BUILD.mkdir(parents=True, exist_ok=True)
    photo_width_cm = make_photo()
    (BUILD / "cv.tex").write_text(build_tex(cv, photo_width_cm))
    for run in (1, 2):  # second run resolves the page count in the footer
        result = subprocess.run(["xelatex", "-interaction=nonstopmode", "-halt-on-error", "cv.tex"], cwd=BUILD, capture_output=True, text=True)
        if result.returncode != 0:
            print(result.stdout[-4000:])
            sys.exit(f"xelatex failed (run {run}); see {BUILD / 'cv.log'}")
    log = (BUILD / "cv.log").read_text(errors="replace")
    # The icon fonts have no space glyph; fontspec reports that when it loads them, which is harmless.
    found = re.findall(r"Missing character: There is no (.+?) \((U\+[0-9A-F]+)\) in font \[([^\]]+)", log.replace("\n", ""))
    missing = sorted({f"{ch} ({code})" for ch, code, font in found if not (code == "U+0020" and ("academicons" in font or "fa-" in font))})
    if missing:
        print("warning: characters missing from the fonts:", ", ".join(missing))
    shutil.copyfile(BUILD / "cv.pdf", OUT)
    print(f"wrote {OUT.relative_to(REPO)}" + (f" (LaTeX source: {BUILD / 'cv.tex'})" if keep_tex else ""))
    stamp_page_links(cv)


if __name__ == "__main__":
    main()
