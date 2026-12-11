import type { ToolDef } from "../../core/types";

// Patterns follow github/gitignore, trimmed to what each stack actually produces.
const T: Record<string, [label: string, body: string]> = {
  node: [
    "Node.js",
    "node_modules/\nnpm-debug.log*\nyarn-debug.log*\nyarn-error.log*\npnpm-debug.log*\n.npm/\n.pnpm-store/\n.yarn/*\n!.yarn/releases\ndist/\nbuild/\ncoverage/\n.next/\n.nuxt/\n.svelte-kit/\n.vite/\n*.tsbuildinfo\n.eslintcache",
  ],
  python: [
    "Python",
    "__pycache__/\n*.py[cod]\n*.egg-info/\n.eggs/\nbuild/\ndist/\n.venv/\nvenv/\n.pytest_cache/\n.mypy_cache/\n.ruff_cache/\n.coverage\nhtmlcov/\n.ipynb_checkpoints/\n*.pyo",
  ],
  java: ["Java", "*.class\n*.jar\n*.war\n*.ear\nhs_err_pid*\ntarget/\nbuild/\n.gradle/\nout/"],
  android: [
    "Android",
    "*.apk\n*.aab\n*.ap_\n*.dex\n.gradle/\nbuild/\nlocal.properties\n.cxx/\n.externalNativeBuild/\ncaptures/\n*.keystore\n*.jks\ngoogle-services.json",
  ],
  kotlin: ["Kotlin", "*.class\n.kotlin/\nbuild/\n.gradle/\nout/"],
  rust: ["Rust", "target/\n**/*.rs.bk\n*.pdb"],
  go: ["Go", "*.exe\n*.exe~\n*.dll\n*.so\n*.dylib\n*.test\n*.out\nvendor/\ngo.work.sum"],
  dotnet: [".NET / C#", "bin/\nobj/\n*.user\n*.suo\n.vs/\n*.nupkg\nTestResults/\n*.rsuser"],
  cpp: [
    "C / C++",
    "*.o\n*.obj\n*.a\n*.lib\n*.so\n*.dll\n*.exe\n*.out\nbuild/\ncmake-build-*/\nCMakeFiles/\nCMakeCache.txt\ncompile_commands.json",
  ],
  swift: ["Swift / Xcode", "xcuserdata/\nDerivedData/\n*.xcscmblueprint\n.build/\n.swiftpm/\nPods/\n*.ipa\n*.dSYM.zip"],
  flutter: [
    "Flutter / Dart",
    ".dart_tool/\n.packages\n.flutter-plugins\n.flutter-plugins-dependencies\nbuild/\n.pub-cache/\n*.iml",
  ],
  unity: [
    "Unity",
    "[Ll]ibrary/\n[Tt]emp/\n[Oo]bj/\n[Bb]uild/\n[Bb]uilds/\n[Ll]ogs/\n[Uu]ser[Ss]ettings/\n*.csproj\n*.sln\n*.pidb\n*.apk\n*.unitypackage",
  ],
  ruby: [
    "Ruby / Rails",
    "*.gem\n.bundle/\nvendor/bundle/\nlog/*\ntmp/*\n!log/.keep\n!tmp/.keep\nstorage/*\npublic/assets/\ncoverage/",
  ],
  php: ["PHP / Laravel", "vendor/\nnode_modules/\n.phpunit.result.cache\nstorage/*.key\npublic/storage\npublic/hot"],
  terraform: [
    "Terraform",
    ".terraform/\n*.tfstate\n*.tfstate.*\ncrash.log\n*.tfvars\n.terraform.lock.hcl.bak\noverride.tf\noverride.tf.json",
  ],
  env: ["Secrets / .env", ".env\n.env.*\n!.env.example\n*.pem\n*.key\nsecrets.*"],
  macos: ["macOS", ".DS_Store\n.AppleDouble\n.LSOverride\n._*\n.Spotlight-V100\n.Trashes"],
  windows: ["Windows", "Thumbs.db\nehthumbs.db\nDesktop.ini\n$RECYCLE.BIN/\n*.lnk"],
  linux: ["Linux", "*~\n.fuse_hidden*\n.directory\n.Trash-*\n.nfs*"],
  vscode: [
    "VS Code",
    ".vscode/*\n!.vscode/settings.json\n!.vscode/tasks.json\n!.vscode/launch.json\n!.vscode/extensions.json\n*.code-workspace\n.history/",
  ],
  jetbrains: ["JetBrains IDEs", ".idea/\n*.iml\n*.iws\nout/"],
  vim: ["Vim / Emacs", "*.swp\n*.swo\n*~\n\\#*\\#\n.\\#*"],
};
const ALIAS: Record<string, string> = {
  js: "node",
  javascript: "node",
  typescript: "node",
  ts: "node",
  react: "node",
  vue: "node",
  nextjs: "node",
  next: "node",
  npm: "node",
  py: "python",
  django: "python",
  flask: "python",
  csharp: "dotnet",
  "c#": "dotnet",
  net: "dotnet",
  c: "cpp",
  "c++": "cpp",
  xcode: "swift",
  ios: "swift",
  dart: "flutter",
  rails: "ruby",
  laravel: "php",
  mac: "macos",
  osx: "macos",
  win: "windows",
  code: "vscode",
  idea: "jetbrains",
  intellij: "jetbrains",
  "android-studio": "android",
  emacs: "vim",
  secrets: "env",
  dotenv: "env",
};

const def: ToolDef<string, string> = {
  id: "gitignore-generator",
  name: "Gitignore Generator",
  category: "Developer",
  template: "text",
  keywords: [".gitignore", "gitignore template", "ignore node_modules", "git ignore file", "gitignore python"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "A .gitignore for your stack: type what you use (node, python, android, macos, vscode…) and get one file with each part labelled and repeats removed.",
  async run(text) {
    const asked = text
      .toLowerCase()
      .split(/[\s,+/]+/)
      .filter(Boolean);
    if (!asked.length)
      return `Type the stacks you use, for example: node macos vscode\n\nAvailable: ${Object.keys(T).join(", ")}`;
    const keys = [...new Set(asked.map((a) => ALIAS[a.replace(/^\./, "")] ?? a.replace(/^\./, "")))];
    const unknown = keys.filter((k) => !Object.hasOwn(T, k));
    const seen = new Set<string>();
    const parts = keys
      .filter((k) => Object.hasOwn(T, k))
      .map((k) => {
        const lines = T[k]![1].split("\n").filter((l) => !seen.has(l) && seen.add(l));
        return lines.length ? `# ${T[k]![0]}\n${lines.join("\n")}` : "";
      })
      .filter(Boolean);
    const note = unknown.length
      ? `\n\n# Not known here: ${unknown.join(", ")}. Available: ${Object.keys(T).join(", ")}`
      : "";
    return parts.join("\n\n") + note;
  },
  examples: [
    {
      name: "a web project",
      input: "typescript, macos",
      expect: (s) => s.startsWith("# Node.js\nnode_modules/") && s.includes("\n\n# macOS\n.DS_Store"),
    },
    {
      name: "edge: repeats removed across stacks",
      input: "java kotlin",
      expect: (s) => s.endsWith("# Kotlin\n.kotlin/"),
    },
    {
      name: "edge: unknown stack",
      input: "cobol",
      expect: (s) =>
        s.startsWith("\n\n# Not known here: cobol") ||
        s.startsWith("# Not known") ||
        s.includes("Not known here: cobol"),
    },
  ],
};
export default def;
