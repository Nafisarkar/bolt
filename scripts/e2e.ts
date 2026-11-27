/**
 * End-to-end verification for bolt.
 *
 *   bun run e2e            # full matrix (defaults + all add-ons + minimal)
 *   bun run e2e --quick    # defaults only, no runtime smoke tests
 *
 * Scaffolds every template into a temp directory with Bun as package manager,
 * then runs Biome, tsc, Vitest, production builds, Dev-time smoke requests and
 * a set of CLI/behaviour assertions.
 */
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { loadTemplates } from "../src/registry.ts";
import type { Template } from "../src/types.ts";
import { validateMarkdown } from "./check-readme.ts";

const ROOT = resolve(import.meta.dir, "..");
const CLI = join(ROOT, "dist", "index.js");
const QUICK = process.argv.includes("--quick");
const ONLY = process.argv.includes("--only")
  ? process.argv[process.argv.indexOf("--only") + 1]
  : undefined;
const IS_WINDOWS = process.platform === "win32";

interface Result {
  ok: boolean;
  detail?: string;
  /** Path kept for debugging when a case fails. */
  keep?: string;
}

const results: { group: string; name: string; result: Result }[] = [];
let failures = 0;

function record(group: string, name: string, result: Result): void {
  results.push({ group, name, result });
  if (!result.ok) failures += 1;
  const icon = result.ok ? "ok  " : "FAIL";
  console.log(`  ${icon} ${name}${result.ok ? "" : ` — ${result.detail ?? ""}`}`);
}

async function check(
  group: string,
  name: string,
  fn: () => Promise<Result | undefined>,
): Promise<void> {
  try {
    const result = (await fn()) ?? { ok: true };
    record(group, name, result);
  } catch (error) {
    record(group, name, {
      ok: false,
      detail: error instanceof Error ? error.message : String(error),
    });
  }
}

interface RunResult {
  code: number;
  output: string;
}

async function run(
  command: string[],
  cwd: string,
  options: { env?: Record<string, string>; timeout?: number; allowFailure?: boolean } = {},
): Promise<RunResult> {
  const proc = Bun.spawn(command, {
    cwd,
    env: { ...process.env, NO_COLOR: "1", ...options.env },
    stdout: "pipe",
    stderr: "pipe",
  });
  const timeout = options.timeout ?? 240_000;
  const timer = setTimeout(() => proc.kill(), timeout);
  const [stdout, stderr] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
  ]);
  const code = await proc.exited;
  clearTimeout(timer);
  const output = `${stdout}${stderr}`;
  if (code !== 0 && !options.allowFailure) {
    const tail = output.trim().split("\n").slice(-8).join("\n");
    throw new Error(`${command.join(" ")} exited ${code}\n${tail}`);
  }
  return { code, output };
}

function expectTrue(value: boolean, message: string): void {
  if (!value) throw new Error(message);
}

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

async function freePort(): Promise<number> {
  return new Promise((resolvePort, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => {
        if (address && typeof address === "object") resolvePort(address.port);
        else reject(new Error("no port"));
      });
    });
  });
}

function killTree(pid: number): void {
  if (IS_WINDOWS) {
    Bun.spawnSync(["taskkill", "/pid", String(pid), "/T", "/F"], {
      stdout: "ignore",
      stderr: "ignore",
    });
  } else {
    try {
      process.kill(-pid, "SIGKILL");
    } catch {
      // already gone
    }
  }
}

