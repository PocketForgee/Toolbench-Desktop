import { pdfTool } from "../_lib/pdftool";

export default pdfTool({
  id: "pdf-dark-mode-invert",
  name: "PDF Dark Mode (invert)",
  keywords: ["pdf dark mode", "invert pdf colors", "night mode pdf", "white text on black pdf", "dark pdf reader"],
  about:
    "Make a PDF easy on the eyes at night: white pages turn black and black text turns white. Pictures invert too. Text stays selectable.",
  op: () => ({ op: "invert" }),
  checks: [
    "the white page renders black and every fixture keeps its text (engine golden)",
    "edge: turned pages darken edge to edge",
    "invalid: a file that isn't a PDF says so",
  ],
});
