import { ToolError, type ToolDef } from "../../core/types";
import { d, sum } from "../_lib/fin";
import { money } from "../_lib/money";
import type { Dec } from "../_lib/money";
import { words } from "../_lib/num";

type Opt = {
  company: string;
  address: string;
  name: string;
  id: string;
  role: string;
  month: string;
  days: string;
  earn: string;
  ded: string;
  cur: string;
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

export function parseLines(text: string, what: string): { label: string; v: Dec }[] {
  const out = String(text ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const m = /^(.*?)[,:\t]\s*([\d,]+(?:\.\d+)?)$/.exec(l);
      const v = m ? Number(m[2]!.replace(/,/g, "")) : NaN;
      if (!m || !m[1]!.trim() || !Number.isFinite(v) || v > 1e12)
        throw new ToolError(`${what}: write each line as name, amount ("${l.slice(0, 30)}").`);
      return { label: m[1]!.trim(), v: d(v) };
    });
  if (out.length > 15) throw new ToolError(`${what}: up to 15 lines.`);
  return out;
}

// Earnings − deductions = net pay, with the net in words (Indian or international grouping by currency).
// Checks: 50,000 + 20,000 + 5,000 − 6,000 − 200 = 68,800 ("Sixty-eight thousand eight hundred"); no deductions → net
// equals gross; deductions above earnings are refused.
const def: ToolDef<null, string, Opt> = {
  id: "salary-slip-generator",
  name: "Salary Slip Generator",
  category: "Finance",
  template: "generator",
  image: { name: "salary-slip", scale: 2 },
  keywords: ["salary slip", "payslip", "pay stub", "salary statement", "payslip format", "net pay"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "A clean monthly payslip from your earnings and deductions: totals, net pay and net pay in words. Save it as PNG or SVG.",
  options: {
    defaults: {
      company: "Acme Tools Pvt Ltd",
      address: "12 MG Road, Pune 411001",
      name: "Asha Rao",
      id: "EMP-0042",
      role: "Software Engineer",
      month: "November 2026",
      days: "30",
      earn: "Basic, 50000\nHRA, 20000\nSpecial allowance, 5000",
      ded: "Provident fund, 6000\nProfessional tax, 200",
      cur: "₹",
    },
    fields: [
      { key: "company", label: "Company", type: "text" },
      { key: "address", label: "Company address", type: "text" },
      { key: "name", label: "Employee", type: "text" },
      { key: "id", label: "Employee ID", type: "text" },
      { key: "role", label: "Designation", type: "text" },
      { key: "month", label: "Pay period", type: "text" },
      { key: "days", label: "Days paid", type: "text" },
      { key: "earn", label: "Earnings: name, amount", type: "text", multiline: true },
      { key: "ded", label: "Deductions: name, amount", type: "text", multiline: true },
      {
        key: "cur",
        label: "Currency",
        type: "segmented",
        choices: [
          ["₹", "₹"],
          ["$", "$"],
          ["£", "£"],
          ["€", "€"],
          ["", "None"],
        ],
      },
    ],
  },
  async run(_, o) {
    const earn = parseLines(o.earn, "Earnings");
    const ded = parseLines(o.ded, "Deductions");
    if (!earn.length) throw new ToolError("Add at least one earning.");
    const gross = sum(earn.map((x) => x.v));
    const less = sum(ded.map((x) => x.v));
    const net = gross.minus(less);
    if (net.lt(0)) throw new ToolError("Deductions are more than earnings.");
    const cur = ["₹", "$", "£", "€", ""].includes(o.cur) ? o.cur : "";
    const m = (v: Dec) => `${cur}${money(v)}`;
    const t = (s: unknown, n = 48) => esc(cut(String(s ?? ""), n));
    const rupees = net.floor();
    const paise = net.minus(rupees).mul(100).toDecimalPlaces(0).toNumber();
    const unit = cur === "₹" ? ["rupees", "paise"] : ["", "cents"];
    const inWords = `${words(BigInt(rupees.toFixed(0)), cur === "₹")}${unit[0] ? " " + unit[0] : ""}${paise ? ` and ${words(BigInt(paise))} ${unit[1]}` : ""} only`;
    const W = 800;
    const rows = Math.max(earn.length, ded.length);
    const top = 236;
    const H = top + 40 + rows * 32 + 160;
    const line = (x: number, y: number, s: string, anchor = "start", weight = 400, size = 15, fill = "#2B2838") =>
      `<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="${size}" font-weight="${weight}" fill="${fill}">${s}</text>`;
    const parts: string[] = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Nunito, Segoe UI, Roboto, sans-serif">`,
      `<rect width="${W}" height="${H}" fill="#FFFFFF"/>`,
      `<rect x="16" y="16" width="${W - 32}" height="${H - 32}" fill="none" stroke="#2B2838" stroke-width="2" rx="8"/>`,
      line(40, 64, t(o.company), "start", 700, 24),
      line(40, 90, t(o.address, 70), "start", 400, 14, "#5D5869"),
      line(W - 40, 64, "Payslip", "end", 700, 20),
      line(W - 40, 90, t(o.month, 30), "end", 400, 14, "#5D5869"),
      `<line x1="40" y1="112" x2="${W - 40}" y2="112" stroke="#2B2838" stroke-opacity=".2"/>`,
      line(40, 144, `Employee: <tspan font-weight="700">${t(o.name, 36)}</tspan>`),
      line(40, 170, `Designation: ${t(o.role, 36)}`),
      line(W / 2 + 20, 144, `Employee ID: ${t(o.id, 24)}`),
      line(W / 2 + 20, 170, `Days paid: ${t(o.days, 10)}`),
      `<rect x="40" y="${top - 26}" width="${W - 80}" height="36" fill="#F7F2E8"/>`,
      line(52, top - 2, "Earnings", "start", 700),
      line(W / 2 - 12, top - 2, "Amount", "end", 700),
      line(W / 2 + 12, top - 2, "Deductions", "start", 700),
      line(W - 52, top - 2, "Amount", "end", 700),
    ];
    for (let i = 0; i < rows; i++) {
      const y = top + 34 + i * 32;
      const e = earn[i];
      const x = ded[i];
      if (e) parts.push(line(52, y, t(e.label, 30)), line(W / 2 - 12, y, m(e.v), "end"));
      if (x) parts.push(line(W / 2 + 12, y, t(x.label, 30)), line(W - 52, y, m(x.v), "end"));
    }
    const ty = top + 34 + rows * 32 + 8;
    parts.push(
      `<line x1="40" y1="${ty - 20}" x2="${W - 40}" y2="${ty - 20}" stroke="#2B2838" stroke-opacity=".2"/>`,
      line(52, ty + 4, "Gross earnings", "start", 700),
      line(W / 2 - 12, ty + 4, m(gross), "end", 700),
      line(W / 2 + 12, ty + 4, "Total deductions", "start", 700),
      line(W - 52, ty + 4, m(less), "end", 700),
      `<rect x="40" y="${ty + 24}" width="${W - 80}" height="44" fill="#CFE3D2"/>`,
      line(52, ty + 52, "Net pay", "start", 700, 18),
      line(W - 52, ty + 52, m(net), "end", 700, 18),
      line(40, ty + 96, esc(cut(inWords.charAt(0).toUpperCase() + inWords.slice(1), 100)), "start", 400, 13, "#5D5869"),
      line(W - 40, H - 32, "This is a computer-generated payslip.", "end", 400, 12, "#5D5869"),
      `</svg>`,
    );
    return parts.join("");
  },
  examples: [
    {
      name: "net 68,800 in words",
      input: null,
      expect: (s) => s.includes("₹68,800.00") && s.includes("Sixty-eight thousand eight hundred rupees only"),
    },
    {
      name: "no deductions: net is gross",
      input: null,
      opts: { ded: "", earn: "Basic, 1000.50", cur: "$" },
      expect: (s) => s.includes("$1,000.50") && s.includes("and fifty cents"),
    },
    {
      name: "edge: escapes text",
      input: null,
      opts: { name: "A <B> & C" },
      expect: (s) => s.includes("A &lt;B&gt; &amp; C"),
    },
    { name: "invalid: deductions too big", input: null, opts: { ded: "Loan, 999999" }, error: "more than earnings" },
  ],
};
export default def;
