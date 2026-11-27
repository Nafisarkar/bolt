#!/usr/bin/env bun
import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import {
  cancel,
  confirm,
  intro,
  isCancel,
  log,
  multiselect,
  note,
  outro,
  select,
  spinner,
  text,
} from "@clack/prompts";
import { HELP, parseArgs } from "./args.ts";
import { isValidDirectoryName, npmRunPrefix, toPackageName, toTitle } from "./naming.ts";
import { initGit, insideGitRepo, installDeps, openInEditor } from "./post.ts";
import { loadTemplates, resolveFeatures } from "./registry.ts";
import { scaffold } from "./scaffold.ts";
import { PACKAGE_MANAGERS, type PkgManager, type Template } from "./types.ts";

const DEFAULT_TEMPLATE = "react-vite";
const TEMPLATES_ENV = ["BOLT_TEMPLATES", "TEMPLATETREE_TEMPLATES"] as const;

/** Bun's compile-time snapshot paths (`…/~BUN/…`) are useless to users. */
function isSnapshotPath(dir: string): boolean {
  return dir.includes("~BUN");
}

function isTemplatesDir(dir: string): boolean {
  return existsSync(join(dir, "_shared", "features"));
}

function templatesDir(): string {
  // An explicit override is honoured unconditionally: silently falling back to
  // the bundled tree hides typos in BOLT_TEMPLATES/TEMPLATETREE_TEMPLATES.
  for (const name of TEMPLATES_ENV) {
    const value = process.env[name];
    if (value === undefined) continue;
    const dir = resolve(value);
    if (!isTemplatesDir(dir)) {
      throw new Error(
        `Invalid ${name}="${value}": ${dir} is not a templates directory ` +
          `(expected ${join(dir, "_shared", "features")}).`,
      );
    }
    return dir;
  }

  const execDir = dirname(process.execPath);
  const candidates = [
    resolve(import.meta.dir, "../templates"),
    resolve(import.meta.dir, "templates"),
    resolve(execDir, "templates"),
    resolve(execDir, "../templates"),
  ].filter((dir) => !isSnapshotPath(dir));
  const found = candidates.find(isTemplatesDir);
  if (!found) {
    throw new Error(
      `Templates directory not found. Looked in:\n  ${candidates.join("\n  ")}\n` +
        "Set BOLT_TEMPLATES (or TEMPLATETREE_TEMPLATES) to the templates directory " +
        "that contains _shared/features.",
    );
  }
  return found;
}

function version(): string {
  if (process.env.BOLT_VERSION) return process.env.BOLT_VERSION;
  const candidates = [
    resolve(import.meta.dir, "../package.json"),
    resolve(dirname(process.execPath), "../package.json"),
    resolve(dirname(process.execPath), "package.json"),
  ];
  for (const file of candidates) {
    try {
      const pkg = JSON.parse(readFileSync(file, "utf8"));
      if (typeof pkg.version === "string") return pkg.version;
    } catch {
      // try the next candidate
    }
  }
  return "dev";
}

/** TTY detection: piped/CI output must never receive ANSI frames or cursor moves. */
const isInteractiveOutput = Boolean(process.stdout.isTTY);

let activeProgress: ReturnType<typeof spinner> | undefined;

function startProgress(message: string): void {
  if (!isInteractiveOutput) {
    console.log(message);
    return;
  }
  activeProgress = spinner();
  activeProgress.start(message);
}

function stopProgress(message: string): void {
  const progress = activeProgress;
  activeProgress = undefined;
  if (!progress) {
    console.log(message);
    return;
  }
  progress.stop(message);
}

/**
 * Drops an in-flight spinner without a message. clack's exit hook would
 * otherwise frame the real error with a red "Canceled" line.
 */
function clearProgress(): void {
  const progress = activeProgress;
  activeProgress = undefined;
  progress?.clear();
}

function unwrap<T>(value: T | symbol): T {
  if (isCancel(value)) {
    clearProgress();
    if (isInteractiveOutput) cancel("Scaffolding cancelled.");
    else console.error("Scaffolding cancelled.");
    // Ctrl+C convention.
    process.exit(130);
  }
  return value as T;
}

