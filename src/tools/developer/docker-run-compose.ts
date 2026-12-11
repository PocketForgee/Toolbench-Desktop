import { ToolError, type ToolDef } from "../../core/types";
import { shellWords, shQuote } from "../_lib/shell";

type Opt = { mode: "auto" | "to-compose" | "to-run" };
type Svc = Record<string, unknown>;

// docker run flag → compose key. "list" keys collect repeats.
const VALUE: Record<string, [key: string, list: boolean]> = {
  p: ["ports", true],
  publish: ["ports", true],
  v: ["volumes", true],
  volume: ["volumes", true],
  e: ["environment", true],
  env: ["environment", true],
  "env-file": ["env_file", true],
  name: ["container_name", false],
  restart: ["restart", false],
  network: ["networks", true],
  net: ["networks", true],
  w: ["working_dir", false],
  workdir: ["working_dir", false],
  u: ["user", false],
  user: ["user", false],
  entrypoint: ["entrypoint", false],
  h: ["hostname", false],
  hostname: ["hostname", false],
  l: ["labels", true],
  label: ["labels", true],
  "cap-add": ["cap_add", true],
  "cap-drop": ["cap_drop", true],
  "add-host": ["extra_hosts", true],
  dns: ["dns", true],
  m: ["mem_limit", false],
  memory: ["mem_limit", false],
  cpus: ["cpus", false],
  device: ["devices", true],
  expose: ["expose", true],
  "shm-size": ["shm_size", false],
  platform: ["platform", false],
  tmpfs: ["tmpfs", true],
  "log-driver": ["logging.driver", false],
};
const BOOL: Record<string, string | null> = {
  i: "stdin_open",
  interactive: "stdin_open",
  t: "tty",
  tty: "tty",
  privileged: "privileged",
  init: "init",
  "read-only": "read_only",
  d: null,
  detach: null,
  rm: null,
};

function runToCompose(cmd: string) {
  const w = shellWords(cmd.trim());
  let i = w[0] === "docker" ? 1 : 0;
  if (w[i] === "container") i++;
  if (w[i] !== "run") throw new ToolError("Paste a command that starts with docker run.");
  i++;
  const svc: Svc = {};
  const skipped: string[] = [];
  const set = (flag: string, v: string) => {
    const [key, list] = VALUE[flag]!;
    if (key === "logging.driver") svc.logging = { driver: v };
    else if (list) ((svc[key] ??= []) as string[]).push(v);
    else svc[key] = key === "cpus" ? Number(v) || v : v;
  };
  const bool = (flag: string) => {
    const key = BOOL[flag];
    if (key) svc[key] = true;
    else if (key === undefined) skipped.push(flag.length === 1 ? `-${flag}` : `--${flag}`);
  };
  for (; i < w.length; i++) {
    const a = w[i]!;
    if (a === "--") {
      i++;
      break;
    }
    if (a.startsWith("--")) {
      const eq = a.indexOf("=");
      const name = eq > 0 ? a.slice(2, eq) : a.slice(2);
      if (VALUE[name]) {
        const v = eq > 0 ? a.slice(eq + 1) : w[++i];
        if (v === undefined) throw new ToolError(`--${name} needs a value.`);
        set(name, v);
      } else if (eq > 0) skipped.push(a);
      else bool(name);
    } else if (a.startsWith("-") && a.length > 1) {
      for (let j = 1; j < a.length; j++) {
        const f = a[j]!;
        if (VALUE[f]) {
          const v = a.slice(j + 1) || w[++i];
          if (v === undefined) throw new ToolError(`-${f} needs a value.`);
          set(f, v);
          break;
        }
        bool(f);
      }
    } else break;
  }
  const image = w[i];
  if (!image) throw new ToolError("There's no image in this command.");
  const command = w.slice(i + 1);
  if (svc.entrypoint) svc.entrypoint = shellWords(svc.entrypoint as string);
  const name = (typeof svc.container_name === "string" ? svc.container_name : image.split("/").pop()!.split(/[:@]/)[0]!)
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "-");
  const ordered: Svc = { image, ...svc };
  if (command.length) ordered.command = command;
  return { name: name || "app", svc: ordered, skipped };
}

const list = (v: unknown): string[] =>
  Array.isArray(v)
    ? v.map(String)
    : v && typeof v === "object"
      ? Object.entries(v).map(([k, x]) => (x === null || x === undefined ? k : `${k}=${x}`))
      : v === undefined
        ? []
        : [String(v)];
const words = (v: unknown) => (Array.isArray(v) ? v.map(String) : typeof v === "string" ? shellWords(v) : []);

