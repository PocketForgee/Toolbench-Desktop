// The 4 online tools call out only when tapped; these keep their failures plain.
import { ToolError } from "../../core/types";

/** fetch that turns being offline, a timeout or a refusal into a plain message. */
export async function net(url: string, init: RequestInit & { what: string }): Promise<Response> {
  let r: Response;
  try {
    r = await fetch(url, init);
  } catch (e) {
    if ((e as Error)?.name === "AbortError") throw e;
    throw new ToolError(`Couldn't reach ${init.what}. Check your internet connection.`);
  }
  if (!r.ok) throw new ToolError(`${init.what} answered ${r.status}. Try again in a minute.`);
  return r;
}

export const isAndroid = () => "__TAURI_INTERNALS__" in globalThis && /Android/i.test(navigator.userAgent);
