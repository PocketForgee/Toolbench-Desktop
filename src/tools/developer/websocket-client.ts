import type { ToolDef } from "../../core/types";

// A studio: the screen is src/studios/WebSocketClient.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "websocket-client",
  name: "WebSocket Client",
  category: "Developer",
  template: "studio",
  online: true,
  studio: () => import("../../studios/WebSocketClient"),
  keywords: ["websocket tester", "ws client", "wss test", "socket debugger", "websocket online", "test websocket"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Connects to a WebSocket server, sends messages and logs what comes back, with times. Needs internet; it connects only to the address you type, when you tap Connect.",
  run: async () => null,
  examples: [
    { name: "wss://echo.websocket.org echoes a sent message back into the log", input: null },
    { name: "edge: a binary frame is logged with its size", input: null },
    { name: "invalid: an https:// address asks for ws:// or wss://", input: null },
  ],
};
export default def;
