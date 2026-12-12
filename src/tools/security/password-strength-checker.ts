import { ToolError, type CalcResult, type ToolDef } from "../../core/types";
import { loadWords } from "../_lib/dict";

type Opt = { password: string; inputs: string };

// English feedback, from @zxcvbn-ts/language-en (MIT); that package's 800 KB of name lists isn't bundled.
const translations = {
  warnings: {
    straightRow: "Straight rows of keys on your keyboard are easy to guess.",
    keyPattern: "Short keyboard patterns are easy to guess.",
    simpleRepeat: 'Repeated characters like "aaa" are easy to guess.',
    extendedRepeat: 'Repeated character patterns like "abcabcabc" are easy to guess.',
    sequences: 'Common character sequences like "abc" are easy to guess.',
    recentYears: "Recent years are easy to guess.",
    dates: "Dates are easy to guess.",
    topTen: "This is a heavily used password.",
    topHundred: "This is a frequently used password.",
    common: "This is a commonly used password.",
    similarToCommon: "This is similar to a commonly used password.",
    wordByItself: "Single words are easy to guess.",
    namesByThemselves: "Single names or surnames are easy to guess.",
    commonNames: "Common names and surnames are easy to guess.",
    userInputs: "There should not be any personal or page related data.",
    pwned: "Your password was exposed by a data breach on the Internet.",
  },
  suggestions: {
    l33t: "Avoid predictable letter substitutions like '@' for 'a'.",
    reverseWords: "Avoid reversed spellings of common words.",
    allUppercase: "Capitalize some, but not all letters.",
    capitalization: "Capitalize more than the first letter.",
    dates: "Avoid dates and years that are associated with you.",
    recentYears: "Avoid recent years.",
    associatedYears: "Avoid years that are associated with you.",
    sequences: "Avoid common character sequences.",
    repeated: "Avoid repeated words and characters.",
    longerKeyboardPattern: "Use longer keyboard patterns and change typing direction multiple times.",
    anotherWord: "Add more words that are less common.",
    useWords: "Use multiple words, but avoid common phrases.",
    noNeed: "You can create strong passwords without using symbols, numbers, or uppercase letters.",
    pwned: "If you use this password elsewhere, you should change it.",
  },
  timeEstimation: {
    ltSecond: "less than a second",
    second: "{base} second",
    seconds: "{base} seconds",
    minute: "{base} minute",
    minutes: "{base} minutes",
    hour: "{base} hour",
    hours: "{base} hours",
    day: "{base} day",
    days: "{base} days",
    month: "{base} month",
    months: "{base} months",
    year: "{base} year",
    years: "{base} years",
    centuries: "centuries",
  },
};

type Checker = { check(p: string, inputs?: string[]): import("@zxcvbn-ts/core").ZxcvbnResult };
let checker: Promise<Checker> | undefined;
const load = () =>
  (checker ??= Promise.all([import("@zxcvbn-ts/core"), import("@zxcvbn-ts/language-common"), loadWords()]).then(
    ([core, common, words]) =>
      new core.ZxcvbnFactory({
        translations,
        graphs: common.adjacencyGraphs,
        dictionary: { ...common.dictionary, english: words.list.filter((w) => w.length > 2 && !w.includes("'")) },
        useLevenshteinDistance: true,
      }),
  ));

const LABELS = ["Very weak", "Weak", "Fair", "Strong", "Very strong"];

const def: ToolDef<null, CalcResult, Opt> = {
  id: "password-strength-checker",
  name: "Password Strength Checker",
  category: "Security",
  template: "calculator",
  keywords: [
    "password strength",
    "how strong is my password",
    "zxcvbn",
    "password checker",
    "crack time",
    "password meter",
  ],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Rates a password the way attackers guess: common passwords, words, names, keyboard patterns, dates and l33t swaps (zxcvbn), and estimates how long it would take to crack. The password never leaves this device.",
  options: {
    defaults: { password: "", inputs: "" },
    fields: [
      { key: "password", label: "Password", type: "text", placeholder: "Type a password to test" },
      {
        key: "inputs",
        label: "Your name, email or pet (optional)",
        type: "text",
        hint: "Passwords that contain these score lower",
      },
    ],
  },
  async run(_, o) {
    const pw = typeof o.password === "string" ? o.password : "";
    if (!pw) throw new ToolError("Type a password to test it.");
    if (pw.length > 256) throw new ToolError("Test up to 256 characters.");
    const z = await load();
    const inputs = (typeof o.inputs === "string" ? o.inputs : "").split(/[\s,@.]+/).filter((x) => x.length > 2);
    const r = z.check(pw, inputs);
    return {
      primary: { label: "Strength", value: `${LABELS[r.score]} (${r.score} of 4)` },
      rows: [
        ...(r.feedback.warning ? ([["Warning", r.feedback.warning]] as [string, string][]) : []),
        ...r.feedback.suggestions.map((s) => ["Tip", s] as [string, string]),
        ["Guesses needed", `about 10^${r.guessesLog10.toFixed(1)}`],
        ["Online attack (10 a second)", String(r.crackTimes.onlineNoThrottlingXPerSecond.display)],
        ["Offline, slow hash (10k a second)", String(r.crackTimes.offlineSlowHashingXPerSecond.display)],
        ["Offline, fast hash (10 billion a second)", String(r.crackTimes.offlineFastHashingXPerSecond.display)],
        ["Length", `${[...pw].length} characters`],
      ],
      table: {
        caption: "What it found",
        head: ["Part", "Pattern"],
        rows: r.sequence.map((m) => [
          m.token,
          m.pattern === "dictionary"
            ? `${m.dictionaryName === "english" ? "English word" : m.dictionaryName.replace(/([A-Z])/g, " $1").toLowerCase()}${m.l33t ? ", l33t" : ""}${m.reversed ? ", reversed" : ""}`
            : m.pattern,
        ]),
      },
    };
  },
  examples: [
    {
      name: "a very common password",
      input: null,
      opts: { password: "password123" },
      expect: (r) => r.primary.value === "Very weak (0 of 4)" && r.rows!.some(([k]) => k === "Warning"),
    },
    {
      name: "edge: a long random passphrase",
      input: null,
      opts: { password: "correct-horse-battery-staple-vivid-quartz" },
      expect: (r) => r.primary.value === "Very strong (4 of 4)",
    },
    {
      name: "edge: your own name counts against it",
      input: null,
      opts: { password: "Asharao1990", inputs: "Asha Rao" },
      expect: (r) => /^(Very weak|Weak)/.test(r.primary.value),
    },
    { name: "invalid: empty", input: null, error: "Type a password" },
  ],
};
export default def;
