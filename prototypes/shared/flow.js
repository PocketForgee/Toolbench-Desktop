/* Shared flow state for the primary flow: Image Compressor → export → Send to Images to PDF / ZIP.
 * Every prototype renders this same state; only layout, type, density and navigation differ.
 * Phases: empty → loading → ready → working → done (or cancelled back to ready).
 */
(function () {
  "use strict";
  const U = window.UTK;

  class Emitter {
    constructor() { this.subs = new Set(); }
    on(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
    emit() { for (const fn of this.subs) fn(this); }
  }

  class CompressorSession extends Emitter {
    constructor() {
      super();
      this.items = [];
      this.opts = { quality: 72, format: "jpg", maxWidth: 2560 };
      this.estimateResult = null; // { before, after } | null
      this.estimating = false;
      this.controller = null;
      this.saved = false; // true once results were saved or sent somewhere
      this.lastError = null;
      this._estTimer = 0;
    }
    get phase() {
      if (this.controller) return "working";
      if (!this.items.length) return "empty";
      if (this.items.some((i) => i.status === "loading")) return "loading";
      if (this.items.some((i) => i.status === "done") && !this.items.some((i) => i.status === "ready")) return "done";
      return "ready";
    }
    get valid() { return this.items.filter((i) => i.status !== "error"); }
    get errors() { return this.items.filter((i) => i.status === "error"); }
    get done() { return this.items.filter((i) => i.status === "done"); }
    get totals() {
      const before = this.done.reduce((s, i) => s + i.size, 0);
      const after = this.done.reduce((s, i) => s + i.out.size, 0);
      return { before, after, count: this.done.length };
    }
    /** Can the results be exported? Only when every valid file is processed. */
    get canExport() { return this.phase === "done" && this.done.length > 0; }

    add(files) {
      const fresh = U.intake(files, () => { this.emit(); this.scheduleEstimate(); });
      this.items.push(...fresh);
      this.saved = false;
      this.emit();
    }
    async addSamples() { this.add(await U.sampleFiles()); }
    remove(id) { this.items = this.items.filter((i) => i.id !== id); this.emit(); this.scheduleEstimate(); }
    /** Returns "confirm" when unsaved results would be lost; call clear(true) after the user agrees. */
    clear(force = false) {
      if (!force && this.done.length && !this.saved) return "confirm";
      this.items = []; this.estimateResult = null; this.saved = false; this.emit();
      return "cleared";
    }
    setOpt(key, value) {
      this.opts = { ...this.opts, [key]: value };
      // changing options makes finished results stale: they must be redone before export
      for (const i of this.items) if (i.status === "done") { i.status = "ready"; i.out = null; i.progress = 0; }
      this.emit();
      this.scheduleEstimate();
    }
    scheduleEstimate() {
      clearTimeout(this._estTimer);
      if (!this.valid.some((i) => i.status === "ready" || i.status === "done")) { this.estimateResult = null; return; }
      this.estimating = true; this.emit();
      this._estTimer = setTimeout(async () => {
        const r = await U.estimate(this.items, this.opts);
        this.estimateResult = r; this.estimating = false; this.emit();
      }, 220);
    }
    async run() {
      if (this.controller) return;
      this.controller = new AbortController();
      this.lastError = null; this.emit();
      try {
        await U.compressAll(this.items, this.opts, { onItem: () => this.emit(), signal: this.controller.signal });
      } catch (e) {
        this.lastError = "Compression stopped: " + e.message;
      } finally {
        this.controller = null; this.emit();
      }
    }
    cancel() { this.controller?.abort(); }
    async saveAll() { this.saved = true; this.emit(); for (const i of this.done) await U.save(i.out.blob, i.out.name); }
    async saveZip() {
      const blob = await U.zip(this.done.map((i) => ({ name: i.out.name, blob: i.out.blob })));
      this.saved = true; this.emit(); await U.save(blob, "compressed-" + this.done.length + "-images.zip");
      return blob;
    }
    /** Hand the outputs to the next tool. */
    outputs() { this.saved = true; this.emit(); return this.done.map((i) => ({ name: i.out.name, blob: i.out.blob, size: i.out.size, thumb: i.thumb, width: i.out.width, height: i.out.height })); }
  }

  class PdfSession extends Emitter {
    constructor(inputs) {
      super();
      this.items = inputs.map((x, k) => ({ ...x, key: k }));
      this.pages = "a4";
      this.status = "ready"; // ready | working | done | error
      this.pdf = null; this.page = 0; this.error = null; this.controller = null;
    }
    move(key, dir) {
      const i = this.items.findIndex((x) => x.key === key); const j = i + dir;
      if (j < 0 || j >= this.items.length) return;
      [this.items[i], this.items[j]] = [this.items[j], this.items[i]];
      this.reset();
    }
    remove(key) { this.items = this.items.filter((x) => x.key !== key); this.reset(); }
    add(inputs) { let k = this.items.reduce((m, x) => Math.max(m, x.key), -1); this.items.push(...inputs.map((x) => ({ ...x, key: ++k }))); this.reset(); }
    setPages(p) { this.pages = p; this.reset(); }
    reset() { this.pdf = null; this.status = "ready"; this.page = 0; this.emit(); }
    async run() {
      this.status = "working"; this.page = 0; this.error = null; this.controller = new AbortController(); this.emit();
      try {
        this.pdf = await U.imagesToPdf(this.items.map((x) => x.blob), { pages: this.pages, signal: this.controller.signal, onPage: (n) => { this.page = n; this.emit(); } });
        this.status = this.pdf ? "done" : "ready";
      } catch (e) { this.status = "error"; this.error = e.message; }
      this.controller = null; this.emit();
    }
    cancel() { this.controller?.abort(); }
    save() { U.save(this.pdf, "photos-" + this.items.length + "-pages.pdf"); }
  }

  /** Small helpers every prototype uses. */
  const h = (tag, attrs = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (k === "class") el.className = v;
      else if (k === "html") el.innerHTML = v;
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : String(kid));
    return el;
  };
  /** Keyboard list navigation for palettes: returns a handler for keydown. */
  const listKeys = (getCount, getIndex, setIndex, onEnter) => (e) => {
    const n = getCount(); if (!n) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setIndex((getIndex() + 1) % n); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setIndex((getIndex() - 1 + n) % n); }
    else if (e.key === "Enter") { e.preventDefault(); onEnter(getIndex()); }
  };
  /** Icons: 1.5px outline, 16px, one set (drawn for this product). */
  const ICON = {
    search: '<path d="M10.5 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15Zm5.3-2.2L21 21"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m3 16 5-5 4 4 3-3 6 6"/><circle cx="15.5" cy="8.5" r="1.5"/>',
    pdf: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 13h6M9 17h6"/>',
    data: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 4v16"/>',
    code: '<path d="m9 8-4 4 4 4M15 8l4 4-4 4"/>',
    text: '<path d="M4 6h16M4 12h10M4 18h13"/>',
    file: '<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5"/>',
    calc: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h2M12 12h2M8 16h2M12 16h2M16 12v4"/>',
    media: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    home: '<path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z"/>',
    grid: '<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>',
    folder: '<path d="M3 6h7l2 2h9v11H3z"/>',
    flow: '<circle cx="6" cy="6" r="2"/><circle cx="18" cy="18" r="2"/><path d="M8 6h6a4 4 0 0 1 4 4v6"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    check: '<path d="m5 12 5 5 9-10"/>',
    alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17v.5"/>',
    send: '<path d="M4 12h13M13 6l6 6-6 6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    back: '<path d="M15 6l-6 6 6 6"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    zip: '<path d="M6 3h12v18H6z"/><path d="M12 3v2M12 7v2M12 11v2M11 15h2v3h-2z"/>',
    save: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    device: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>',
    heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/>',
    money: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/>',
    house: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/>',
    pin: '<path d="M12 21s-6-5.6-6-11a6 6 0 0 1 12 0c0 5.4-6 11-6 11z"/><circle cx="12" cy="10" r="2"/>',
    chev: '<path d="m9 6 6 6-6 6"/>',
    moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  };
  const icon = (name, size = 16) => {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("width", size); s.setAttribute("height", size);
    s.setAttribute("fill", "none"); s.setAttribute("stroke", "currentColor"); s.setAttribute("stroke-width", "1.5");
    s.setAttribute("stroke-linecap", "round"); s.setAttribute("stroke-linejoin", "round"); s.setAttribute("aria-hidden", "true");
    s.innerHTML = ICON[name] ?? ICON.file;
    return s;
  };
  const CAT_ICON = { Images: "image", PDF: "pdf", Data: "data", Developer: "code", "Text & writing": "text", Design: "grid", Files: "folder", Utilities: "calc", Finance: "money", Business: "file", Social: "send", Security: "lock", Media: "media", Health: "heart", Student: "book", Math: "calc", Productivity: "check", "Home & DIY": "house", Kitchen: "clock", Travel: "pin", Device: "device" };

  /** Re-render without losing keyboard focus: refocus the control with the same id, label or text. */
  const keyOf = (el) => el && (el.id || el.getAttribute("aria-label") || el.textContent.trim().slice(0, 40));
  const keepFocus = (root, fn) => {
    const a = document.activeElement;
    const had = a && root.contains(a) && a !== root ? keyOf(a) : null;
    fn();
    if (!had) return;
    const next = [...root.querySelectorAll("button,input,select,[tabindex]")].find((el) => keyOf(el) === had && !el.disabled);
    next?.focus({ preventScroll: true });
  };

  window.UTKFlow = { CompressorSession, PdfSession, h, icon, CAT_ICON, listKeys, keepFocus };
})();
