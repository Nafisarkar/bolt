import { mkdir, readdir, readFile, realpath, rm, rmdir, stat, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { isTextFile, outputName, renderText, replaceTokens } from "./render.ts";
import type {
  Feature,
  PkgConfig,
  RenderContext,
  ScaffoldOptions,
  ScaffoldResult,
} from "./types.ts";

const IS_WINDOWS = process.platform === "win32";

/** Only skipped at the template root — nested `features/` folders are content. */
const TEMPLATE_ROOT_SKIP = new Set(["template.json", "features"]);
/** Only skipped at a feature root — nested `variants/` folders are content. */
const FEATURE_ROOT_SKIP = new Set(["feature.json", "variants"]);

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

/**
 * Lists the files of a copy root. `skip` applies to the root entries only, so a
 * template may legitimately contain `src/features/auth.ts`, `src/template.json`
 * or a feature may ship `lib/variants/data.json`.
 */
async function listFiles(dir: string, skip: ReadonlySet<string>, prefix = ""): Promise<string[]> {
  const out: string[] = [];
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (prefix === "" && skip.has(entry.name)) continue;
    const rel = prefix ? join(prefix, entry.name) : entry.name;
    if (entry.isDirectory()) {
      out.push(...(await listFiles(join(dir, entry.name), skip, rel)));
    } else if (entry.isFile()) {
      out.push(rel);
    }
  }
  return out;
}

function assertWithinTarget(targetRoot: string, parent: string): void {
  const root = IS_WINDOWS ? targetRoot.toLowerCase() : targetRoot;
  const candidate = IS_WINDOWS ? parent.toLowerCase() : parent;
  const rel = relative(root, candidate);
  if (rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    throw new Error(`Refusing to write outside target directory through a symlink: ${parent}`);
  }
}

function pathKey(path: string): string {
  return IS_WINDOWS ? path.toLowerCase() : path;
}

/** `_gitignore` -> `.gitignore` applies to the file name only. */
function destinationFor(targetDir: string, file: string): string {
  const parts = file.split(/[\\/]/);
  const name = outputName(parts.pop()!);
  return join(targetDir, ...parts, name);
}

interface PlannedCopy {
  /** Absolute source path. */
  source: string;
  /** Source path relative to the copy root (used in messages). */
  path: string;
  /** Absolute destination path. */
  destination: string;
}

/**
 * Lists one copy root and resolves every destination up front, so two sources
 * that collapse onto the same output path (`_gitignore` + `.gitignore`) fail
 * loudly instead of silently clobbering each other in readdir order.
 */
async function planCopies(
  root: string,
  skip: ReadonlySet<string>,
  targetDir: string,
): Promise<PlannedCopy[]> {
  const planned: PlannedCopy[] = [];
  const byDestination = new Map<string, PlannedCopy>();

  for (const path of await listFiles(root, skip)) {
    const destination = destinationFor(targetDir, path);
    const clash = byDestination.get(pathKey(destination));
    if (clash) {
      const [first, second] = [clash.path, path].sort();
      throw new Error(
        `Duplicate output file ${relative(targetDir, destination) || destination}: "${first}" and "${second}" in ${root} would both write it.\nRename or remove one of them.`,
      );
    }
    const plan = { source: join(root, path), path, destination };
    byDestination.set(pathKey(destination), plan);
    planned.push(plan);
  }

  return planned;
}

/**
 * Creates directories with a containment check before every `mkdir`. The
 * deepest existing ancestor is resolved first, so a junction pointing outside
 * the target is rejected before anything is created outside it.
 */
class ProjectWriter {
  /** Every file written by this run, in first-write order (one entry each). */
  readonly written: string[] = [];
  private readonly writtenKeys = new Set<string>();
  /** Files that did not exist before this run — the only ones safe to delete. */
  private readonly createdFiles: string[] = [];
  /** Directories this run created, outermost first. */
  private readonly createdDirs: string[] = [];

  constructor(private readonly targetRoot: string) {}

  async ensureDir(dir: string): Promise<void> {
    const missing: string[] = [];
    let existing = dir;
    while (!(await exists(existing))) {
      const parent = dirname(existing);
      missing.unshift(existing);
      if (parent === existing) break;
      existing = parent;
    }
    await this.assertInside(existing);

    for (const segment of missing) {
      try {
        await mkdir(segment);
        this.createdDirs.push(segment);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      }
      await this.assertInside(segment);
    }
  }

  /** Writes a file; `count: false` keeps internal rewrites out of the report. */
  async write(
    destination: string,
    data: string | Uint8Array,
    options: { count?: boolean } = {},
  ): Promise<void> {
    const existed = await exists(destination);
    await writeFile(destination, data);
    if (!existed) this.createdFiles.push(destination);
    if (options.count === false) return;
    const key = pathKey(destination);
    if (!this.writtenKeys.has(key)) {
      this.writtenKeys.add(key);
      this.written.push(destination);
    }
  }

  /**
   * Best-effort undo of a failed run: removes files and directories created by
   * this run only. Pre-existing files (including ones overwritten with
   * `--force`) and the target directory itself are left alone.
   */
  async rollback(): Promise<void> {
    for (const file of [...this.createdFiles].reverse()) {
      await rm(file, { force: true }).catch(() => {});
    }
    for (const dir of [...this.createdDirs].reverse()) {
      await rmdir(dir).catch(() => {});
    }
  }

