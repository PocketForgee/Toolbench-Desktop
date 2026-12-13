// The playgrounds' page: the user's HTML, CSS and JS in one document, with a small script that sends console output
// and errors to the app by postMessage (the frame has no other way out).
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { inTauri } from "../../core/ipc";

export type Code = { html: string; css: string; js: string };

const SHIM = `<script>(function(){var send=function(t,a){try{parent.postMessage({utk:1,t:t,a:Array.prototype.map.call(a,function(x){if(typeof x==="string")return x;if(x instanceof Error)return x.name+": "+x.message;try{return JSON.stringify(x)}catch(e){return String(x)}})},"*")}catch(e){}};["log","info","warn","error","debug"].forEach(function(k){var o=console[k];console[k]=function(){send(k,arguments);o.apply(console,arguments)}});addEventListener("error",function(e){send("error",[e.message+(e.lineno?" (line "+e.lineno+")":"")])});addEventListener("unhandledrejection",function(e){send("error",["Unhandled promise rejection: "+(e.reason&&e.reason.message||e.reason)])})})();</script>`;

/** One HTML document. `</script` inside the JS is split so it can't end the script element early. */
export function buildPage(c: Code) {
  const js = c.js.replace(/<\/script/gi, "<\\/script");
  const css = c.css.replace(/<\/style/gi, "<\\/style");
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style>${SHIM}</head><body>${c.html}${js.trim() ? `<script>${js}\n</script>` : ""}</body></html>`;
}

/** The address to load a page from: its own origin in the app, srcdoc in a browser during development. */
export async function pageSrc(html: string): Promise<{ src?: string; srcDoc?: string }> {
  if (!inTauri()) return { srcDoc: html };
  const token = await invoke<string>("sandbox_put", { html });
  return { src: convertFileSrc(token, "sandbox") };
}

export type LogLine = { t: string; text: string };

/** A console message from the frame, or null for anything else. */
export function readMessage(data: unknown): LogLine | null {
  if (!data || typeof data !== "object") return null;
  const d = data as { utk?: unknown; t?: unknown; a?: unknown };
  if (d.utk !== 1 || typeof d.t !== "string" || !Array.isArray(d.a)) return null;
  return { t: d.t, text: d.a.map(String).join(" ").slice(0, 5000) };
}
