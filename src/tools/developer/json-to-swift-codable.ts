import { codeTool } from "../_lib/jsontypes";

export default codeTool({
  id: "json-to-swift-codable",
  name: "JSON to Swift Codable",
  lang: "swift",
  keywords: ["json", "swift", "codable", "struct", "ios", "decodable", "generate"],
  about: "Swift Codable structs, with CodingKeys where names differ, from a JSON sample.",
  sample: [
    "struct Root: Codable {",
    "    let userName: String",
    '        case userName = "user_name"',
    "    let qty: Int?",
    "    let orders: [Order]",
  ],
});
