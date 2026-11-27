import { mkdir, readdir, readFile, realpath, stat, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, sep } from "node:path";
import { isTextFile, outputName, renderText, replaceTokens } from "./render.ts";
import type {
  Feature,
  PkgConfig,
  RenderContext,
  ScaffoldOptions,
  ScaffoldResult,
} from "./types.ts";

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

async function listFiles(dir: string, skip: Set<string>): Promise<string[]> {
  const out: string[] = [];
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = join(dir, entry.name);
    const rel = relative(dir, full);
    if (skip.has(rel) || skip.has(entry.name)) continue;
    if (entry.isDirectory()) {
      out.push(...(await listFiles(full, skip)).map((child) => join(entry.name, child)));
    } else if (entry.isFile()) {
      out.push(entry.name);
    }
  }
  return out;
}

function assertWithinTarget(targetRoot: string, parent: string): void {
  const root = process.platform === "win32" ? targetRoot.toLowerCase() : targetRoot;
  const candidate = process.platform === "win32" ? parent.toLowerCase() : parent;
  const rel = relative(root, candidate);
  if (rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    throw new Error(`Refusing to write outside target directory through a symlink: ${parent}`);
  }
}

async function copyFile(
  sourceRoot: string,
  file: string,
  targetDir: string,
  targetRoot: string,
  ctx: RenderContext,
): Promise<string> {
  const source = join(sourceRoot, file);
  const parts = file.split(/[\\/]/);
  parts[parts.length - 1] = outputName(parts[parts.length - 1]!);
  const destination = join(targetDir, ...parts);
  await mkdir(dirname(destination), { recursive: true });
  const realParent = await realpath(dirname(destination));
  assertWithinTarget(targetRoot, realParent);

  if (isTextFile(file)) {
    const raw = await readFile(source, "utf8");
    await writeFile(destination, renderText(raw, ctx), "utf8");
  } else {
    await writeFile(destination, await readFile(source));
  }
  return destination;
}

function sortKeys<T extends Record<string, unknown>>(value: T | undefined): T | undefined {
  if (!value) return value;
  return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b))) as T;
}

async function applyPackageJson(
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

  await writeFile(path, `${JSON.stringify(pkg, null, 2)}\n`, "utf8");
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
  await mkdir(targetDir, { recursive: true });
  const targetRoot = await realpath(targetDir);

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

  const files = await listFiles(template.dir, new Set(["template.json", "features"]));
  const created: string[] = [];
  for (const file of files) {
    created.push(await copyFile(template.dir, file, targetDir, targetRoot, ctx));
  }

  const selected = template.features.filter((feature) => featureSet.has(feature.id));
  await applyPackageJson(targetDir, selected, ctx.tokens);

  for (const feature of selected) {
    const roots = [feature.dir, feature.variantDir].filter(Boolean) as string[];
    for (const root of roots) {
      if (!(await exists(root))) continue;
      const skip = new Set(["feature.json", "variants"]);
      for (const file of await listFiles(root, skip)) {
        created.push(await copyFile(root, file, targetDir, targetRoot, ctx));
      }
    }
  }

  return { files: created, targetDir };
}
