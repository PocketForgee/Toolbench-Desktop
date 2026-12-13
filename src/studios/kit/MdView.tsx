// Markdown drawn in a sandboxed frame: no script, and nothing from the network (the app stays offline).
import { useEffect, useState } from "react";
import { mdToHtml } from "../../tools/text/markdown-to-html";
import { CSS } from "../../tools/text/markdown-preview";

const CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:">`;

export function MdView({ md, minHeight = 320 }: { md: string; minHeight?: number | string }) {
  const [html, setHtml] = useState("");
  useEffect(() => {
    let live = true;
    void mdToHtml(md).then((h) => live && setHtml(h));
    return () => {
      live = false;
    };
  }, [md]);
  return (
    <iframe
      sandbox=""
      title="Preview"
      srcDoc={`<!DOCTYPE html><meta charset="utf-8">${CSP}<style>${CSS(false)}</style>${html}`}
      style={{ width: "100%", minHeight, border: 0, borderRadius: 12, background: "#fff" }}
    />
  );
}
