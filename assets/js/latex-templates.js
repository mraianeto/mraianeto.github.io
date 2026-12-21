// Starting documents of the LaTeX message editor (assets/js/latex-editor.js).
// Each one was compiled with the LaTeX-on-HTTP service (TeX Live) before being listed here.
window.LATEX_TEMPLATES = [
  {
    id: "english",
    label: "Message in English (pdfLaTeX)",
    engine: "pdflatex",
    source: String.raw`\documentclass[11pt]{article}
\usepackage[T1]{fontenc}
\usepackage{lmodern}
\usepackage{amsmath,amssymb}
\usepackage[margin=2.5cm]{geometry}
\usepackage{hyperref}

\title{A message for M\'ario}
\author{Your name}
\date{\today}

\begin{document}
\maketitle

Hello M\'ario,

I would like to talk about the Kerr metric,
\begin{equation}
  ds^2 = -\left(1-\frac{2Mr}{\Sigma}\right)dt^2 - \frac{4Mar\sin^2\theta}{\Sigma}\,dt\,d\phi
         + \frac{\Sigma}{\Delta}\,dr^2 + \Sigma\,d\theta^2
         + \left(r^2+a^2+\frac{2Ma^2r\sin^2\theta}{\Sigma}\right)\sin^2\theta\,d\phi^2 .
\end{equation}

Best regards.
\end{document}
`,
  },
  {
    id: "portuguese",
    label: "Mensagem em português (pdfLaTeX)",
    engine: "pdflatex",
    source: String.raw`\documentclass[11pt]{article}
\usepackage[T1]{fontenc}
\usepackage[brazilian]{babel}
\usepackage{lmodern}
\usepackage{amsmath,amssymb}
\usepackage[margin=2.5cm]{geometry}

\begin{document}
\section*{Olá, Mário!}

Gostaria de conversar sobre o processo de Penrose. A energia extraída satisfaz
\[ E_{\text{out}} = E_{\text{in}} - E_{\text{queda}}, \qquad E_{\text{queda}} < 0 . \]

Abraços.
\end{document}
`,
  },
  {
    id: "unicode",
    label: "Any language, Unicode (XeLaTeX)",
    engine: "xelatex",
    source: String.raw`% !TEX program = xelatex
\documentclass[11pt]{article}
\usepackage{fontspec}
\usepackage{polyglossia}
\setdefaultlanguage{english}
\setotherlanguages{greek,russian,french,german,spanish}
\setmainfont{CMU Serif}
\usepackage{amsmath}

\begin{document}
\section*{Any language (XeLaTeX)}

English, Português (coração), Español (año), Français (élève), Deutsch (Größe),
\textgreek{Ελληνικά (μαύρη τρύπα)}, \textrussian{Русский (чёрная дыра)}.

\[ \oint_{\partial\Sigma} \omega = \int_{\Sigma} d\omega \]
\end{document}
`,
  },
  {
    id: "physics",
    label: "Physics symbols and TikZ (pdfLaTeX)",
    engine: "pdflatex",
    source: String.raw`\documentclass[11pt]{article}
\usepackage[T1]{fontenc}
\usepackage{lmodern}
\usepackage{amsmath,amssymb}
\usepackage{physics}
\usepackage{tikz}
\usepackage[margin=2.5cm]{geometry}

\begin{document}
\section*{Physics and TikZ}

\[ \nabla_\mu T^{\mu\nu} = 0, \qquad \pdv{\rho}{t} + \div(\rho\vb{v}) = 0, \qquad \bra{\psi}\hat H\ket{\psi} \]

\begin{center}
\begin{tikzpicture}
  \fill[black] (0,0) circle (0.6);
  \draw[orange, thick] (0,0) ellipse (2.2 and 0.5);
  \node at (0,-1.1) {a black hole and its disk};
\end{tikzpicture}
\end{center}
\end{document}
`,
  },
  {
    id: "chinese",
    label: "中文 Chinese (XeLaTeX, ctex)",
    engine: "xelatex",
    source: String.raw`% !TEX program = xelatex
\documentclass[UTF8]{ctexart}
\usepackage{amsmath}

\begin{document}
\section*{你好，Mário！}

黑洞是时空中引力极强的区域。克尔度规描述旋转黑洞：
\[ r_{\pm} = M \pm \sqrt{M^2 - a^2} . \]
\end{document}
`,
  },
  {
    id: "japanese",
    label: "日本語 Japanese (XeLaTeX, xeCJK)",
    engine: "xelatex",
    source: String.raw`% !TEX program = xelatex
\documentclass[11pt]{article}
\usepackage{xeCJK}
\setCJKmainfont{HaranoAjiMincho-Regular.otf}
\setCJKsansfont{HaranoAjiGothic-Regular.otf}
\usepackage{amsmath}

\begin{document}
\section*{こんにちは、Mário さん}

ブラックホールの事象の地平面は
\[ r_{+} = M + \sqrt{M^2 - a^2} \]
で与えられます。
\end{document}
`,
  },
  {
    id: "korean",
    label: "한국어 Korean (XeLaTeX, kotex)",
    engine: "xelatex",
    source: String.raw`% !TEX program = xelatex
\documentclass{article}
\usepackage{kotex}
\usepackage{amsmath}

\begin{document}
\section*{안녕하세요, Mário!}

블랙홀의 사건의 지평선: \( r_{+} = M + \sqrt{M^2 - a^2} \).
\end{document}
`,
  },
  {
    id: "arabic",
    label: "العربية Arabic (XeLaTeX, polyglossia)",
    engine: "xelatex",
    source: String.raw`% !TEX program = xelatex
\documentclass{article}
\usepackage{fontspec}
\usepackage{polyglossia}
\setmainlanguage{english}
\setotherlanguage{arabic}
\newfontfamily\arabicfont[Script=Arabic]{Amiri}
\usepackage{amsmath}

\begin{document}
\section*{Hello in Arabic}

\begin{Arabic}
مرحبا ماريو! الثقب الأسود منطقة من الزمكان.
\end{Arabic}

\[ r_{+} = M + \sqrt{M^2 - a^2} \]
\end{document}
`,
  },
  {
    id: "blank",
    label: "Blank document (pdfLaTeX)",
    engine: "pdflatex",
    source: String.raw`\documentclass[11pt]{article}
\usepackage[T1]{fontenc}
\usepackage{lmodern}
\usepackage{amsmath,amssymb}

\begin{document}


\end{document}
`,
  },
];
