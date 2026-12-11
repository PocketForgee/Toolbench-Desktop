/* Ultimate Tool Kit — shared prototype engine.
 * Real, local processing used by all five UI prototypes so only the UI differs:
 * catalog + search, recents/pins, file intake, image compression, store-only ZIP, images → PDF.
 * In the shipping app the heavy parts move to the Rust engine; the API shape stays.
 */
(function () {
  "use strict";
  const BASE = new URL(".", document.currentScript.src).href; // .../shared/

  // ---------- formatting ----------
  const fmtBytes = (n) => {
    if (n == null) return "—";
    if (n < 1024) return n + " B";
    if (n < 1024 * 1024) return Math.round(n / 1024) + " KB";
    return (n / 1024 / 1024).toFixed(1) + " MB";
  };
  const fmtInt = (n) => n.toLocaleString("en-US");
  const fmtPct = (before, after) => {
    if (!before) return "—";
    const p = Math.round(((after - before) / before) * 100);
    return (p > 0 ? "+" : p < 0 ? "−" : "") + Math.abs(p) + "%";
  };

  // ---------- catalog ----------
  let catalog = null;
  async function loadCatalog() {
    if (catalog) return catalog;
    const res = await fetch(BASE + "catalog.json");
    if (!res.ok) throw new Error("Couldn't read the tool index (" + res.status + ").");
    catalog = await res.json();
    catalog.byId = new Map(catalog.tools.map((t) => [t.id, t]));
    catalog.categories = Object.entries(catalog.counts).map(([name, count]) => ({ name, count }));
    console.assert(catalog.categories.reduce((s, c) => s + c.count, 0) === catalog.total, "category counts must sum to total");
    return catalog;
  }

  // Our own one-line descriptions for the tools the prototypes open or pin.
  const ABOUT = {
    "image-compressor": "Shrink photos for email, forms and uploads. Nothing leaves this device.",
    "images-to-pdf": "Put photos and scans into one PDF, one image per page.",
    "zip-creator": "Bundle files into one .zip to send or archive.",
    "merge-pdf": "Join PDFs in the order you set.",
    "json-formatter": "Indent, validate and tidy JSON.",
    "qr-code-generator": "Make a QR code for a link, text or Wi-Fi login.",
    "emi-calculator": "Monthly instalment, total interest and the full schedule.",
    "word-counter": "Words, characters, sentences and reading time.",
    "password-generator": "Strong passwords with the rules a site asks for.",
    "compress-pdf": "Make a PDF smaller for email and upload limits.",
    "image-resizer": "Resize by pixels or percentage, one image or many.",
    "image-converter": "Convert between JPG, PNG, WebP and AVIF.",
    "unit-converter": "Length, weight, temperature, volume and more.",
  };
  const PINNED = ["image-compressor", "merge-pdf", "images-to-pdf", "json-formatter", "qr-code-generator", "emi-calculator", "word-counter", "password-generator"];

  // Words people type that are not in the tool names.
  const SYNONYMS = { shrink: "compress", smaller: "compress", reduce: "compress", photo: "image", picture: "image", pic: "image", join: "merge", combine: "merge", zip: "zip", loan: "emi", jpeg: "jpg" };

  function score(tool, q) {
    const name = tool.name.toLowerCase();
    const words = name.split(/[^a-z0-9]+/).filter(Boolean);
    let total = 0;
    for (let term of q) {
      term = SYNONYMS[term] ?? term;
      let s = 0;
      if (name === term) s = 100;
      else if (words.some((w) => w === term)) s = 60;
      else if (words.some((w) => w.startsWith(term) && /^(s|es|ed|er|or|ion|ing|ions|ers)$/.test(w.slice(term.length)))) s = 55; // compress → compressor
      else if (words.some((w) => w.startsWith(term))) s = 45;
      else if (name.includes(term)) s = 25;
      else if (tool.category.toLowerCase().startsWith(term)) s = 12;
      else {
        // subsequence match ("imgcmp" → image compressor)
        let i = 0;
        for (const ch of name) if (ch === term[i]) i++;
        s = i === term.length && term.length > 2 ? 6 : 0;
      }
      if (!s) return 0;
      total += s;
    }
    // shorter names first among equals; parity favourites slightly ahead
    return total - name.length * 0.3 + (PINNED.includes(tool.id) ? 10 : 0);
  }
  function search(query, { limit = 50, category = null } = {}) {
    const q = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
    let pool = catalog.tools;
    if (category) pool = pool.filter((t) => t.category === category);
    if (!q.length) return pool.slice(0, limit).map((t) => ({ tool: t, score: 0 }));
    return pool.map((t) => ({ tool: t, score: score(t, q) })).filter((r) => r.score > 0).sort((a, b) => b.score - a.score).slice(0, limit);
  }

  // ---------- recents & pins (local only) ----------
  function store(ns) {
    const key = (k) => "utk." + ns + "." + k;
    const read = (k, d) => { try { return JSON.parse(localStorage.getItem(key(k))) ?? d; } catch { return d; } };
    const write = (k, v) => { try { localStorage.setItem(key(k), JSON.stringify(v)); } catch {} };
    return {
      recents: () => read("recents", []),
      touch(id) { const r = read("recents", []).filter((x) => x.id !== id); r.unshift({ id, at: Date.now() }); write("recents", r.slice(0, 12)); },
      pins: () => read("pins", PINNED),
      togglePin(id) { const p = read("pins", PINNED); write("pins", p.includes(id) ? p.filter((x) => x !== id) : [...p, id]); },
      reset() { try { ["recents", "pins"].forEach((k) => localStorage.removeItem(key(k))); } catch {} },
    };
  }
  const relTime = (t) => {
    const s = Math.round((Date.now() - t) / 1000);
    if (s < 60) return "Just now";
    if (s < 3600) return Math.round(s / 60) + " min ago";
    if (s < 86400) return Math.round(s / 3600) + " h ago";
    return Math.round(s / 86400) + " d ago";
  };

  // ---------- files ----------
  const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
  const SAMPLES = ["mountain-lake.jpg", "street-market.jpg", "snowy-street-bike.jpg", "breakfast.jpg", "lighthouse.jpg", "screenshot-tools.png", "trip-notes.txt"];
  let seq = 0;

  async function sampleFiles() {
    const out = [];
    for (const name of SAMPLES) {
      const res = await fetch(BASE + "samples/" + name);
      if (!res.ok) continue;
      const blob = await res.blob();
      const type = name.endsWith(".png") ? "image/png" : name.endsWith(".txt") ? "text/plain" : "image/jpeg";
      out.push(new File([blob], name, { type }));
    }
    return out;
  }

  /** Turn File objects into batch items. Each resolves from loading → ready | error. */
  function intake(files, onUpdate) {
    return Array.from(files).map((file) => {
      const item = { id: ++seq, file, name: file.name, size: file.size, status: "loading", error: null, width: 0, height: 0, thumb: null, out: null };
      if (!IMAGE_TYPES.includes(file.type)) {
        item.status = "error";
        item.error = "Not an image. This tool takes JPG, PNG and WebP.";
        queueMicrotask(() => onUpdate(item));
        return item;
      }
      createImageBitmap(file)
        .then(async (bmp) => {
          item.width = bmp.width; item.height = bmp.height;
          const s = Math.min(1, 240 / Math.max(bmp.width, bmp.height));
          const c = new OffscreenCanvas(Math.round(bmp.width * s), Math.round(bmp.height * s));
          c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
          item.thumb = URL.createObjectURL(await c.convertToBlob({ type: "image/jpeg", quality: 0.8 }));
          bmp.close();
          item.status = "ready";
          onUpdate(item);
        })
        .catch(() => { item.status = "error"; item.error = "This image couldn't be read. It may be damaged."; onUpdate(item); });
      return item;
    });
  }

  const MIME = { jpg: "image/jpeg", webp: "image/webp", png: "image/png" };
  const EXT = { jpg: ".jpg", webp: ".webp", png: ".png" };
  function targetSize(w, h, maxWidth) {
    if (!maxWidth || w <= maxWidth) return [w, h];
    return [maxWidth, Math.round((h * maxWidth) / w)];
  }
  async function encode(bmp, w, h, opts) {
    const c = new OffscreenCanvas(w, h);
    const ctx = c.getContext("2d");
    if (opts.format === "jpg") { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h); } // JPG has no alpha
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bmp, 0, 0, w, h);
    return c.convertToBlob({ type: MIME[opts.format], quality: opts.quality / 100 });
  }

  /** Estimate output size by encoding a quarter-area copy and scaling the bytes. */
  async function estimate(items, opts) {
    let before = 0, after = 0;
    for (const it of items.filter((i) => i.status === "ready" || i.status === "done")) {
      const bmp = await createImageBitmap(it.file);
      const [w, h] = targetSize(bmp.width, bmp.height, opts.maxWidth);
      const blob = await encode(bmp, Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2)), opts);
      bmp.close();
      before += it.size;
      after += Math.min(it.size * (opts.format === "png" ? 4 : 1.2), blob.size * 4);
    }
    return { before, after: Math.round(after) };
  }

  /** Compress every ready item in turn. Progress is per file and per stage (decode, resize, encode). */
  async function compressAll(items, opts, { onItem, signal }) {
    for (const it of items) {
      if (it.status !== "ready" && it.status !== "done") continue;
      if (signal?.aborted) break;
      it.status = "working"; it.progress = 0.1; onItem(it);
      const bmp = await createImageBitmap(it.file);
      it.progress = 0.4; onItem(it);
      const [w, h] = targetSize(bmp.width, bmp.height, opts.maxWidth);
      const blob = await encode(bmp, w, h, opts);
      bmp.close();
      if (signal?.aborted) { it.status = "ready"; it.progress = 0; onItem(it); break; }
      const base = it.name.replace(/\.[^.]+$/, "");
      it.out = { blob, size: blob.size, width: w, height: h, name: base + EXT[opts.format] };
      it.status = "done"; it.progress = 1; onItem(it);
    }
  }

  // ---------- ZIP (store only: JPG/WebP are already compressed) ----------
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  async function zip(entries) {
    const enc = new TextEncoder(); const parts = []; const central = []; let offset = 0;
    for (const e of entries) {
      const data = new Uint8Array(await e.blob.arrayBuffer()); const name = enc.encode(e.name); const crc = crc32(data);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(8, 0, true);
      h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
      parts.push(h, name, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true);
      c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, offset, true);
      central.push(c, name);
      offset += 30 + name.length + data.length;
    }
    const size = central.reduce((s, p) => s + p.byteLength, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true); end.setUint32(12, size, true); end.setUint32(16, offset, true);
    return new Blob([...parts, ...central, end], { type: "application/zip" });
  }

  // ---------- Images → PDF ----------
  let pdfLibLoading = null;
  function loadPdfLib() {
    if (window.PDFLib) return Promise.resolve();
    return (pdfLibLoading ??= new Promise((ok, fail) => { // the bundled copy first; the published preview has no vendor folder and takes the same version from cdnjs
      const urls = [BASE + "vendor/pdf-lib.min.js", "https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js"];
      const next = () => { const u = urls.shift(); if (!u) return fail(new Error("PDF engine failed to load.")); const s = document.createElement("script"); s.src = u; s.onload = ok; s.onerror = () => { s.remove(); next(); }; document.head.appendChild(s); };
      next(); }));
  }
  const A4 = [595.28, 841.89];
  /** pages: "fit" (page = image) or "a4" (image fitted on A4 with a 36pt margin). */
  async function imagesToPdf(blobs, { pages = "a4", onPage, signal } = {}) {
    await loadPdfLib();
    const doc = await PDFLib.PDFDocument.create();
    let i = 0;
    for (const b of blobs) {
      if (signal?.aborted) return null;
      let bytes = new Uint8Array(await b.arrayBuffer());
      let img;
      if (b.type === "image/png") img = await doc.embedPng(bytes);
      else {
        if (b.type !== "image/jpeg") { // WebP → JPEG; PDF can't hold WebP
          const bmp = await createImageBitmap(b); const c = new OffscreenCanvas(bmp.width, bmp.height);
          const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0); bmp.close();
          bytes = new Uint8Array(await (await c.convertToBlob({ type: "image/jpeg", quality: 0.9 })).arrayBuffer());
        }
        img = await doc.embedJpg(bytes);
      }
      if (pages === "fit") {
        const p = doc.addPage([img.width * 0.75, img.height * 0.75]);
        p.drawImage(img, { x: 0, y: 0, width: p.getWidth(), height: p.getHeight() });
      } else {
        const landscape = img.width > img.height; const [W, H] = landscape ? [A4[1], A4[0]] : A4; const m = 36;
        const s = Math.min((W - 2 * m) / img.width, (H - 2 * m) / img.height);
        const p = doc.addPage([W, H]);
        p.drawImage(img, { x: (W - img.width * s) / 2, y: (H - img.height * s) / 2, width: img.width * s, height: img.height * s });
      }
      onPage?.(++i, blobs.length);
    }
    const out = await doc.save();
    return new Blob([out], { type: "application/pdf" });
  }

  // ---------- save (browser download here; native Save dialog in the app) ----------
  // Inside a claude.ai artifact the frame blocks plain downloads, so use its downloads capability when it is there.
  let dlCap;
  async function save(blob, name) {
    dlCap ??= window.claude?.use ? window.claude.use("downloads").catch(() => null) : Promise.resolve(null);
    const cap = await dlCap;
    if (cap) { try { await cap.save({ filename: name, data: blob }); } catch (e) { console.warn("save not completed:", e?.code ?? e); } return; }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  // ---------- what can take this output ----------
  const SEND_TO = { "image[]": ["images-to-pdf", "zip-creator"] };

  const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  window.UTK = { BASE, fmtBytes, fmtInt, fmtPct, relTime, loadCatalog, search, store, ABOUT, PINNED, sampleFiles, intake, estimate, compressAll, zip, imagesToPdf, save, SEND_TO, reducedMotion, get catalog() { return catalog; } };
})();