async function waitForHttp(url: string, timeoutMs = 60_000): Promise<Response> {
  const deadline = Date.now() + timeoutMs;
  let lastError = "timeout";
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.status < 500) return response;
      lastError = `status ${response.status}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await Bun.sleep(500);
  }
  throw new Error(`GET ${url} failed: ${lastError}`);
}

async function startServer(
  command: string[],
  cwd: string,
  env: Record<string, string>,
): Promise<{ pid: number; stop: () => void; output: () => string }> {
  const proc = Bun.spawn(command, {
    cwd,
    env: { ...process.env, NO_COLOR: "1", ...env },
    stdout: "pipe",
    stderr: "pipe",
    // Own process group on POSIX so children can be killed together.
    detached: !IS_WINDOWS,
  });
  const chunks: string[] = [];
  void (async () => {
    for await (const chunk of proc.stdout) chunks.push(new TextDecoder().decode(chunk));
  })();
  void (async () => {
    for await (const chunk of proc.stderr) chunks.push(new TextDecoder().decode(chunk));
  })();
  return {
    pid: proc.pid,
    stop: () => {
      killTree(proc.pid);
      proc.kill();
    },
    output: () => chunks.join(""),
  };
}

async function listFiles(dir: string, skip: Set<string>): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (skip.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory())
      out.push(...(await listFiles(full, skip)).map((f) => join(entry.name, f)));
    else if (entry.isFile()) out.push(entry.name);
  }
  return out;
}

const SKIP_TREE = new Set(["node_modules", "dist", ".wrangler", "data", ".dry", "bun.lock"]);

/** No unrendered `@if` directives or `__TOKEN__` placeholders anywhere. */
async function assertRendered(dir: string): Promise<void> {
  const offenders: string[] = [];
  for (const file of await listFiles(dir, SKIP_TREE)) {
    const full = join(dir, file);
    if (file.endsWith(".db") || file.endsWith(".sqlite")) continue;
    const text = await readFile(full, "utf8").catch(() => "");
    if (/^\s*(?:\/\/|#|\/\*|--|<!--)?\s*@(?:if|if-not|else|endif)\b/m.test(text)) {
      offenders.push(`${file} (directive)`);
    }
    const tokens = text.match(/__[A-Z][A-Z_]+__/g);
    if (tokens) offenders.push(`${file} (${[...new Set(tokens)].join(", ")})`);
  }
  if (offenders.length > 0) throw new Error(`unrendered: ${offenders.slice(0, 5).join("; ")}`);
}

async function readPackage(dir: string): Promise<{
  name: string;
  scripts: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}> {
  return JSON.parse(await readFile(join(dir, "package.json"), "utf8"));
}

function expectedFiles(template: Template): string[] {
  const files = ["package.json", "tsconfig.json", "README.md", ".gitignore"];
  if (template.stack === "react") files.push("index.html", "src/main.tsx", "src/index.css");
  if (template.stack === "hono") files.push("src/app.ts", "src/index.ts");
  if (template.stack === "express") files.push("src/app.ts", "src/index.ts");
  if (template.stack === "cloudflare") files.push("wrangler.jsonc");
  return files;
}

async function verifyProject(
  template: Template,
  dir: string,
  features: string[],
  options: { install: boolean; smoke: boolean; port: number },
): Promise<void> {
  for (const file of expectedFiles(template)) {
    expectTrue(await exists(join(dir, file)), `missing ${file}`);
  }

  const pkg = await readPackage(dir);
  expectTrue(pkg.name === dir.split(/[\\/]/).pop(), `package name ${pkg.name}`);
  expectTrue(typeof pkg.scripts.typecheck === "string", "missing typecheck script");

  const deps = new Set(Object.keys(pkg.dependencies ?? {}));
  const devDeps = new Set(Object.keys(pkg.devDependencies ?? {}));
  for (const name of deps) expectTrue(!devDeps.has(name), `${name} in deps and devDeps`);

  const featureChecks: [string, string, "deps" | "devDeps"][] = [
    ["biome", "@biomejs/biome", "devDeps"],
    ["tailwind", "tailwindcss", "devDeps"],
    ["vitest", "vitest", "devDeps"],
    ["drizzle", "drizzle-orm", "deps"],
    ["tanstack-query", "@tanstack/react-query", "deps"],
    ["shadcn", "class-variance-authority", "deps"],
    ["zustand", "zustand", "deps"],
    ["jotai", "jotai", "deps"],
    ["tanstack-table", "@tanstack/react-table", "deps"],
    ["motion", "motion", "deps"],
    ["better-auth", "better-auth", "deps"],
    ["openapi", "@hono/zod-openapi", "deps"],
  ];
  for (const [feature, dependency, kind] of featureChecks) {
    const bucket = kind === "deps" ? deps : devDeps;
    const selected = features.includes(feature);
    expectTrue(
      bucket.has(dependency) === selected,
      `${dependency} ${selected ? "missing" : "unexpectedly present"}`,
    );
  }

  // `openapi` needs zod as well, so it is expected for either add-on.
  const zodExpected = features.includes("zod-validation") || features.includes("openapi");
  expectTrue(deps.has("zod") === zodExpected, `zod ${zodExpected ? "missing" : "present"}`);

  await assertRendered(dir);

  // A file whose whole body was conditional must not be written as 0 bytes.
  for (const file of await listFiles(dir, SKIP_TREE)) {
    if (!/\.test\.tsx?$/.test(file)) continue;
    expectTrue(
      (await stat(join(dir, file))).size > 0,
      `0-byte test file (vitest ${features.includes("vitest") ? "selected" : "not selected"}): ${file}`,
    );
  }

  // `.env.example` is generated exactly where the template ships `_env.example`,
  // and an empty render must not be written.
  const envPath = join(dir, ".env.example");
  const hasEnv = await exists(envPath);
  const hasEnvSource = await exists(join(template.dir, "_env.example"));
  if (hasEnv) {
    expectTrue((await readFile(envPath, "utf8")).trim().length > 0, "empty .env.example generated");
  }
  expectTrue(
    hasEnv === hasEnvSource,
    `.env.example ${hasEnv ? "unexpectedly present" : "missing"}`,
  );

  if (template.id === "hono-cloudflare") {
    // The scaffolded port comes from wrangler.jsonc, not a CLI flag.
    const wrangler = await readFile(join(dir, "wrangler.jsonc"), "utf8");
    const devBlock = /"dev"\s*:\s*\{([^}]*)\}/.exec(wrangler)?.[1] ?? "";
    expectTrue(
      new RegExp(`"port"\\s*:\\s*${options.port}\\b`).test(devBlock),
      `wrangler.jsonc dev.port missing the scaffolded port ${options.port}`,
    );
  }

  const readmeProblems = validateMarkdown(await readFile(join(dir, "README.md"), "utf8"));
  if (readmeProblems.length > 0) {
    const summary = readmeProblems.map((problem) => `line ${problem.line}: ${problem.message}`);
    throw new Error(`README:\n${summary.slice(0, 5).join("\n")}`);
  }
  expectTrue(
    (await exists(join(dir, "biome.json"))) === features.includes("biome"),
    "biome.json presence mismatch",
  );

  if (options.install) {
    expectTrue(await exists(join(dir, "node_modules")), "dependencies not installed");
    if (features.includes("biome")) {
      await run(["bun", "run", "check"], dir, { timeout: 120_000 });
    }
    await run(["bunx", "tsc", "--noEmit"], dir, { timeout: 180_000 });

    if (features.includes("vitest")) {
      const { output } = await run(["bun", "run", "test"], dir, { timeout: 180_000 });
      expectTrue(/Tests\s+\d+ passed/.test(output), "no tests reported as passed");
      expectTrue(!/no tests/i.test(output), "vitest ran no tests");
    }

    if (template.id === "hono-cloudflare") {
      await run(["bunx", "wrangler", "deploy", "--dry-run", "--outdir", ".dry"], dir, {
        timeout: 180_000,
      });
    } else {
      await run(["bun", "run", "build"], dir, { timeout: 180_000 });
      const built =
        template.id === "hono-react"
          ? join(dir, "dist", "client", "index.html")
          : template.stack === "react"
            ? join(dir, "dist", "index.html")
            : join(dir, "dist", "index.js");
      expectTrue(await exists(built), `missing build output ${relative(dir, built)}`);
    }
  }

  if (!options.smoke) return;

  const port = options.port;
  // Vite binds localhost (IPv6 on Windows); wrangler is pinned to 127.0.0.1 below.
  const host = template.id === "hono-cloudflare" ? "127.0.0.1" : "localhost";
  if (template.id === "hono-cloudflare") {
    if (features.includes("drizzle")) await prepareDatabase(dir);
    const server = await startServer(
      // The port comes from wrangler.jsonc ("dev.port"), not a CLI flag.
      ["bunx", "wrangler", "dev", "--ip", "127.0.0.1"],
      dir,
      {},
    );
    try {
      const health = await waitForHttp(`http://${host}:${port}/health`);
      expectTrue(health.status === 200, `wrangler /health ${health.status}`);
      await expectJson(health, { status: "ok" });
      if (features.includes("drizzle")) {
        const notes = await waitForHttp(`http://${host}:${port}/api/notes`);
        expectTrue(Array.isArray(JSON.parse(await notes.text())), "/api/notes not an array");
      }
      await checkApiExtras(`http://${host}:${port}`, features, template);
    } finally {
      server.stop();
    }
    return;
  }

  if (template.stack === "react") {
    if (template.id === "hono-react" && features.includes("drizzle")) await prepareDatabase(dir);
    const server = await startServer(["bun", "run", "dev"], dir, {});
    try {
      const page = await waitForHttp(`http://${host}:${port}/`);
      expectTrue(page.status === 200, `dev / returned ${page.status}`);
      expectTrue(/<div id="root">/.test(await page.text()), "dev / missing root element");
      if (template.id === "hono-react") {
        const health = await waitForHttp(`http://${host}:${port}/api/health`);
        await expectJson(health, { status: "ok", runtime: "cloudflare-workers" });
        if (features.includes("drizzle")) {
          const notes = await waitForHttp(`http://${host}:${port}/api/notes`);
          expectTrue(Array.isArray(JSON.parse(await notes.text())), "/api/notes not an array");
        }
        await checkApiExtras(`http://${host}:${port}`, features, template);
      }
    } finally {
      server.stop();
    }
    return;
  }

  if (features.includes("drizzle")) await prepareDatabase(dir);
  if (features.includes("better-auth")) await prepareAuth(dir);
  const server = await startServer(["bun", "run", "src/index.ts"], dir, {
    PORT: String(port),
  });
  try {
    const health = await waitForHttp(`http://${host}:${port}/health`);
    await expectJson(health, { status: "ok" });
    if (features.includes("drizzle")) {
      const notes = await waitForHttp(`http://${host}:${port}/api/notes`);
      expectTrue(Array.isArray(JSON.parse(await notes.text())), "/api/notes not an array");
    }
    await checkApiExtras(`http://${host}:${port}`, features, template);
  } finally {
    server.stop();
  }
}

