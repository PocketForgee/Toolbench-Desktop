import { styleTool } from "../_lib/fancy";

export default styleTool({
  id: "small-caps-text",
  name: "Small Caps Text",
  keywords: ["small caps", "tiny capitals", "small capital letters", "smallcaps generator"],
  about:
    "Small capital letters (ꜱᴍᴀʟʟ ᴄᴀᴘꜱ) from Unicode. Capitals stay full size, as in printed small caps; x has no small form.",
  styles: ["smallCaps"],
  examples: [
    { name: "a heading", input: "Chapter one", expect: "Cʜᴀᴘᴛᴇʀ ᴏɴᴇ" },
    { name: "edge: q and x", input: "quiz box", expect: "ǫᴜɪᴢ ʙᴏx" },
    { name: "edge: digits stay", input: "no 5", expect: "ɴᴏ 5" },
  ],
});
