// The editor's starting document: a short lab report that uses most of what the subset reads.
export const SAMPLE = String.raw`\documentclass[11pt]{article}
\title{Lab Report: Pendulum}
\author{Asha Rao}
\date{\today}
\begin{document}
\maketitle

\section{Aim}
To find $g$ from the period of a simple pendulum, using $T = 2\pi\sqrt{L/g}$.

\section{Method}
\begin{enumerate}
  \item Measure the length $L$ of the string.
  \item Time \textbf{20 swings} and divide by 20.
  \item Repeat for five lengths.
\end{enumerate}

\section{Results}
\begin{tabular}{|l|r|r|}
\hline
$L$ (m) & $T$ (s) & $T^2$ (s$^2$) \\
\hline
0.50 & 1.42 & 2.02 \\
1.00 & 2.01 & 4.04 \\
\hline
\end{tabular}

The slope of $T^2$ against $L$ is $4\pi^2/g$, so
\begin{equation}
g = \frac{4\pi^2 L}{T^2} \approx 9.79\ \text{m/s}^2
\end{equation}

\section*{Notes}
Errors were within $\pm 2\%$\footnote{Timing by hand, about 0.1 s per run.}.
\end{document}
`;
