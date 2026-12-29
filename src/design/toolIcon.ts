// One icon and one sub-group ("kind") per tool, read from what its id says it does: crop tools get the crop
// mark, loan tools the bank, and so on. The kind feeds the filter chips in a group's list. First match wins,
// so the specific rules come before the broad ones; anything unmatched keeps its group's icon.
import type { CatalogTool } from "../core/types";
import { PC } from "../ui/motion";
import { CAT_ICON, type IconName } from "./icons";
import { drawingOf } from "./pcIcons";

type Rule = [test: RegExp, icon: IconName, kind: string];

const RULES: Rule[] = [
  // Privacy, passwords and locks
  [
    /redact|anonymi|exif-remover|remove-metadata|remove-pdf-metadata|office-metadata|utm-cleaner|url-cleaner/,
    "eyeoff",
    "Privacy",
  ],
  [/invisible-char|steganograph/, "eyeoff", "Privacy"],
  [
    /vault|password|passphrase|^pin|secret-key|random-hex|base64-key|2fa|totp|ssh-key|rsa-key|key-pair|pgp-key/,
    "key",
    "Passwords & keys",
  ],
  [/jwt|token-inspector|certificate-pem/, "key", "Passwords & keys"],
  [/hash|checksum|hmac|bcrypt/, "hash", "Hashing"],
  [/unlock|decrypt/, "unlock", "Lock & unlock"],
  [/encrypt|protect-pdf|restrict-pdf|pgp|change-pdf-password/, "lock", "Lock & unlock"],
  [/phishing|email-header|breach/, "shield", "Check"],
  [/^extract-|-extractor$/, "search", "Find & extract"],
  // Social posts and captions
  [/instagram-|x-twitter-|linkedin-|youtube-(thumbnail|banner)|social-image|profile-picture/, "image", "Post sizes"],
  [/whatsapp-text|thread|caption-formatter|line-break|hashtag|social-character|chapters/, "chat", "Captions"],
  [/youtube-embed|click-to-chat|link-in-bio/, "link", "Links"],
  // Codes
  [/qr/, "qr", "QR & barcodes"],
  [/barcode|ean-13|upc-a/, "barcode", "QR & barcodes"],
  // Picture and page edits
  [/crop/, "crop", "Crop & rotate"],
  [/flipper/, "flip", "Crop & rotate"],
  [/rotat|flip/, "rotate", "Crop & rotate"],
  [/compress|optimi[sz]|minif|target-size/, "compress", "Compress"],
  [/watermark|date-stamp/, "stamp", "Watermark"],
  [/resiz|dpi|exam-form|resolution/, "resize", "Resize"],
  [/subtitle|srt-vtt|burn-sub/, "cc", "Subtitles"],
  [/sign-pdf|signature-extractor/, "signature", "Sign & fill"],
  [/form-filler|form-builder|flatten-pdf-form/, "checklist", "Sign & fill"],
  [/merge|join|combiner|stitch|collage/, "merge", "Merge & split"],
  [/split(?!-bill)|trim|extract-pages|delete-pages|remove-pages|odd-or-even/, "scissors", "Merge & split"],
  [/pages|page-numbers|page-organizer|n-up|booklet|bates|margins|header-and-footer|add-date-to-pdf/, "pages", "Pages"],
  [/flowchart|gantt|er-diagram|mermaid/, "flow", "Diagrams"],
  [/annotat|highlight|pdf-editor|pdf-studio|latex|photo-editor|screenshot-studio/, "pen", "Edit"],
  // Sound and video
  [/screen-recorder/, "monitor", "Record"],
  [/webcam|camera/, "camera", "Camera"],
  [/voice-recorder|sound-level|mic-speaker/, "mic", "Record"],
  [/tuner|metronome|bpm/, "music", "Music"],
  [/^tone-gen|white-pink-brown-noise|binaural|dtmf|frequency-sweep/, "wave", "Sound"],
  [/waveform|spectrogram|equalizer|normalize|silence|audio-inspector|audio-visualizer/, "wave", "Audio"],
  [/volume|fade/, "volume", "Audio"],
  [/text-to-speech|teleprompter/, "volume", "Read aloud"],
  [/audio|mp3|m4a|music|pitch|tempo|stereo|wav|vocal|ringtone|id3/, "music", "Audio"],
  [/gif/, "film", "GIF"],
  [/video|slideshow/, "film", "Video"],
  // Picture looks
  [/auto-enhance|denoise/, "wand", "Effects"],
  [
    /filter|effect|grayscale|sepia|invert|duotone|posterize|threshold|emboss|edge-det|sketch|halftone|pixelate|colorize|vignette|grain|blur|sharpen|gamma|hue|solarize|lut|pixel-art|color-replace|perspective|dark-mode/,
    "blend",
    "Effects",
  ],
  [/background|green-screen/, "eraser", "Background"],
  [/mockup|window-frame|border|rounded-corners/, "frame", "Frames & mockups"],
  [/meme|caption-to|add-text|ascii-art/, "type", "Text on pictures"],
  [/favicon|app-icon|ico$|-ico|icon-library/, "appicon", "Icons"],
  [/histogram|image-compare|image-dimensions/, "chart", "Inspect"],
  // Conversions
  [
    /^(length|speed|area|bytes|energy|power|force|density|data-rate|ring-size|shoe|lakh|land-area|paper-size|unit-)|unit-converter|px-rem|viewport-unit/,
    "ruler",
    "Units",
  ],
  [/^(weight-converter|pressure)/, "scale", "Units"],
  [/^temperature|oven-temp/, "thermo", "Units"],
  [/^volume-converter|cooking-unit|baking-pan/, "ruler", "Units"],
  [
    /camelcase|pascalcase|snake-case|kebab-case|uppercase|lowercase|title-case|sentence-case|^case|slug|dot-case|path-case|constant-case/,
    "case",
    "Case",
  ],
  [/translit|braille|morse|nato|punycode|text-encoding|line-endings/, "translate", "Convert"],
  [/roman|number-to-words|amount-in-words/, "counter", "Numbers"],
  [
    /-to-|-json$|json-xml|toml-json|yaml-json|ndjson|tiff|heic|vcard|csv-tsv|tsv-to|image-converter|batch-converter/,
    "convert",
    "Convert",
  ],
  // Developer
  [/regex/, "regex", "Regex"],
  [
    /encode|decode|base64|base32|hex-encoder|hex-decoder|url-encoder|escape|unescape|unicode|binary|ascii|octal|rot13/,
    "code",
    "Encode",
  ],
  [/format|beautif|sort-keys|flatten|unflatten/, "braces", "Format"],
  [/diff|compare/, "layers", "Compare"],
  [/valid|checker|-check|tester|test$/, "shield", "Check"],
  [
    /http|curl|fetch|axios|websocket|dns|^ip-|ipv6|subnet|cidr|url|query-string|utm|user-agent|mime|headers|meta-tag|robots|sitemap|schema-org|manifest|open-graph|browser-info|embed/,
    "globe",
    "Web",
  ],
  [/git|semver|commit|docker|env-|chmod|cron/, "terminal", "Dev tools"],
  [
    /camelcase|pascalcase|snake-case|kebab-case|uppercase|lowercase|title-case|sentence-case|^case|slug|dot-case|path-case|constant-case/,
    "case",
    "Case",
  ],
  [/uuid|ulid|nano-id|snowflake|random-string|mock|lorem|placeholder/, "dice", "Generate"],
  [
    /playground|css|flexbox|bezier|keyframe|shadow|border-radius|glass|neumorph|brutal|blob|spacing|8px|golden|aspect-ratio|code-to-image|svg-to-jsx/,
    "sliders",
    "CSS & code",
  ],
  [/json|yaml|xml|toml|graphql|openapi/, "braces", "JSON & YAML"],
  [/sql|sqlite|parquet|excel/, "database", "Tables"],
  // Data
  [/chart|graph(?!ql)|frequency-table|plot/, "chart", "Charts"],
  [
    /statistic|deviation|percentile|average|probability|distribution|regression|t-test|chi-square|confidence|sample-size|z-score/,
    "sigma",
    "Statistics",
  ],
  [/csv|column|row|pivot|data|dedupe|ics-to/, "data", "Tables"],
  // Colour, type and making things
  [/color|colour|palette|contrast|gradient|tint|harmony|mesh|eyedropper|blindness/, "palette", "Colour"],
  [/font|type-scale|glyph|handwriting/, "type", "Fonts"],
  [/svg|wave|pattern|noise-texture|loader|spinner|sprite/, "brush", "SVG & patterns"],
  [/certificate/, "award", "Makers"],
  [/id-card|business-card|passport/, "idcard", "Makers"],
  [/envelope|letterhead|invitation|email-signature/, "mail", "Makers"],
  [/label|price-tag|coupon/, "tag", "Makers"],
  [
    /logo|flyer|poster|social-image|profile-picture|thumbnail-maker|mosaic|tile-maker|print-layout|contact-sheet/,
    "image",
    "Makers",
  ],
  // Files
  [/zip|rar|7z|tar-|archive/, "zip", "Archives"],
  [/wi-fi-file/, "wifi", "Transfer"],
  [/docx|pptx|epub|viewer|reader|presentation/, "eye", "View"],
  [/rename|organiz|duplicate-file|folder|file-|disk|large-file|empty-folder/, "folder", "Files"],
  // Text
  [
    /count|reading-time|syllable|frequency|density|readability|analy|inspector|metadata|info|identifier|detector/,
    "inspect",
    "Inspect",
  ],
  [/extract|find|search|link-extractor/, "search", "Find & extract"],
  [/emoji|kaomoji|symbol/, "smile", "Symbols"],
  [/spell|rhyme|anagram|summar|keyword|passive|letter|template|cover/, "pen", "Writing"],
  [
    /sort|shuffle|reverse|duplicate|whitespace|spaces|trim|strip|quotes|empty-lines|line-numbers/,
    "sort",
    "Clean & sort",
  ],
  [/fancy|bold|italic|cursive|strike|upside|small-caps|bubble/, "type", "Styled text"],
  [/markdown|html|text/, "text", "Text"],
  // Money and business
  [/tax|gst|vat|hra|stamp-duty|401|epf|ppf|nps|gratuity|ctc|salary|take-home/, "percent", "Tax & salary"],
  [/loan|emi|mortgage|credit-card|debt|prepayment|amortization|affordability|rent-vs-buy/, "bank", "Loans"],
  [
    /sip|swp|cagr|compound|interest|invest|lumpsum|xirr|npv|irr|roi|stock-average|fire|retire|deposit|inflation|rule-of-72|net-worth|savings|emergency/,
    "trend",
    "Invest & save",
  ],
  [/currency/, "coins", "Spending"],
  [
    /invoice|receipt|quote|bill|purchase-order|credit-note|packing-slip|challan|slip|ledger|cash-book|expense-report/,
    "receipt",
    "Documents",
  ],
  [/budget|expense|tip|discount|unit-price|subscription|settle/, "coins", "Spending"],
  [
    /margin|markup|break-even|revenue|commission|roas|conversion|ctr|cpm|cpc|saas|runway|eoq|cash-flow|pandl|engagement|freelance/,
    "chart",
    "Metrics",
  ],
  [/shift|schedul|timesheet|team|business-name/, "users", "People"],
  [/inventory/, "archive", "Stock"],
  // Social
  [/content-calendar/, "calendar", "Plan"],
  // Health
  [/bmi|weight|body-fat|scale/, "scale", "Body"],
  [/calorie|tdee|macro|met$/, "flame", "Calories"],
  [/water/, "droplet", "Body"],
  [/heart|blood|pulse/, "pulse", "Heart & blood"],
  [/sleep|moon/, "moon", "Sleep"],
  [/caffeine|coffee/, "cup", "Caffeine"],
  [/fasting|eye-rest|interval|timer|stopwatch|pomodoro/, "timer", "Timers"],
  [/workout|rep-max|running|steps/, "dumbbell", "Fitness"],
  [/breath/, "wind", "Calm"],
  [/reaction|click-speed/, "bolt", "Tests"],
  [/medicine/, "pill", "Medicine"],
  [/pregnan|ovulation|period/, "calendar", "Cycle"],
  // Study and maths
  [/gpa|grade|attendance|exam|percentage$/, "cap", "Grades"],
  [/citation|bibtex/, "quote", "Citations"],
  [/periodic|molar|chemical|^ph-|gas-law/, "flask", "Chemistry"],
  [/kinematic|ohm/, "atom", "Physics"],
  [/flashcard|quiz|times-tables|worksheet|typing|paper/, "book", "Practice"],
  [/^matrix|^vector/, "matrix", "Algebra"],
  [
    /equation|polynomial|quadratic|derivative|integral|complex|root|factor|prime|gcd|factorial|exponent|logarithm|modulo|fraction|division|slope|proportion/,
    "fx",
    "Algebra",
  ],
  [/triangle|circle|shape|surface|unit-circle/, "triangle", "Geometry"],
  [/significant|scientific-notation|big-number|decimal|number-base/, "counter", "Numbers"],
  // Plans and lists
  [/kanban/, "kanban", "Boards"],
  [/mind-map/, "mindmap", "Boards"],
  [/whiteboard/, "brush", "Boards"],
  [/note|journal|snippet|bookmark/, "note", "Notes"],
  [/to-do|checklist|habit|okr|goal|pros-and-cons|decision|eisenhower|packing/, "checklist", "Lists"],
  [/planner|calendar|time-block|meeting|ics|daily|timetable/, "calendar", "Plan"],
  // Home, kitchen, travel, device
  [/paint|wallpaper/, "roller", "Paint & walls"],
  [/tile|floor|brick|concrete|gravel|stair|fence|room/, "brick", "Build"],
  [/solar|wire|led-|resistor|inverter|ac-size|electric/, "bolt", "Power"],
  [/recipe|meal|food|pizza|dough|meat|ingredient|nutrition/, "pot", "Cooking"],
  [/fuel|ev-charging|tire|car-/, "car", "Driving"],
  [/trip|travel|schengen/, "plane", "Trips"],
  [/compass/, "compass", "Sensors"],
  [/coordinates|coordinate|distance-between/, "pin", "Maps"],
  [/sunrise/, "sun", "Sky"],
  [/gps|speed/, "gauge", "Speed"],
  [/level/, "level", "Sensors"],
  [/flashlight/, "torch", "Tools"],
  [/magnifier/, "zoom", "Tools"],
  [/touch/, "hand", "Tests"],
  [/sensor/, "radar", "Sensors"],
  [/battery/, "battery", "Info"],
  [/pixel|screen|refresh|display/, "monitor", "Tests"],
  // Utilities
  [/random|dice|picker|coin/, "dice", "Random"],
  [/clock|time-zone/, "clock", "Date & time"],
  [/timestamp|iso-8601|date|time|week-number|working-days|^age|countdown|duration|days/, "calendar", "Date & time"],
  [/percentage|ratio|average/, "percent", "Everyday maths"],
  [/gold/, "coins", "Money"],
  [/scientific|calculator/, "calc", "Calculators"],
];

