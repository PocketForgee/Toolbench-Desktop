import { requestTool, toAxios } from "../_lib/http";

export default requestTool({
  id: "axios-code-generator",
  name: "Axios Code Generator",
  keywords: ["axios", "axios post", "axios headers", "javascript http client", "react api call", "node request"],
  about: "Writes the axios call for a request, with the JSON body as a plain object that axios sends as JSON.",
  emit: toAxios,
  examples: [
    {
      name: "a JSON POST",
      input: null,
      expect: (o) =>
        o.startsWith('import axios from "axios";\n\nconst res = await axios({\n  method: "post",') &&
        o.includes('data: {\n    "name": "pen",\n    "qty": 2\n  },'),
    },
    {
      name: "edge: a plain text body stays a string",
      input: null,
      opts: { method: "PUT", headers: "Content-Type: text/plain", body: "hello" },
      expect: (o) => o.includes('method: "put"') && o.includes('data: "hello"'),
    },
    { name: "invalid: no URL", input: null, opts: { url: "  " }, error: "Enter the URL" },
  ],
});
