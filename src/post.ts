import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { isAbsolute, join, relative } from "node:path";
import { lastScaffoldRun } from "./scaffold.ts";
import type { PkgManager } from "./types.ts";

const IS_WINDOWS = process.platform === "win32";

/** Lockfiles a package manager may create during `installDeps`. */
const LOCKFILES = ["bun.lock", "bun.lockb", "package-lock.json", "pnpm-lock.yaml", "yarn.lock"];

function quoteForShell(value: string): string {
  if (IS_WINDOWS) {
    // cmd.exe expands percent signs even inside quotes. Doubling embedded
    // quotes keeps the complete argument quoted; metacharacters stay inside it.
    return `"${value.replace(/%/g, "%%").replace(/"/g, '""')}"`;
  }
  return `'${value.replace(/'/g, "'\\''")}'`;
}

function run(command: string, args: string[], cwd: string): number {
  const direct = spawnSync(command, args, { cwd, stdio: "inherit" });
  if (!direct.error) return direct.status ?? 1;

  // Windows needs the shell for `.cmd` shims (npm, pnpm, yarn). The fallback
  // must quote every token because target paths and messages are untrusted.
  const quoted = [command, ...args].map(quoteForShell).join(" ");
  const shelled = spawnSync(quoted, { cwd, stdio: "inherit", shell: true });
  return shelled.status ?? 1;
}

/**
 * Splits an `EDITOR`/`VISUAL` value into argv, honouring single and double
 * quotes so that `"C:\Program Files\Microsoft VS Code\Code.exe" --wait` works.
 * Backslashes stay literal (they are path separators on Windows) unless they
 * escape a quote or another backslash inside double quotes.
 */
export function parseEditorCommand(value: string): string[] {
  const argv: string[] = [];
  let current = "";
  let quoted: '"' | "'" | null = null;
  let started = false;

  for (let index = 0; index < value.length; index++) {
    const char = value[index]!;

    if (quoted) {
      if (char === quoted) {
        quoted = null;
        continue;
      }
      if (char === "\\" && quoted === '"') {
        const next = value[index + 1];
        if (next === '"' || next === "\\") {
          current += next;
          index++;
          continue;
        }
      }
      current += char;
      continue;
    }

    if (char === '"' || char === "'") {
      quoted = char;
      started = true;
      continue;
    }

    if (char === " " || char === "\t" || char === "\n" || char === "\r") {
      if (started) {
        argv.push(current);
        current = "";
        started = false;
      }
      continue;
    }

    current += char;
    started = true;
  }

  if (started) argv.push(current);
  return argv;
}

interface LaunchResult {
  status: number;
  stdout: string;
  stderr: string;
  error?: Error;
}

/**
 * Spawns a command without a shell when possible. On Windows `.cmd`/`.bat`
 * shims must go through `cmd.exe`, so every token is quoted individually.
 */