function composeToRun(name: string, s: Svc): string {
  if (typeof s.image !== "string")
    return `# ${name}: built from source (build:), so there's no image to run. Build it and tag it first.`;
  const p: string[] = ["docker run -d"];
  const add = (flag: string, v: unknown) => {
    for (const x of list(v)) p.push(`${flag} ${shQuote(x)}`);
  };
  p.push(`--name ${shQuote(typeof s.container_name === "string" ? s.container_name : name)}`);
  add("-p", s.ports);
  add("-v", s.volumes);
  add("-e", s.environment);
  add("--env-file", s.env_file);
  add("--restart", s.restart);
  add(
    "--network",
    Array.isArray(s.networks)
      ? s.networks
      : s.networks && typeof s.networks === "object"
        ? Object.keys(s.networks)
        : undefined,
  );
  add("-w", s.working_dir);
  add("-u", s.user);
  add("-h", s.hostname);
  add("-l", s.labels);
  add("--cap-add", s.cap_add);
  add("--cap-drop", s.cap_drop);
  add("--add-host", s.extra_hosts);
  add("--dns", s.dns);
  add("-m", s.mem_limit);
  add("--cpus", s.cpus);
  add("--device", s.devices);
  add("--expose", s.expose);
  add("--shm-size", s.shm_size);
  add("--platform", s.platform);
  if (s.stdin_open === true) p.push("-i");
  if (s.tty === true) p.push("-t");
  if (s.privileged === true) p.push("--privileged");
  if (s.init === true) p.push("--init");
  if (s.read_only === true) p.push("--read-only");
  const ep = words(s.entrypoint);
  if (ep.length) p.push(`--entrypoint ${shQuote(ep[0]!)}`);
  p.push(shQuote(s.image));
  const cmd = [...ep.slice(1), ...words(s.command)];
  if (cmd.length) p.push(cmd.map(shQuote).join(" "));
  return p.join(" \\\n  ");
}

const def: ToolDef<string, string, Opt> = {
  id: "docker-run-compose",
  name: "Docker Run ↔ Compose",
  category: "Developer",
  template: "converter",
  keywords: ["docker", "docker run", "docker compose", "compose.yaml", "container", "convert"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Turns a docker run command into a Compose service, and Compose services into docker run commands.",
  options: {
    defaults: { mode: "auto" },
    fields: [
      {
        key: "mode",
        label: "Direction",
        type: "segmented",
        choices: [
          ["auto", "Auto"],
          ["to-compose", "run → Compose"],
          ["to-run", "Compose → run"],
        ],
      },
    ],
  },
  async run(text, o) {
    const s = text.trim();
    if (!s) return "";
    const yaml = await import("yaml");
    const toCompose = o.mode === "to-compose" || (o.mode !== "to-run" && /^(docker\s+(container\s+)?)?run\b/.test(s));
    if (toCompose) {
      const { name, svc, skipped } = runToCompose(s);
      const out = yaml.stringify({ services: { [name]: svc } }, { lineWidth: 0 }).trimEnd();
      return skipped.length ? `${out}\n# Not carried over: ${skipped.join(" ")}` : out;
    }
    let doc: unknown;
    try {
      doc = yaml.parse(s);
    } catch (e) {
      throw new ToolError(`Not valid YAML: ${(e as Error).message.split("\n")[0]}`);
    }
    const services = doc && typeof doc === "object" ? (doc as { services?: unknown }).services : undefined;
    if (!services || typeof services !== "object" || Array.isArray(services))
      throw new ToolError("Give a docker run command, or Compose YAML with a services: section.");
    return Object.entries(services as Record<string, Svc>)
      .map(([n, svc]) => composeToRun(n, svc && typeof svc === "object" ? svc : {}))
      .join("\n\n");
  },
  examples: [
    {
      name: "run to Compose",
      input:
        "docker run -d --name web -p 8080:80 -v ./site:/usr/share/nginx/html:ro -e TZ=UTC --restart unless-stopped nginx:1.27",
      expect:
        "services:\n  web:\n    image: nginx:1.27\n    container_name: web\n    ports:\n      - 8080:80\n    volumes:\n      - ./site:/usr/share/nginx/html:ro\n    environment:\n      - TZ=UTC\n    restart: unless-stopped",
    },
    {
      name: "edge: Compose to run, map environment and a command",
      input:
        'services:\n  db:\n    image: postgres:17\n    environment:\n      POSTGRES_PASSWORD: "s3cret"\n    ports: ["5432:5432"]\n    command: postgres -c "max_connections=200"',
      expect:
        "docker run -d \\\n  --name db \\\n  -p 5432:5432 \\\n  -e POSTGRES_PASSWORD=s3cret \\\n  postgres:17 \\\n  postgres -c max_connections=200",
    },
    {
      name: "edge: joined flags and an unknown one",
      input: "docker run -it --rm --gpus=all ubuntu bash",
      expect: (o) =>
        o.includes("stdin_open: true") &&
        o.includes("tty: true") &&
        o.includes("command:\n      - bash") &&
        o.includes("# Not carried over: --gpus=all"),
    },
    { name: "invalid: not docker", input: "podman ps", error: "docker run" },
  ],
};
export default def;
