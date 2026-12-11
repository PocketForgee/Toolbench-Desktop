import type { ToolDef } from "../../core/types";

// The IANA HTTP status code registry, meanings in our own words. Source noted per code.
const CODES: [number, string, string, string][] = [
  [100, "Continue", "Send the request body; the headers were fine.", "RFC 9110"],
  [101, "Switching Protocols", "The server is changing protocol, for example to WebSocket.", "RFC 9110"],
  [102, "Processing", "Still working on it (WebDAV). Deprecated.", "RFC 2518"],
  [103, "Early Hints", "Headers to preload while the real answer is prepared.", "RFC 8297"],
  [200, "OK", "It worked; the answer is in the body.", "RFC 9110"],
  [201, "Created", "A new resource was made; Location says where.", "RFC 9110"],
  [202, "Accepted", "Taken in for processing, not finished yet.", "RFC 9110"],
  [203, "Non-Authoritative Information", "OK, but a proxy changed the answer.", "RFC 9110"],
  [204, "No Content", "It worked and there is nothing to send back.", "RFC 9110"],
  [205, "Reset Content", "It worked; clear the form or view.", "RFC 9110"],
  [206, "Partial Content", "Here is the byte range you asked for.", "RFC 9110"],
  [207, "Multi-Status", "Several results in one body (WebDAV).", "RFC 4918"],
  [208, "Already Reported", "Listed earlier in this answer (WebDAV).", "RFC 5842"],
  [226, "IM Used", "The answer is a delta applied to the current version.", "RFC 3229"],
  [300, "Multiple Choices", "There is more than one version to pick from.", "RFC 9110"],
  [301, "Moved Permanently", "It lives at a new address for good; update links.", "RFC 9110"],
  [302, "Found", "It is at another address for now.", "RFC 9110"],
  [303, "See Other", "Fetch the answer from another address with GET.", "RFC 9110"],
  [304, "Not Modified", "Your cached copy is still good.", "RFC 9110"],
  [305, "Use Proxy", "Deprecated; don't use.", "RFC 9110"],
  [307, "Temporary Redirect", "Another address for now; repeat the same method.", "RFC 9110"],
  [308, "Permanent Redirect", "A new address for good; repeat the same method.", "RFC 9110"],
  [400, "Bad Request", "The request is malformed.", "RFC 9110"],
  [401, "Unauthorized", "Sign in first: credentials are missing or wrong.", "RFC 9110"],
  [402, "Payment Required", "Reserved; some services use it for billing limits.", "RFC 9110"],
  [403, "Forbidden", "Understood, but you aren't allowed.", "RFC 9110"],
  [404, "Not Found", "There is nothing at this address.", "RFC 9110"],
  [405, "Method Not Allowed", "This address doesn't accept that method.", "RFC 9110"],
  [406, "Not Acceptable", "No version matches your Accept headers.", "RFC 9110"],
  [407, "Proxy Authentication Required", "Sign in to the proxy first.", "RFC 9110"],
  [408, "Request Timeout", "The request took too long to arrive.", "RFC 9110"],
  [409, "Conflict", "It clashes with the current state, such as an edit conflict.", "RFC 9110"],
  [410, "Gone", "It was here and was removed for good.", "RFC 9110"],
  [411, "Length Required", "Send a Content-Length header.", "RFC 9110"],
  [412, "Precondition Failed", "An If- header condition wasn't met.", "RFC 9110"],
  [413, "Content Too Large", "The body is bigger than the server takes.", "RFC 9110"],
  [414, "URI Too Long", "The address is longer than the server takes.", "RFC 9110"],
  [415, "Unsupported Media Type", "The server can't read this body format.", "RFC 9110"],
  [416, "Range Not Satisfiable", "The byte range is outside the file.", "RFC 9110"],
  [417, "Expectation Failed", "The Expect header can't be met.", "RFC 9110"],
  [418, "I'm a teapot", "A joke from 1998, kept reserved.", "RFC 9110"],
  [421, "Misdirected Request", "This server can't answer for that host.", "RFC 9110"],
  [422, "Unprocessable Content", "Well-formed, but the values are wrong.", "RFC 9110"],
  [423, "Locked", "The resource is locked (WebDAV).", "RFC 4918"],
  [424, "Failed Dependency", "An earlier step failed (WebDAV).", "RFC 4918"],
  [425, "Too Early", "Replaying this request could be unsafe.", "RFC 8470"],
  [426, "Upgrade Required", "Switch to the protocol in the Upgrade header.", "RFC 9110"],
  [428, "Precondition Required", "Send a conditional request, such as If-Match.", "RFC 6585"],
  [429, "Too Many Requests", "Slow down; Retry-After says when.", "RFC 6585"],
  [431, "Request Header Fields Too Large", "The headers are too big.", "RFC 6585"],
  [451, "Unavailable For Legal Reasons", "Blocked for a legal reason.", "RFC 7725"],
  [500, "Internal Server Error", "Something broke on the server.", "RFC 9110"],
  [501, "Not Implemented", "The server can't do this method at all.", "RFC 9110"],
  [502, "Bad Gateway", "A server behind this one sent a bad answer.", "RFC 9110"],
  [503, "Service Unavailable", "Overloaded or down for maintenance; try later.", "RFC 9110"],
  [504, "Gateway Timeout", "A server behind this one didn't answer in time.", "RFC 9110"],
  [505, "HTTP Version Not Supported", "The server won't speak this HTTP version.", "RFC 9110"],
  [506, "Variant Also Negotiates", "The server's content negotiation is misconfigured.", "RFC 2295"],
  [507, "Insufficient Storage", "No room to store this (WebDAV).", "RFC 4918"],
  [508, "Loop Detected", "An endless loop was found (WebDAV).", "RFC 5842"],
  [511, "Network Authentication Required", "Sign in to the network, as on hotel Wi-Fi.", "RFC 6585"],
];
const CLASS = ["", "Informational", "Success", "Redirection", "Client error", "Server error"];

const def: ToolDef<string, string> = {
  id: "http-status-codes",
  name: "HTTP Status Codes",
  category: "Developer",
  template: "text",
  keywords: ["http", "status code", "404", "500", "response code", "error code", "redirect"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Every HTTP status code and what it means. Type a code, a digit or a word to filter.",
  async run(text) {
    const q = text.trim().toLowerCase();
    const hit = CODES.filter(
      ([c, n, d]) =>
        !q || String(c).startsWith(q) || n.toLowerCase().includes(q) || (q.length > 2 && d.toLowerCase().includes(q)),
    );
    if (!hit.length) return `No status code matches “${text.trim()}”.`;
    const out: string[] = [];
    let cls = 0;
    for (const [c, n, d, src] of hit) {
      if (Math.floor(c / 100) !== cls) {
        cls = Math.floor(c / 100);
        out.push(`${out.length ? "\n" : ""}${cls}xx ${CLASS[cls]}`);
      }
      out.push(`${c} ${n}: ${d} (${src})`);
    }
    return out.join("\n");
  },
  examples: [
    {
      name: "a code",
      input: "404",
      expect: "4xx Client error\n404 Not Found: There is nothing at this address. (RFC 9110)",
    },
    {
      name: "edge: by word, across classes",
      input: "timeout",
      expect: (o) => o.includes("408 Request Timeout") && o.includes("504 Gateway Timeout"),
    },
    { name: "edge: unknown", input: "999", expect: "No status code matches “999”." },
  ],
};
export default def;