  private async assertInside(dir: string): Promise<void> {
    assertWithinTarget(this.targetRoot, await realpath(dir));
  }
}

async function copyPlanned(
  writer: ProjectWriter,
  plan: PlannedCopy,
  ctx: RenderContext,
): Promise<void> {
  if (!isTextFile(plan.path)) {
    const data = await readFile(plan.source);
    await writer.ensureDir(dirname(plan.destination));
    await writer.write(plan.destination, data);
    return;
  }

  const raw = await readFile(plan.source, "utf8");
  const rendered = renderText(raw, ctx);
  // A source file that is entirely inside a disabled `@if` block renders to
  // nothing: do not leave a 0-byte file (or its directories) behind.
  if (raw.trim() !== "" && rendered.trim() === "") return;
  await writer.ensureDir(dirname(plan.destination));
  await writer.write(plan.destination, rendered);
}

function sortKeys<T extends Record<string, unknown>>(value: T | undefined): T | undefined {
  if (!value) return value;
  return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b))) as T;
}

async function applyPackageJson(
  writer: ProjectWriter,
  targetDir: string,
  features: Feature[],
  tokens: Record<string, string>,
): Promise<void> {
  const path = join(targetDir, "package.json");
  if (!(await exists(path))) return;

  const pkg = JSON.parse(await readFile(path, "utf8")) as Record<string, unknown> & {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
    scripts?: Record<string, string>;
  };

  const merged: PkgConfig = { deps: {}, devDeps: {}, scripts: {} };
  for (const feature of features) {
    Object.assign(merged.deps!, feature.config.deps ?? {});
    Object.assign(merged.devDeps!, feature.config.devDeps ?? {});
    Object.assign(merged.scripts!, feature.config.scripts ?? {});
  }

  if (merged.deps && Object.keys(merged.deps).length > 0) {
    pkg.dependencies = sortKeys({ ...pkg.dependencies, ...merged.deps });
  }
  if (merged.devDeps && Object.keys(merged.devDeps).length > 0) {
    pkg.devDependencies = sortKeys({ ...pkg.devDependencies, ...merged.devDeps });
  }
  if (merged.scripts && Object.keys(merged.scripts).length > 0) {
    const scripts = Object.fromEntries(
      Object.entries(merged.scripts).map(([name, command]) => [
        name,
        replaceTokens(command, tokens),
      ]),
    );
    pkg.scripts = { ...pkg.scripts, ...scripts };
  }

  // package.json was already reported when it was copied.
  await writer.write(path, `${JSON.stringify(pkg, null, 2)}\n`, { count: false });
}

/** What the last successful run in this process wrote, for later post-steps. */
export interface ScaffoldRun {
  /** Absolute paths of every file written by the run (created or overwritten). */
  files: string[];
  /** True when the target directory was missing or empty before the run. */
  freshTarget: boolean;
}

const runs = new Map<string, ScaffoldRun>();

function runKey(dir: string): string {
  return pathKey(resolve(dir));
}

/** Details of the most recent successful scaffold into `targetDir`. */
export function lastScaffoldRun(targetDir: string): ScaffoldRun | undefined {
  return runs.get(runKey(targetDir));
}

export async function isNonEmptyDir(dir: string): Promise<boolean> {
  if (!(await exists(dir))) return false;
  const entries = await readdir(dir);
  return entries.length > 0;
}

export async function scaffold(options: ScaffoldOptions): Promise<ScaffoldResult> {
  const { template, targetDir, features, force } = options;

  if (!force && (await isNonEmptyDir(targetDir))) {
    throw new Error(
      `Target directory is not empty: ${targetDir}\nUse --force to write into it anyway.`,
    );
  }
  const freshTarget = !(await isNonEmptyDir(targetDir));
  await mkdir(targetDir, { recursive: true });
  const targetRoot = await realpath(targetDir);
  runs.delete(runKey(targetDir));

  const featureSet = new Set(features);
  const ctx: RenderContext = {
    tokens: {
      PACKAGE_NAME: options.packageName,
      PROJECT_TITLE: options.title,
      PROJECT_DESCRIPTION: options.description,
      PORT: String(options.port),
      YEAR: String(new Date().getFullYear()),
      PM: options.pm,
      PM_RUN: options.pm === "yarn" ? "yarn" : `${options.pm} run`,
      TEMPLATE_ID: template.id,
    },
    features: featureSet,
    stack: template.stack,
    pm: options.pm,
    templateId: template.id,
  };

  const selected = template.features.filter((feature) => featureSet.has(feature.id));
  const writer = new ProjectWriter(targetRoot);

  try {
    for (const plan of await planCopies(template.dir, TEMPLATE_ROOT_SKIP, targetDir)) {
      await copyPlanned(writer, plan, ctx);
    }

    await applyPackageJson(writer, targetDir, selected, ctx.tokens);

    // Feature roots are copied in order (base, then variant), so a feature may
    // intentionally override a template file; planning happens per root.
    for (const feature of selected) {
      const roots = [feature.dir, feature.variantDir].filter(Boolean) as string[];
      for (const root of roots) {
        if (!(await exists(root))) continue;
        for (const plan of await planCopies(root, FEATURE_ROOT_SKIP, targetDir)) {
          await copyPlanned(writer, plan, ctx);
        }
      }
    }
  } catch (error) {
    await writer.rollback();
    throw error;
  }

  runs.set(runKey(targetDir), { files: [...writer.written], freshTarget });

  return { files: writer.written, targetDir };
}
