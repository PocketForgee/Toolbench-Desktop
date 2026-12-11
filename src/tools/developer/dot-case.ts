import { caseTool } from "../_lib/case";

export default caseTool({
  id: "dot-case",
  name: "dot.case",
  to: "dot",
  keywords: ["dot case", "dot.case", "config key", "property path", "namespace"],
  about: "Words or other cases to dot.case, for config keys and property paths.",
  examples: [
    { name: "from camelCase", input: "serverPortNumber", expect: "server.port.number" },
    { name: "edge: snake", input: "log_level_default", expect: "log.level.default" },
    { name: "edge: one word", input: "Hello", expect: "hello" },
  ],
});