function step(message: string): void {
  if (isInteractiveOutput) log.step(message);
  else console.log(message);
}

function warn(message: string): void {
  if (isInteractiveOutput) log.warn(message);
  else console.log(message);
}

function reportError(message: string): void {
  if (isInteractiveOutput) log.error(message);
  else console.error(message);
}

/** Paths that need no shell quoting. */
const SIMPLE_PATH = /^[A-Za-z0-9._/\\-]+$/;

/** Shell-safe argument for the documented `cd` step. */
function shellArg(value: string): string {
  if (SIMPLE_PATH.test(value)) return value;
  if (process.platform === "win32") return `"${value.replace(/"/g, '\\"')}"`;
  return `'${value.replace(/'/g, "'\\''")}'`;
}

function printTemplates(templates: Template[]): void {
  console.log(`\n  bolt v${version()} — ${templates.length} templates\n`);
  for (const template of templates) {
    console.log(`  ${template.id.padEnd(18)} ${template.label}`);
    console.log(`  ${" ".repeat(18)} ${template.description}`);
    console.log(
      `  ${" ".repeat(18)} port ${template.port ?? "—"} · features: ${
        template.features.map((feature) => feature.id).join(", ") || "none"
      }`,
    );
    console.log("");
  }
}

function nextSteps(
  template: Template,
  pm: PkgManager,
  targetDir: string,
  installed: boolean,
): string {
  const lines: string[] = [];
  const rel = relative(process.cwd(), targetDir);
  if (rel) lines.push(`cd ${shellArg(rel.startsWith("..") ? targetDir : rel)}`);
  if (!installed) lines.push(pm === "yarn" ? "yarn install" : `${pm} install`);
  const script = template.run ?? "dev";
  lines.push(`${npmRunPrefix(pm)} ${script}`);
  return lines.join("\n");
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));

  if (args.help) {
    console.log(HELP);
    return;
  }
  if (args.version) {
    console.log(version());
    return;
  }

  const interactive = !args.yes && Boolean(process.stdin.isTTY) && isInteractiveOutput;
  if (process.argv.length <= 2 && !interactive) {
    console.log(HELP);
    return;
  }

  const templates = await loadTemplates(templatesDir());

  if (args.list) {
    printTemplates(templates);
    return;
  }

  if (interactive) intro(`bolt v${version()}`);

  // --- project name / target directory -------------------------------------
  let dirInput = args.dir;
  if (!dirInput) {
    if (interactive) {
      dirInput = unwrap(
        await text({
          message: "Project name",
          placeholder: "my-app",
          validate: (value) =>
            isValidDirectoryName(value ?? "") ? undefined : "Enter a valid project name",
        }),
      ) as string;
    } else {
      dirInput = "my-app";
    }
  }

  const targetDir = resolve(process.cwd(), dirInput);
  const dirName = basename(targetDir);
  if (!isValidDirectoryName(dirName)) {
    throw new Error(`"${dirName}" is not a valid package name`);
  }
  const packageName = toPackageName(dirName);
  const title = toTitle(packageName);

  // --- template ------------------------------------------------------------
  let template: Template | undefined;
  if (args.template) {
    template = templates.find((t) => t.id === args.template);
    if (!template) {
      throw new Error(
        `Unknown template "${args.template}". Available: ${templates.map((t) => t.id).join(", ")}`,
      );
    }
  } else if (interactive) {
    template = unwrap(
      await select({
        message: "Template",
        options: templates.map((t) => ({
          value: t,
          label: t.label,
          hint: t.tags?.join(" "),
        })),
        initialValue: templates.find((t) => t.id === DEFAULT_TEMPLATE) ?? templates[0],
      }),
    ) as Template;
  } else {
    template = templates.find((t) => t.id === DEFAULT_TEMPLATE) ?? templates[0];
    if (!template) throw new Error("No templates found");
  }

  // --- features ------------------------------------------------------------
  const defaults = (template.defaultFeatures ?? []).filter((id) =>
    template!.features.some((feature) => feature.id === id),
  );
  let requested = args.features;
  if (requested === undefined) {
    if (interactive && template.features.length > 0) {
      requested = unwrap(
        await multiselect({
          message: `Add-ons for ${template.label}`,
          options: template.features.map((feature) => ({
            value: feature.id,
            label: feature.label,
            hint: feature.hint,
          })),
          initialValues: defaults,
          required: false,
        }),
      ) as string[];
    } else {
      requested = defaults;
    }
  }

  const resolved = resolveFeatures(template, requested);
  if (resolved.unknown.length > 0) {
    throw new Error(
      `Unknown feature(s) for ${template.id}: ${resolved.unknown.join(", ")}. Available: ${
        template.features.map((f) => f.id).join(", ") || "none"
      }`,
    );
  }
  if (resolved.missingDeps.length > 0) {
    throw new Error(`Missing feature dependencies: ${resolved.missingDeps.join(", ")}`);
  }
  const featureIds = resolved.selected.map((feature) => feature.id);

  // --- options -------------------------------------------------------------
  let port = args.port ?? template.port ?? 3000;
  if (interactive && args.port === undefined) {
    const answer = unwrap(
      await text({
        message: "Dev server port",
        defaultValue: String(port),
        placeholder: String(port),
        validate: (value) => {
          if (!value) return undefined;
          const numeric = Number(value);
          return Number.isInteger(numeric) && numeric > 0 && numeric < 65536
            ? undefined
            : "Enter a port between 1 and 65535";
        },
      }),
    ) as string;
    if (answer) port = Number(answer);
  }

  let pm: PkgManager = args.pm ?? "bun";
  if (interactive && args.pm === undefined) {
    pm = unwrap(
      await select({
        message: "Package manager",
        options: PACKAGE_MANAGERS.map((manager) => ({
          value: manager,
          label: manager,
          hint: manager === "bun" ? "default" : undefined,
        })),
        initialValue: "bun",
      }),
    ) as PkgManager;
  }

  let install = args.install;
  if (interactive && install === undefined) {
    install = unwrap(
      await confirm({ message: `Install dependencies with ${pm}?`, initialValue: true }),
    ) as boolean;
  }
  install ??= args.yes;

  let git = args.git;
  if (interactive && git === undefined) {
    git = unwrap(
      await confirm({ message: "Initialise a git repository?", initialValue: true }),
    ) as boolean;
  }
  git ??= args.yes;

  let open = args.open;
  if (interactive && open === undefined) {
    open = unwrap(
      await confirm({ message: "Open the project in your editor?", initialValue: false }),
    ) as boolean;
  }
  open ??= false;

  // --- scaffold ------------------------------------------------------------
  startProgress(`Scaffolding ${template.label}`);
  const result = await scaffold({
    template,
    targetDir,
    packageName,
    title,
    description: template.description,
    pm,
    port,
    features: featureIds,
    force: args.force,
  });
  stopProgress(`Created ${result.files.length} files in ${targetDir}`);

  let installed = false;
  if (install) {
    step(`Installing dependencies with ${pm}`);
    installed = installDeps(targetDir, pm);
    if (!installed) warn(`Dependency installation failed — run "${pm} install" yourself.`);
  }

  if (git) {
    const existingRepo = insideGitRepo(targetDir);
    startProgress("Initialising git repository");
    const ok = initGit(targetDir);
    if (ok) stopProgress("Git repository initialised");
    else if (!existingRepo)
      stopProgress("Skipped git commit (configure git, then commit manually)");
  }

  if (interactive) {
    const details = [
      `template   ${template.id} (${template.stack})`,
      `features   ${featureIds.length ? featureIds.join(", ") : "none"}`,
      `port       ${port}`,
    ].join("\n");
    note(details, "Project");
    note(nextSteps(template, pm, targetDir, installed), "Next steps");
    outro(`Done. Happy hacking on ${packageName}!`);
  } else {
    console.log(`\nCreated ${packageName} in ${targetDir}`);
    console.log(`\n${nextSteps(template, pm, targetDir, installed)}\n`);
  }

  if (open) {
    startProgress("Opening editor");
    stopProgress(
      openInEditor(targetDir) ? "Editor opened" : "Could not detect an editor, open it manually",
    );
  }
}

main().catch((error: unknown) => {
  // Stop first: clack's spinner exit hook would add a red "Canceled" line after
  // the real error message.
  clearProgress();
  reportError(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
