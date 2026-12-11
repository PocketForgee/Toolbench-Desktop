import { codeTool } from "../_lib/jsontypes";

export default codeTool({
  id: "json-to-kotlin-data-class",
  name: "JSON to Kotlin Data Class",
  lang: "kotlin",
  keywords: ["json", "kotlin", "data class", "kotlinx serialization", "android", "types", "generate"],
  about: "Kotlin data classes for kotlinx.serialization from a JSON sample.",
  sample: [
    "data class Root(",
    '    @SerialName("user_name") val userName: String,',
    "    val qty: Long? = null,",
    "    val orders: List<Order>,",
  ],
});
