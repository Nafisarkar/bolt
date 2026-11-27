import { describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { hasCommand, initGit, openInEditor, parseEditorCommand } from "../src/post.ts";
import { loadTemplates, resolveFeatures } from "../src/registry.ts";
import { scaffold } from "../src/scaffold.ts";

const IS_WINDOWS = process.platform === "win32";
const GIT_ENV = {
  GIT_AUTHOR_NAME: "bolt-test",
  GIT_AUTHOR_EMAIL: "bolt-test@example.com",
  GIT_COMMITTER_NAME: "bolt-test",
  GIT_COMMITTER_EMAIL: "bolt-test@example.com",
  GIT_CONFIG_NOSYSTEM: "1",
};

async function withTempDir<T>(fn: (dir: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), "bolt-post-"));
  try {
    return await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Temporarily overrides environment variables and console output. */
async function withEnv<T>(
  env: Record<string, string | undefined>,
  fn: () => Promise<T> | T,
): Promise<T> {
  const snapshot = new Map<string, string | undefined>();
  for (const [key, value] of Object.entries(env)) {
    snapshot.set(key, process.env[key]);
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  try {
    return await fn();
  } finally {
    for (const [key, value] of snapshot) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

async function capture(fn: () => Promise<boolean> | boolean): Promise<{
  result: boolean;
  output: string;
}> {
  const lines: string[] = [];
  const original = console.error;
  console.error = (...args: unknown[]) => {
    lines.push(args.map((arg) => String(arg)).join(" "));
  };
  try {
    const result = await fn();
    return { result, output: lines.join("\n") };
  } finally {
    console.error = original;
  }
}

async function captureLog(fn: () => Promise<boolean> | boolean): Promise<{
  result: boolean;
  output: string;
}> {
  const lines: string[] = [];
  const original = console.log;
  console.log = (...args: unknown[]) => {
    lines.push(args.map((arg) => String(arg)).join(" "));
  };
  try {
    const result = await fn();
    return { result, output: lines.join("\n") };
  } finally {
    console.log = original;
  }
}

function git(args: string[], cwd: string, env: Record<string, string>): string {
  const result = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, ...env },
    windowsHide: true,
  });
  return `${result.stdout ?? ""}${result.stderr ?? ""}`;
}

describe("parseEditorCommand", () => {
  it("splits a plain command and arguments", () => {
    expect(parseEditorCommand("code --wait")).toEqual(["code", "--wait"]);
    expect(parseEditorCommand("  subl   -n  ")).toEqual(["subl", "-n"]);
  });

  it("keeps quoted paths with spaces intact", () => {
    expect(
      parseEditorCommand('"C:\\Program Files\\Microsoft VS Code\\Code.exe" --wait -n'),
    ).toEqual(["C:\\Program Files\\Microsoft VS Code\\Code.exe", "--wait", "-n"]);
    expect(parseEditorCommand("'/usr/local/My Editor/bin/editor' --new-window")).toEqual([
      "/usr/local/My Editor/bin/editor",
      "--new-window",
    ]);
  });

  it("handles quoted arguments and escaped quotes", () => {
    expect(parseEditorCommand('code --path "C:\\Users\\me\\My Project"')).toEqual([
      "code",
      "--path",
      "C:\\Users\\me\\My Project",
    ]);
    expect(parseEditorCommand('ed "say \\"hi\\""')).toEqual(["ed", 'say "hi"']);
  });

  it("returns no argv for empty or whitespace values", () => {
    expect(parseEditorCommand("")).toEqual([]);
    expect(parseEditorCommand("   \t ")).toEqual([]);
    expect(parseEditorCommand('""')).toEqual([""]);
  });
});

describe("openInEditor", () => {
  it("launches a quoted editor path and passes the project path as an argument", async () => {
    await withTempDir(async (dir) => {
      const tools = join(dir, "My Tools");
      const project = join(dir, "My Project");
      await mkdir(tools, { recursive: true });
      await mkdir(project, { recursive: true });

      const script = join(tools, "editor.mjs");
      const argsFile = join(dir, "args.json");
      await writeFile(
        script,
        'import { writeFileSync } from "node:fs";\n' +
          "writeFileSync(process.env.BOLT_EDITOR_ARGS, JSON.stringify(process.argv.slice(2)));\n",
      );

      const editor = `"${process.execPath}" "${script}" --wait`;
      const result = await withEnv({ EDITOR: editor, VISUAL: undefined }, () =>
        withEnv({ BOLT_EDITOR_ARGS: argsFile }, () => openInEditor(project)),
      );

      expect(result).toBe(true);
      expect(JSON.parse(await readFile(argsFile, "utf8"))).toEqual(["--wait", project]);
    });
  });

  const windowsTest = IS_WINDOWS ? it : it.skip;
  windowsTest("routes a .cmd editor with spaces through the shell", async () => {
    await withTempDir(async (dir) => {
      const tools = join(dir, "My Tools");
      const project = join(dir, "My Project");
      await mkdir(tools, { recursive: true });
      await mkdir(project, { recursive: true });

      const marker = join(dir, "launched.txt");
      const script = join(tools, "editor.cmd");
      await writeFile(script, '@echo off\r\necho launched> "%BOLT_EDITOR_MARKER%"\r\n');

      const result = await withEnv({ EDITOR: `"${script}" --wait`, VISUAL: undefined }, () =>
        withEnv({ BOLT_EDITOR_MARKER: marker }, () => openInEditor(project)),
      );

      expect(result).toBe(true);
      expect((await readFile(marker, "utf8")).trim()).toBe("launched");
    });
  });

  it("reports a concise failure instead of raw shell noise", async () => {
    const argv = parseEditorCommand('"definitely-not-a-bolt-editor" --wait');
    expect(argv[0]).toBe("definitely-not-a-bolt-editor");

    const { result, output } = await withEnv(
      { EDITOR: '"definitely-not-a-bolt-editor" --wait', VISUAL: undefined },
      () => capture(() => openInEditor(process.cwd())),
    );

    expect(result).toBe(false);
    expect(output).toContain("Could not open the editor");
    expect(output).toContain("EDITOR");
    expect(output).not.toMatch(/is not recognized as an internal or external command/i);
    expect(output).not.toMatch(/operable program or batch file/i);
  });

  windowsTest("surfaces an editor's own failure message", async () => {
    await withTempDir(async (dir) => {
      const tools = join(dir, "My Tools");
      const project = join(dir, "My Project");
      await mkdir(tools, { recursive: true });
      await mkdir(project, { recursive: true });

      const script = join(tools, "fail.cmd");
      await writeFile(script, "@echo off\r\necho This editor needs a license.\r\nexit /b 1\r\n");

      const { result, output } = await withEnv(
        { EDITOR: `"${script}" --wait`, VISUAL: undefined },
        () => capture(() => openInEditor(project)),
      );

      expect(result).toBe(false);
      expect(output).toContain("exit code 1");
      expect(output).toContain("This editor needs a license.");
    });
  });
});

const gitInstalled = hasCommand("git");
const gitTest = gitInstalled ? it : it.skip;

async function writeSyntheticTemplate(
  dir: string,
  extra: Record<string, string> = {},
): Promise<string> {
  const root = join(dir, "templates");
  const templateDir = join(root, "demo");
  await mkdir(join(root, "_shared", "features"), { recursive: true });
  await mkdir(templateDir, { recursive: true });
  await writeFile(
    join(templateDir, "template.json"),
    `${JSON.stringify(
      {
        id: "demo",
        label: "Demo",
        description: "Synthetic template",
        stack: "react",
        port: 4000,
      },
      null,
      2,
    )}\n`,
  );
  await writeFile(join(templateDir, "package.json"), '{ "name": "__PACKAGE_NAME__" }\n');
  await mkdir(join(templateDir, "src"), { recursive: true });
  await writeFile(join(templateDir, "src", "app.ts"), 'export const app = "ok";\n');
  for (const [rel, content] of Object.entries(extra)) {
    const full = join(templateDir, rel);
    await mkdir(dirname(full), { recursive: true });
    await writeFile(full, content);
  }
  return root;
}

async function scaffoldDemo(root: string, target: string): Promise<void> {
  const templates = await loadTemplates(root);
  const template = templates.find((item) => item.id === "demo")!;
  const { selected } = resolveFeatures(template, []);
  await scaffold({
    template,
    targetDir: target,
    packageName: "demo",
    title: "Demo",
    description: "synthetic",
    pm: "bun",
    port: 4000,
    features: selected.map((feature) => feature.id),
    force: false,
  });
}

describe("initGit", () => {
  gitTest("skips an existing repository without staging or committing", async () => {
    await withTempDir(async (dir) => {
      const target = join(dir, "existing");
      await mkdir(target, { recursive: true });
      git(["init", "-q"], target, GIT_ENV);
      await writeFile(join(target, "user-secret.env"), "TOKEN=shh\n");

      const { result, output } = await withEnv(GIT_ENV, () => captureLog(() => initGit(target)));

      expect(result).toBe(false);
      expect(output).toContain("Skipped git");
      expect(git(["diff", "--cached", "--name-only"], target, GIT_ENV).trim()).toBe("");
      expect(git(["log", "--oneline"], target, GIT_ENV)).toMatch(
        /does not have any commits|fatal/i,
      );
      expect(git(["status", "--porcelain"], target, GIT_ENV)).toContain("user-secret.env");
    });
  });

  gitTest("stages only the scaffolded files in a new repository", async () => {
    await withTempDir(async (dir) => {
      const root = await writeSyntheticTemplate(dir);
      const target = join(dir, "fresh");
      await scaffoldDemo(root, target);
      // Unrelated work that must never be committed by the scaffold.
      await writeFile(join(target, "unrelated-secret.env"), "TOKEN=shh\n");
      await writeFile(join(target, "bun.lock"), "# lockfile created by install\n");

      const { result } = await withEnv(GIT_ENV, () => captureLog(() => initGit(target)));
      expect(result).toBe(true);

      const tracked = git(["ls-files"], target, GIT_ENV)
        .replace(/\\/g, "/")
        .split("\n")
        .filter(Boolean)
        .sort();
      expect(tracked).toEqual(["bun.lock", "package.json", "src/app.ts"]);
      expect(git(["log", "--oneline"], target, GIT_ENV)).toContain("chore: initial commit");
      expect(git(["status", "--porcelain"], target, GIT_ENV)).toContain("unrelated-secret.env");
    });
  });

  gitTest("leaves an ignored lockfile out of the commit", async () => {
    await withTempDir(async (dir) => {
      const root = await writeSyntheticTemplate(dir, {
        _gitignore: "node_modules\nbun.lock\n",
      });
      const target = join(dir, "ignored-lock");
      await scaffoldDemo(root, target);
      await writeFile(join(target, "bun.lock"), "# lockfile created by install\n");

      const { result } = await withEnv(GIT_ENV, () => captureLog(() => initGit(target)));
      expect(result).toBe(true);

      const tracked = git(["ls-files"], target, GIT_ENV)
        .replace(/\\/g, "/")
        .split("\n")
        .filter(Boolean)
        .sort();
      expect(tracked).toEqual([".gitignore", "package.json", "src/app.ts"]);
      expect(git(["status", "--porcelain"], target, GIT_ENV).trim()).toBe("");
    });
  });
});