export interface Look {
  icon: IconName;
  kind: string;
}

const memo = new Map<string, Look>();

/** The tool's icon and sub-group; memoised, since lists ask for it on every render. */
export function lookOf(t: Pick<CatalogTool, "id" | "category">): Look {
  let l = memo.get(t.id);
  if (!l) {
    const r = RULES.find(([re]) => re.test(t.id));
    l = r ? { icon: r[1], kind: r[2] } : { icon: CAT_ICON[t.category] ?? "file", kind: "More" };
    // The Windows app draws each tool's own icon; the kind stays the same.
    if (PC) l.icon = (drawingOf(t) as IconName | null) ?? l.icon;
    memo.set(t.id, l);
  }
  return l;
}

/** Filter chips for a group: kinds with at least two tools, biggest first; the rest fall under More. */
export function kindsOf(tools: CatalogTool[]): string[] {
  const n = new Map<string, number>();
  for (const t of tools) n.set(lookOf(t).kind, (n.get(lookOf(t).kind) ?? 0) + 1);
  const big = [...n].filter(([k, c]) => c >= 2 && k !== "More").sort((a, b) => b[1] - a[1]);
  return big.length > 1 ? big.map(([k]) => k) : [];
}

/** Which chip a tool falls under, given the chips shown. */
export const chipOf = (t: CatalogTool, chips: string[]) => (chips.includes(lookOf(t).kind) ? lookOf(t).kind : "More");