async function prepareAuth(dir: string): Promise<void> {
  await run(["bun", "run", "auth:migrate"], dir, { timeout: 300_000 });
}

async function prepareDatabase(dir: string): Promise<void> {
  await run(["bun", "run", "db:generate"], dir, { timeout: 120_000 });
  await run(["bun", "run", "db:migrate"], dir, { timeout: 180_000 });
}

/** Checks the API add-ons that have runtime behaviour. */
async function checkApiExtras(base: string, features: string[], template: Template): Promise<void> {
  if (features.includes("zod-validation")) {
    const valid = await fetch(`${base}/api/validate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: "hello" }),
    });
    expectTrue(valid.status === 200, `POST /api/validate returned ${valid.status}`);
    await expectJson(valid, { valid: true });

    const invalid = await fetch(`${base}/api/validate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: "" }),
    });
    expectTrue(invalid.status === 400, `invalid body returned ${invalid.status}`);

    const malformed = await fetch(`${base}/api/validate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{bad",
    });
    expectTrue(
      malformed.status >= 400 && malformed.status < 500,
      `malformed JSON returned ${malformed.status}`,
    );
  }

  if (features.includes("openapi")) {
    const doc = await waitForHttp(`${base}/api/doc`);
    expectTrue(doc.status === 200, `/api/doc returned ${doc.status}`);
    const spec = (await doc.json()) as { openapi?: string };
    expectTrue(typeof spec.openapi === "string", "/api/doc is not an OpenAPI document");
  }

  if (features.includes("better-auth")) {
    const health = await waitForHttp(`${base}/api/auth/ok`);
    await expectJson(health, { ok: true });
  }

  if (features.includes("cors")) {
    const response = await fetch(`${base}/api/hello/probe`, {
      headers: { Origin: "https://example.com" },
    });
    expectTrue(
      response.headers.has("access-control-allow-origin"),
      "missing access-control-allow-origin header",
    );

    // Browsers preflight auth requests; the CORS layer must answer them.
    if (template.id === "express" && features.includes("better-auth")) {
      const preflight = await fetch(`${base}/api/auth/sign-in/email`, {
        method: "OPTIONS",
        headers: {
          Origin: "https://example.com",
          "Access-Control-Request-Method": "POST",
          "Access-Control-Request-Headers": "content-type",
        },
      });
      expectTrue(
        preflight.status >= 200 && preflight.status < 300,
        `auth CORS preflight returned ${preflight.status}`,
      );
      expectTrue(
        preflight.headers.has("access-control-allow-origin"),
        "auth preflight missing access-control-allow-origin header",
      );
    }
  }

  if (features.includes("rate-limit")) {
    // 60 requests/minute are allowed; after the budget above, request 61 is a 429.
    let last: Response | undefined;
    for (let i = 0; i < 61; i++) last = await fetch(`${base}/api/hello/rate-limit`);
    expectTrue(last !== undefined && last.status === 429, `request 61 returned ${last?.status}`);
    const contentType = last?.headers.get("content-type") ?? "";
    expectTrue(contentType.includes("application/json"), `429 content-type is ${contentType}`);
    const body = (await last?.json()) as { error?: string } | undefined;
    expectTrue(body?.error === "Too many requests", `429 body is ${JSON.stringify(body)}`);

    if (features.includes("better-auth")) {
      // Auth lives under the same /api limiter, so it must throttle too.
      let auth: Response | undefined;
      for (let i = 0; i < 80; i++) {
        auth = await fetch(`${base}/api/auth/sign-in/email`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email: "a@example.com", password: "password123" }),
        });
        if (auth.status === 429) break;
      }
      expectTrue(
        auth !== undefined && auth.status === 429,
        `auth requests returned ${auth?.status}`,
      );
      const authType = auth?.headers.get("content-type") ?? "";
      expectTrue(authType.includes("application/json"), `auth 429 content-type is ${authType}`);
    }
  }
}

async function expectJson(response: Response, expected: Record<string, unknown>): Promise<void> {
  const body = (await response.json()) as Record<string, unknown>;
  for (const [key, value] of Object.entries(expected)) {
    expectTrue(body[key] === value, `expected ${key}=${String(value)}, got ${String(body[key])}`);
  }
}

async function scaffold(
  target: string,
  templateId: string,
  features: string[] | null,
  workDir: string,
  extraArgs: string[] = [],
): Promise<string> {
  const args = [CLI, target, "-t", templateId, "--install", "--no-git"];
  if (features !== null) args.push("-f", features.length ? features.join(",") : "none");
  const { output } = await run(["bun", ...args, ...extraArgs], workDir);
  expectTrue(await exists(target), `scaffold did not create ${target}: ${output.slice(-300)}`);
  return target;
}

async function templateMatrix(templates: Template[], workDir: string): Promise<void> {
  for (const template of templates) {
    const allFeatures = template.features.map((feature) => feature.id);
    const cases: { name: string; features: string[] | null; smoke: boolean }[] = [
      { name: "defaults", features: null, smoke: !QUICK },
      { name: "all", features: allFeatures, smoke: !QUICK },
    ];
    if (!QUICK && (template.id === "react-tanstack" || template.id === "hono")) {
      cases.push({ name: "minimal", features: [], smoke: false });
    }

    for (const testCase of cases) {
      const label = `${template.id} · ${testCase.name}`;
      const features = testCase.features ?? template.defaultFeatures ?? [];
      const port = await freePort();
      const dir = join(workDir, `${template.id}-${testCase.name}`);
      await check("templates", label, async () => {
        try {
          const target = await scaffold(dir, template.id, testCase.features, workDir, [
            "--port",
            String(port),
          ]);
          await verifyProject(template, target, features, {
            install: true,
            smoke: testCase.smoke,
            port,
          });
          return { ok: true };
        } catch (error) {
          return {
            ok: false,
            detail: error instanceof Error ? error.message.split("\n")[0] : String(error),
            keep: dir,
          };
        }
      });
    }
  }
}

async function cliCases(workDir: string): Promise<void> {
  const templateDir = join(workDir, "cli");

  await check("cli", "dist binary serves --help / --version / list", async () => {
    const help = await run(["bun", CLI, "--help"], workDir);
    expectTrue(help.output.includes("Usage"), "help text missing usage");
    const version = await run(["bun", CLI, "--version"], workDir);
    expectTrue(/^\d+\.\d+\.\d+/.test(version.output.trim()), "version output unexpected");
    const list = await run(["bun", CLI, "list"], workDir);
    for (const id of ["react-vite", "react-router", "react-tanstack", "hono", "express"]) {
      expectTrue(list.output.includes(id), `list missing ${id}`);
    }
    expectTrue(list.output.includes("biome"), "list missing biome feature");
    return { ok: true };
  });

  await check("cli", "rejects bad input", async () => {
    const unknownTemplate = await run(["bun", CLI, join(templateDir, "a"), "-t", "nope"], workDir, {
      allowFailure: true,
    });
    expectTrue(/Unknown template/.test(unknownTemplate.output), "unknown template not reported");
    expectTrue(unknownTemplate.code !== 0, "unknown template exited 0");

    const unknownFeature = await run(
      ["bun", CLI, join(templateDir, "b"), "-t", "express", "-f", "tailwind"],
      workDir,
      { allowFailure: true },
    );
    expectTrue(/Unknown feature/.test(unknownFeature.output), "unknown feature not reported");

    const badFlag = await run(["bun", CLI, "--nope"], workDir, { allowFailure: true });
    expectTrue(/Unknown option/.test(badFlag.output), "unknown flag not reported");

    const badPort = await run(["bun", CLI, "--port", "abc"], workDir, { allowFailure: true });
    expectTrue(/Invalid port/.test(badPort.output), "bad port not reported");
    return { ok: true };
  });

  await check("cli", "target with spaces, nested path, port and name sanitising", async () => {
    const target = join(templateDir, "My Cool App", "deep", "app");
    await run(
      ["bun", CLI, target, "-t", "react-vite", "-f", "biome", "--port", "4321", "--no-git"],
      workDir,
    );
    const pkg = await readPackage(target);
    expectTrue(pkg.name === "app", `package name should be app, got ${pkg.name}`);
    expectTrue(await exists(join(target, "src", "main.tsx")), "src/main.tsx missing");
    const viteConfig = await readFile(join(target, "vite.config.ts"), "utf8");
    expectTrue(viteConfig.includes("4321"), "port not injected into vite config");
    const html = await readFile(join(target, "index.html"), "utf8");
    expectTrue(html.includes("App"), "title not derived from name");
    return { ok: true };
  });

  await check("cli", "existing directory needs --force and keeps files", async () => {
    const target = join(templateDir, "busy");
    await mkdir(target, { recursive: true });
    await writeFile(join(target, "keep.txt"), "keep");

    const refused = await run(["bun", CLI, target, "-t", "express", "--no-git"], workDir, {
      allowFailure: true,
    });
    expectTrue(/not empty/.test(refused.output), "non-empty dir not reported");

    await run(["bun", CLI, target, "-t", "express", "-f", "none", "--no-git", "--force"], workDir);
    expectTrue(await exists(join(target, "keep.txt")), "existing file removed");
    expectTrue(await exists(join(target, "package.json")), "scaffold missing");
    expectTrue(
      !(await exists(join(target, "biome.json"))),
      "biome.json should be absent with -f none",
    );
    return { ok: true };
  });

  await check("cli", "target '.' scaffolds into the working directory", async () => {
    const target = join(templateDir, "dot-target");
    await mkdir(target, { recursive: true });
    await run(["bun", CLI, ".", "-t", "hono", "-f", "none", "--no-git"], target);
    const pkg = await readPackage(target);
    expectTrue(pkg.name === "dot-target", `package name ${pkg.name}`);
    expectTrue(await exists(join(target, "src", "app.ts")), "src/app.ts missing");
    return { ok: true };
  });

  await check("cli", "git init creates a clean first commit", async () => {
    const target = join(templateDir, "git-app");
    const env = {
      GIT_AUTHOR_NAME: "bolt",
      GIT_AUTHOR_EMAIL: "bolt@example.com",
      GIT_COMMITTER_NAME: "bolt",
      GIT_COMMITTER_EMAIL: "bolt@example.com",
    };
    await run(
      ["bun", CLI, target, "-t", "hono", "-f", "vitest", "--install", "--git", "--no-open"],
      workDir,
      { env },
    );
    const log = await run(["git", "log", "--oneline"], target);
    expectTrue(log.output.trim().length > 0, "no commit created");
    const status = await run(["git", "status", "--porcelain"], target);
    expectTrue(status.output.trim() === "", `dirty working tree: ${status.output.trim()}`);
    expectTrue(await exists(join(target, ".gitignore")), ".gitignore missing");
    return { ok: true };
  });
}

function probeCommand(command: string): boolean {
  try {
    return (
      Bun.spawnSync([command, "--version"], { stdout: "ignore", stderr: "ignore" }).exitCode === 0
    );
  } catch {
    return false;
  }
}

async function installers(workDir: string): Promise<void> {
  for (const pm of ["npm", "pnpm", "yarn"] as const) {
    const probe = probeCommand(pm);
    if (!probe) {
      record("installers", `${pm} (not installed, skipped)`, { ok: true });
      continue;
    }
    await check("installers", `installs with ${pm}`, async () => {
      const target = join(workDir, `pm-${pm}`);
      const flags = pm === "yarn" ? ["--no-open"] : ["--no-open"];
      await run(
        [
          "bun",
          CLI,
          target,
          "-t",
          "hono",
          "-f",
          "biome",
          "--pm",
          pm,
          "--install",
          "--no-git",
          ...flags,
        ],
        workDir,
      );
      expectTrue(await exists(join(target, "node_modules")), "node_modules missing");
      const locks = ["package-lock.json", "pnpm-lock.yaml", "yarn.lock"];
      const found = await Promise.all(locks.map((file) => exists(join(target, file))));
      expectTrue(found.some(Boolean), "no lockfile created");
      return { ok: true };
    });
  }
}

/** Proves the generated tooling actually fails on broken code. */
async function negativeChecks(workDir: string): Promise<void> {
  const target = join(workDir, "negative");
  await check("tooling", "scaffold project for negative checks", async () => {
    await run(
      [
        "bun",
        CLI,
        target,
        "-t",
        "react-vite",
        "-f",
        "biome,tailwind,vitest",
        "--install",
        "--no-git",
      ],
      workDir,
    );
    return { ok: true };
  });

  const appFile = join(target, "src", "App.tsx");
  const original = await readFile(appFile, "utf8");

  await check("tooling", "biome catches lint + format problems", async () => {
    await writeFile(appFile, `${original}\nconst unused = 1;\nconst badly = {a:1,b:2}\n`);
    const lint = await run(["bun", "run", "check"], target, { allowFailure: true });
    expectTrue(lint.code !== 0, "biome check passed on broken code");
    await writeFile(appFile, original);
    const clean = await run(["bun", "run", "check"], target);
    expectTrue(clean.code === 0, "biome check failed after restore");
    return { ok: true };
  });

  await check("tooling", "tsc catches type errors", async () => {
    await writeFile(appFile, `${original}\nconst broken: number = "text";\n`);
    const tsc = await run(["bunx", "tsc", "--noEmit"], target, { allowFailure: true });
    expectTrue(tsc.code !== 0, "tsc passed on a type error");
    await writeFile(appFile, original);
    await run(["bunx", "tsc", "--noEmit"], target);
    return { ok: true };
  });

  await check("tooling", "vitest catches failing assertions", async () => {
    const testFile = join(target, "src", "App.test.tsx");
    const testSource = await readFile(testFile, "utf8");
    await writeFile(testFile, testSource.replace("toBeDefined()", 'toBe("not the heading")'));
    const test = await run(["bun", "run", "test"], target, { allowFailure: true });
    expectTrue(test.code !== 0, "vitest passed on a failing assertion");
    await writeFile(testFile, testSource);
    await run(["bun", "run", "test"], target);
    return { ok: true };
  });

  await check("tooling", "biome is the only formatter/linter wired in", async () => {
    const pkg = await readPackage(target);
    const deps = { ...pkg.dependencies, ...pkg.devDependencies };
    for (const banned of ["eslint", "prettier", "typescript-eslint"]) {
      expectTrue(!(banned in deps), `${banned} still present`);
    }
    expectTrue("@biomejs/biome" in deps, "biome missing");
    expectTrue(pkg.scripts.check?.startsWith("biome"), "check script not biome");
    return { ok: true };
  });
}

/**
 * A single add-on that is not in the matrix: `openapi` without `zod-validation`
 * (openapi brings zod itself). Everything static is checked before installing,
 * so a scaffold that needs no dependencies is still proven to be complete.
 */
async function openapiOnlyCase(templates: Template[], workDir: string): Promise<void> {
  const template = templates.find((entry) => entry.id === "hono");
  if (!template) return;
  const dir = join(workDir, "hono-openapi-only");
  const port = await freePort();

  await check("templates", "hono · openapi only", async () => {
    try {
      await run(
        [
          "bun",
          CLI,
          dir,
          "-t",
          "hono",
          "-f",
          "openapi",
          "--no-install",
          "--no-git",
          "--port",
          String(port),
        ],
        workDir,
      );
      await verifyProject(template, dir, ["openapi"], { install: false, smoke: false, port });
      expectTrue(
        !(await exists(join(dir, "node_modules"))),
        "node_modules created by --no-install",
      );

      // Biome is standalone: checking needs no project dependencies. The project
      // has no biome.json (that is the `biome` add-on), so the feature config is
      // used explicitly.
      const biome = join(ROOT, "node_modules", ".bin", IS_WINDOWS ? "biome.exe" : "biome");
      const configDir = join(workDir, "biome-config");
      await mkdir(configDir, { recursive: true });
      const config = join(configDir, "biome.json");
      await writeFile(
        config,
        await readFile(
          join(ROOT, "templates", "_shared", "features", "biome", "biome.json.template"),
          "utf8",
        ),
      );
      await run([biome, "check", "--config-path", config, "."], dir, { timeout: 120_000 });

      // tsc needs the packages, so they are installed only for the typecheck.
      await run(["bun", "install"], dir, { timeout: 240_000 });
      await run(["bunx", "tsc", "--noEmit"], dir, { timeout: 180_000 });
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        detail: error instanceof Error ? error.message.split("\n")[0] : String(error),
        keep: dir,
      };
    }
  });
}

/** check-readme must catch a table without `| --- |` and survive CRLF READMEs. */
async function readmeTooling(workDir: string): Promise<void> {
  // The script takes a directory of generated projects, so each fixture is a
  // root with a single project folder inside it.
  const missingRoot = join(workDir, "readme-missing");
  const crlfRoot = join(workDir, "readme-crlf");
  const missing = join(missingRoot, "app");
  const crlf = join(crlfRoot, "app");
  await mkdir(missing, { recursive: true });
  await mkdir(crlf, { recursive: true });
  await writeFile(
    join(missing, "README.md"),
    [
      "# Missing Table",
      "",
      "A generated project.",
      "",
      "## Scripts",
      "",
      "| Command | Description |",
      "| `bun run dev` | Start the dev server |",
      "",
    ].join("\n"),
  );
  await writeFile(
    join(crlf, "README.md"),
    [
      "# CRLF Project",
      "",
      "A generated project.",
      "",
      "## Scripts",
      "",
      "| Command | Description |",
      "| --- | --- |",
      "| `bun run dev` | Start the dev server |",
      "",
    ].join("\r\n"),
  );

  await check("tooling", "check-readme rejects a table without a delimiter row", async () => {
    const { code, output } = await run(
      ["bun", join(ROOT, "scripts", "check-readme.ts"), missingRoot],
      ROOT,
      { allowFailure: true },
    );
    expectTrue(code === 1, `expected exit 1, got ${code}`);
    expectTrue(
      /delimiter row/.test(output),
      `no delimiter problem reported: ${output.slice(-200)}`,
    );
    return { ok: true };
  });

  await check("tooling", "check-readme accepts a CRLF README", async () => {
    const { code, output } = await run(
      ["bun", join(ROOT, "scripts", "check-readme.ts"), crlfRoot],
      ROOT,
      { allowFailure: true },
    );
    expectTrue(code === 0, `expected exit 0, got ${code}: ${output.slice(-300)}`);
    return { ok: true };
  });
}

async function main(): Promise<void> {
  console.log(`bolt e2e${QUICK ? " (quick)" : ""}`);
  await run(["bun", "run", "build"], ROOT);
  console.log("  built dist/index.js");

  const templates = (await loadTemplates(join(ROOT, "templates"))).filter(
    (template) => !ONLY || template.id === ONLY,
  );
  const workDir = await mkdtemp(join(tmpdir(), "bolt-e2e-"));

  console.log(`\ntemplates (${templates.length}), work dir ${workDir}`);
  await templateMatrix(templates, workDir);
  await openapiOnlyCase(templates, workDir);

  console.log("\ncli");
  await cliCases(workDir);

  console.log("\ninstallers");
  await installers(workDir);

  console.log("\ntooling");
  await negativeChecks(workDir);
  await readmeTooling(workDir);

  const kept = results.filter((entry) => entry.result.keep).map((entry) => entry.result.keep!);
  if (kept.length === 0) {
    await rm(workDir, { recursive: true, force: true });
  } else {
    console.log(`\nkept failing projects:\n  ${kept.join("\n  ")}`);
  }

  const passed = results.length - failures;
  console.log(`\n${passed}/${results.length} checks passed`);
  if (failures > 0) {
    console.log("\nfailures:");
    for (const entry of results.filter((item) => !item.result.ok)) {
      console.log(`  - ${entry.group} · ${entry.name}: ${entry.result.detail}`);
    }
    process.exit(1);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
