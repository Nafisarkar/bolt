import { spawnSync } from "node:child_process";
import type { PkgManager } from "./types.ts";

const IS_WINDOWS = process.platform === "win32";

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

const INSTALL_COMMANDS: Record<PkgManager, string[]> = {
  bun: ["install"],
  npm: ["install"],
  pnpm: ["install"],
  yarn: [],
};

export function installDeps(cwd: string, pm: PkgManager): boolean {
  return run(pm, INSTALL_COMMANDS[pm], cwd) === 0;
}

export function initGit(cwd: string): boolean {
  if (run("git", ["init", "-q"], cwd) !== 0) return false;
  run("git", ["add", "-A"], cwd);
  return run("git", ["commit", "-q", "-m", "chore: initial commit"], cwd) === 0;
}

export function hasCommand(command: string): boolean {
  const probe = IS_WINDOWS ? ["where", command] : ["which", command];
  return spawnSync(probe[0]!, probe.slice(1), { stdio: "ignore", shell: IS_WINDOWS }).status === 0;
}
export function openInEditor(cwd: string): boolean {
  const editor = process.env.VISUAL || process.env.EDITOR;
  if (editor) return run(editor, [cwd], cwd) === 0;
  if (hasCommand("code")) return run("code", ["."], cwd) === 0;
  return false;
}
