import { ToolError, type Stat, type ToolDef } from "../../core/types";

const KINDS: Record<string, string> = {
  blob: "File",
  tree: "Folder",
  issues: "Issue",
  pull: "Pull request",
  commit: "Commit",
  releases: "Release",
  actions: "Actions run",
  discussions: "Discussion",
  wiki: "Wiki page",
};

const def: ToolDef<string, Stat[]> = {
  id: "github-url-parser",
  name: "GitHub URL Parser",
  category: "Developer",
  template: "text",
  keywords: ["github url", "repo url", "clone url", "raw github", "github api url", "ssh clone"],
  io: { in: "text", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Reads any GitHub link (repo, file, folder, issue, PR, commit, raw file or clone address) and gives its owner, repo, branch and path with the clone, raw and API links.",
  async run(text) {
    const t = text.trim();
    if (!t) return [];
    let owner: string, repo: string, rest: string[];
    const ssh = /^(?:ssh:\/\/)?git@github\.com[:/]([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/.exec(t);
    const raw = /^(?:https?:\/\/)?raw\.githubusercontent\.com\/([\w.-]+)\/([\w.-]+)\/(.+)$/.exec(t);
    if (ssh) [owner, repo, rest] = [ssh[1]!, ssh[2]!, []];
    else if (raw)
      [owner, repo, rest] = [raw[1]!, raw[2]!, ["blob", ...raw[3]!.replace(/^refs\/heads\//, "").split("/")]];
    else {
      const m =
        /^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:\/([^?#]*))?(?:[?#].*)?$/.exec(t);
      if (!m) throw new ToolError("That isn't a GitHub repository link. Paste one like github.com/owner/repo.");
      [owner, repo, rest] = [m[1]!, m[2]!, (m[3] ?? "").split("/").filter(Boolean).map(decodeURIComponent)];
    }
    const [kind, ref, ...path] = rest;
    const out: Stat[] = [
      { label: "Owner", value: owner },
      { label: "Repository", value: repo },
      { label: "Points to", value: kind ? (KINDS[kind] ?? kind) : "Repository" },
    ];
    if ((kind === "blob" || kind === "tree") && ref) {
      out.push({ label: "Branch or tag", value: ref });
      if (path.length) out.push({ label: "Path", value: path.join("/") });
      if (kind === "blob")
        out.push({
          label: "Raw file",
          value: `https://raw.githubusercontent.com/${owner}/${repo}/${ref}/${path.map(encodeURIComponent).join("/")}`,
        });
    } else if ((kind === "issues" || kind === "pull") && ref) out.push({ label: "Number", value: `#${ref}` });
    else if (kind === "commit" && ref)
      out.push({ label: "Commit", value: ref }, { label: "Short", value: ref.slice(0, 7) });
    else if (kind === "releases" && ref === "tag" && path[0]) out.push({ label: "Tag", value: path[0] });
    out.push(
      { label: "Web", value: `https://github.com/${owner}/${repo}` },
      { label: "Clone (HTTPS)", value: `https://github.com/${owner}/${repo}.git` },
      { label: "Clone (SSH)", value: `git@github.com:${owner}/${repo}.git` },
      {
        label: "API",
        value: `https://api.github.com/repos/${owner}/${repo}${kind === "pull" ? `/pulls/${ref}` : kind === "issues" ? `/issues/${ref}` : kind === "commit" ? `/commits/${ref}` : ""}`,
      },
    );
    return out;
  },
  examples: [
    {
      name: "a file link",
      input: "https://github.com/tauri-apps/tauri/blob/dev/crates/tauri/src/lib.rs#L10",
      expect: (o) =>
        o[2]!.value === "File" &&
        o[3]!.value === "dev" &&
        o[4]!.value === "crates/tauri/src/lib.rs" &&
        o[5]!.value === "https://raw.githubusercontent.com/tauri-apps/tauri/dev/crates/tauri/src/lib.rs",
    },
    {
      name: "edge: SSH clone address",
      input: "git@github.com:owner/my.repo.git",
      expect: (o) => o[1]!.value === "my.repo" && o.at(-2)!.value === "git@github.com:owner/my.repo.git",
    },
    {
      name: "edge: a pull request",
      input: "github.com/a/b/pull/42/files",
      expect: (o) => o[3]!.value === "#42" && o.at(-1)!.value === "https://api.github.com/repos/a/b/pulls/42",
    },
    { name: "invalid: another site", input: "https://gitlab.com/a/b", error: "isn't a GitHub" },
  ],
};
export default def;
