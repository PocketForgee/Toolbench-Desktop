import { describe, expect, it } from "vitest";
import { BOLD, ITALIC, mathText, pdfMath, texToDoc } from "../src/studios/latex/tex";
import { SAMPLE } from "../src/studios/latex/sample";

const texts = (src: string) =>
  texToDoc(src, "1 May 2026").blocks.flatMap((b) =>
    b.type === "text"
      ? [b.text]
      : b.type === "row"
        ? b.cells.flat().flatMap((c) => (c.type === "text" ? [c.text] : []))
        : [],
  );

describe("LaTeX subset", () => {
  it("writes maths as Unicode", () => {
    expect(mathText("x^2 + y_1 = \\alpha")).toBe("x² + y₁ = α");
    expect(mathText("\\frac{a+b}{2}")).toBe("(a + b)/2");
    expect(mathText("\\sqrt{x^2+1}")).toBe("√(x² + 1)");
    expect(mathText("e^{i\\pi} + 1 = 0")).toBe("e^(iπ) + 1 = 0");
    expect(mathText("\\sum_{n=1}^{10} n")).toBe("∑ₙ₌₁¹⁰ n");
    expect(mathText("\\sin^2 x + 3-1")).toBe("sin² x + 3 − 1");
    expect(mathText("a \\le b \\neq c \\to \\infty")).toBe("a ≤ b ≠ c → ∞");
    expect(mathText("\\mathbb{R}")).toBe("ℝ");
    // Signs the PDF font lacks are spelled out there.
    expect(pdfMath(mathText("x \\in \\mathbb{R}"))).toBe("x in R");
  });
  it("reads sections, styles, lists and footnotes", () => {
    const t = texts(
      "\\section{Intro}\nSome \\textbf{bold} and \\emph{soft} text -- with ``quotes''.\n\n\\subsection*{Aside}\n\\begin{itemize}\\item One\\item Two \\% done\\end{itemize}\nA note\\footnote{Here.}",
    );
    expect(t).toEqual([
      "1  Intro",
      `Some ${BOLD}bold${BOLD} and ${ITALIC}soft${ITALIC} text – with “quotes”.`,
      "Aside",
      "•",
      "One",
      "•",
      "Two % done",
      "A note[1]",
      "1. Here.",
    ]);
  });
  it("numbers sections, nested lists and equations", () => {
    const t = texts(
      "\\section{A}\\section{B}\\subsection{C}\\begin{enumerate}\\item x \\begin{enumerate}\\item y\\end{enumerate}\\end{enumerate}\\begin{equation}E=mc^2\\end{equation}",
    );
    expect(t).toEqual(["1  A", "2  B", "2.1  C", "1.", "x", "a.", "y", "E = mc²", "(1)"]);
  });
  it("reads tables with a heading row and rules", () => {
    const d = texToDoc(
      "\\begin{tabular}{|l|r|}\\hline Item & Cost \\\\ \\hline Tea & \\$2 \\\\ \\hline\\end{tabular}",
      "x",
    );
    expect(d.blocks).toEqual([
      expect.objectContaining({
        type: "table",
        head: ["Item", "Cost"],
        rows: [["Tea", "$2"]],
        lines: "#999999",
        cols: [{ align: "left" }, { align: "right" }],
      }),
    ]);
  });
  it("takes the title page, paper and size from the preamble", () => {
    const d = texToDoc(SAMPLE, "1 May 2026");
    expect(d.title).toBe("Lab Report: Pendulum");
    expect(d.size).toBe(11);
    expect(d.paper).toBe("a4");
    const t = texts(SAMPLE);
    expect(t.slice(0, 3)).toEqual(["Lab Report: Pendulum", "Asha Rao", "1 May 2026"]);
    expect(t).toContain("g = 4π²L/T² ≈ 9.79 m/s²");
    expect(t).toContain("(1)");
    expect(d.skipped).toEqual([]);
  });
  it("lists what it leaves out, and keeps the preview free of raw HTML", () => {
    const d = texToDoc("\\usepackage{tikz}\\begin{tikzpicture}x\\end{tikzpicture} <b>&</b> \\foo{bar}", "x");
    expect(d.skipped).toEqual(["\\begin{tikzpicture}", "\\foo"]);
    expect(d.html).not.toContain("<b>&");
    expect(d.html).toContain("&lt;b&gt;&amp;&lt;/b&gt;");
  });
});