function launch(command: string, args: string[], cwd: string): LaunchResult {
  const batch = IS_WINDOWS && /\.(cmd|bat)$/i.test(command);
  if (!batch) {
    const direct = spawnSync(command, args, {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    if (!direct.error) {
      return {
        status: direct.status ?? 1,
        stdout: direct.stdout ?? "",
        stderr: direct.stderr ?? "",
      };
    }
    const shelled = spawnSync([command, ...args].map(quoteForShell).join(" "), {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      shell: true,
    });
    if (!shelled.error && shelled.status === 0) {
      return { status: 0, stdout: shelled.stdout ?? "", stderr: shelled.stderr ?? "" };
    }
    return {
      status: shelled.status ?? 1,
      stdout: shelled.stdout ?? "",
      stderr: shelled.stderr ?? "",
      error: (shelled.error as Error | undefined) ?? direct.error,
    };
  }

  const shelled = spawnSync([command, ...args].map(quoteForShell).join(" "), {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    shell: true,
  });
  return {
    status: shelled.status ?? 1,
    stdout: shelled.stdout ?? "",
    stderr: shelled.stderr ?? "",
    error: shelled.error ?? undefined,
  };
}

/** cmd.exe/POSIX noise that hides the useful part of an editor failure. */
const SHELL_NOISE =
  /is not recognized as an internal or external command|operable program or batch file|No such file or directory|command not found|^\s*['"]?not found['"]?\.?\s*$/i;

function reportEditorFailure(command: string, result: LaunchResult): void {
  const code = (result.error as NodeJS.ErrnoException | undefined)?.code;
  const reason =
    code === "ENOENT"
      ? `"${command}" was not found on PATH`
      : `"${command}" failed${result.status ? ` with exit code ${result.status}` : ""}`;
  const detail = [result.stderr, result.stdout]
    .join("\n")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line && !SHELL_NOISE.test(line));

  console.error(`Could not open the editor: ${reason}.`);
  if (detail) console.error(`  ${detail}`);
  console.error('  Set EDITOR or VISUAL to a working command, e.g. EDITOR="code --wait".');
}

const INSTALL_COMMANDS: Record<PkgManager, string[]> = {
  bun: ["install"],
  npm: ["install"],
  pnpm: ["install"],
  yarn: [],
};

export function installDeps(cwd: string, pm: PkgManager): boolean {
  return run(pm, INSTALL_COMMANDS[pm], cwd) === 0;
}

/** True when `cwd` is already tracked by git (`.git` here, or any parent repo). */
export function insideGitRepo(cwd: string): boolean {
  if (existsSync(join(cwd, ".git"))) return true;
  const probe = spawnSync("git", ["rev-parse", "--is-inside-work-tree"], {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  return !probe.error && probe.status === 0 && probe.stdout.trim() === "true";
}

/** Ignored paths never dirty `git status`, so they must not be staged either. */
function isIgnored(cwd: string, file: string): boolean {
  const probe = spawnSync("git", ["check-ignore", "-q", "--", file], {
    cwd,
    stdio: "ignore",
    windowsHide: true,
  });
  return probe.status === 0;
}

export function initGit(cwd: string): boolean {
  if (insideGitRepo(cwd)) {
    // Never `git add`/`commit` in someone else's repository: the first commit
    // would swallow unrelated work (and possibly secrets) from the parent repo.
    console.log(
      "\nSkipped git: this directory is already inside a git repository, so nothing was staged or committed.",
    );
    return false;
  }
  if (run("git", ["init", "-q"], cwd) !== 0) return false;

  // Stage exactly what this process scaffolded, never `git add -A`. Paths are
  // passed as argv, so spaces and leading dashes are safe.
  const scaffolded = lastScaffoldRun(cwd);
  const files = (scaffolded?.files ?? [])
    .map((file) => relative(cwd, file))
    .filter((file) => file !== "" && !file.startsWith("..") && !isAbsolute(file));

  // In a brand-new directory everything is ours, including the lockfile the
  // install step just generated; without it the first commit would be dirty.
  // Ignored lockfiles are skipped: they never show up as untracked anyway.
  if (scaffolded?.freshTarget) {
    for (const lockfile of LOCKFILES) {
      if (existsSync(join(cwd, lockfile)) && !isIgnored(cwd, lockfile)) files.push(lockfile);
    }
  }

  if (files.length > 0 && run("git", ["add", "--", ...files], cwd) !== 0) return false;
  return run("git", ["commit", "-q", "-m", "chore: initial commit"], cwd) === 0;
}

export function hasCommand(command: string): boolean {
  const probe = IS_WINDOWS ? ["where", command] : ["which", command];
  return spawnSync(probe[0]!, probe.slice(1), { stdio: "ignore", shell: IS_WINDOWS }).status === 0;
}

export function openInEditor(cwd: string): boolean {
  const configured = (process.env.VISUAL ?? "").trim() || (process.env.EDITOR ?? "").trim();
  const argv = configured ? parseEditorCommand(configured) : [];
  const command = argv[0];

  if (command) {
    // The project path is a separate argv entry, so spaces never break it.
    const result = launch(command, [...argv.slice(1), cwd], cwd);
    if (!result.error && result.status === 0) return true;
    reportEditorFailure(command, result);
    return false;
  }

  if (hasCommand("code")) return run("code", ["."], cwd) === 0;
  return false;
}
