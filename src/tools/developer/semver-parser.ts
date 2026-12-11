import type { Stat, ToolDef } from "../../core/types";
import { bump, format, parse } from "../_lib/semver";

const def: ToolDef<string, Stat[]> = {
  id: "semver-parser",
  name: "SemVer Parser",
  category: "Developer",
  template: "text",
  keywords: ["semver", "semantic version", "version number", "parse version", "prerelease", "npm version"],
  io: { in: "text", out: "none" },
  platforms: ["windows", "android"],
  about: "Splits a semantic version (2.1.0-beta.3+build.7) into its parts and shows what npm version would bump it to.",
  async run(text) {
    if (!text.trim()) return [];
    const v = parse(text.trim().split(/\s+/)[0]!);
    return [
      { label: "Major", value: String(v.major) },
      { label: "Minor", value: String(v.minor) },
      { label: "Patch", value: String(v.patch) },
      { label: "Pre-release", value: v.pre.length ? v.pre.join(".") : "none (a release)" },
      { label: "Build", value: v.build.length ? v.build.join(".") : "none" },
      {
        label: "Stable API",
        value: v.major === 0 ? "No: 0.x may break on any minor" : v.pre.length ? "Not yet: pre-release" : "Yes",
      },
      { label: "Next patch", value: format(bump(v, "patch")) },
      { label: "Next minor", value: format(bump(v, "minor")) },
      { label: "Next major", value: format(bump(v, "major")) },
      { label: "Next pre-release", value: format(bump(v, "prerelease")) },
    ];
  },
  examples: [
    {
      name: "a beta",
      input: "v2.1.0-beta.3+build.7",
      expect: (o) =>
        o[0]!.value === "2" &&
        o[3]!.value === "beta.3" &&
        o[4]!.value === "build.7" &&
        o[6]!.value === "2.1.0" &&
        o[7]!.value === "2.1.0" &&
        o[8]!.value === "3.0.0" &&
        o[9]!.value === "2.1.0-beta.4",
    },
    {
      name: "edge: a release",
      input: "1.4.9",
      expect: (o) => o[6]!.value === "1.4.10" && o[9]!.value === "1.4.10-0" && o[5]!.value === "Yes",
    },
    { name: "invalid: leading zero", input: "1.02.3", error: "isn't a semantic version" },
  ],
};
export default def;
