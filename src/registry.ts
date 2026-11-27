import { readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import type {
  Feature,
  FeatureJson,
  PkgConfig,
  Stack,
  Template,
  TemplateJson,
} from "./types.ts";

const VARIANTS_FALLBACK = "node";

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

function mergeConfig(base: PkgConfig, ...overrides: (PkgConfig | undefined)[]): PkgConfig {
  const out: PkgConfig = {
    deps: { ...base.deps },
    devDeps: { ...base.devDeps },
    scripts: { ...base.scripts },
  };
  for (const override of overrides) {
    if (!override) continue;
    Object.assign(out.deps!, override.deps ?? {});
    Object.assign(out.devDeps!, override.devDeps ?? {});
    Object.assign(out.scripts!, override.scripts ?? {});
  }
  return out;
}

async function readJson<T>(path: string): Promise<T> {
  const raw = await Bun.file(path).text();
  try {
    return JSON.parse(raw) as T;
  } catch (error) {
    throw new Error(`Invalid JSON in ${path}: ${(error as Error).message}`);
  }
}

/**
 * Loads a feature pack. Variant config merges `node` first, then the exact
 * stack, then the template id (most specific wins). Files come from the first
 * `variants/<name>` folder that exists, in the same precedence.
 */
async function loadFeature(dir: string, stack: Stack, templateId: string): Promise<Feature> {
  const meta = await readJson<FeatureJson>(join(dir, "feature.json"));
  const configOrder = [VARIANTS_FALLBACK, stack, templateId].filter(
    (name, index, all) => all.indexOf(name) === index,
  );
  const dirOrder = [...configOrder].reverse();

  let variant: string | undefined;
  let variantDir: string | undefined;
  for (const name of dirOrder) {
    const candidate = join(dir, "variants", name);
    if (await exists(candidate)) {
      variant = name;
      variantDir = candidate;
      break;
    }
  }

  return {
    ...meta,
    dir,
    variant,
    variantDir,
    config: mergeConfig(
      meta,
      ...configOrder.map((name) => meta.variants?.[name]),
    ),
  };
}

async function loadFeatureDir(
  dir: string,
  stack: Stack,
  templateId: string,
  seen: Map<string, Feature>,
): Promise<void> {
  if (!(await exists(dir))) return;
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const featureDir = join(dir, entry.name);
    if (!(await exists(join(featureDir, "feature.json")))) continue;
    const feature = await loadFeature(featureDir, stack, templateId);
    if (feature.appliesTo && !feature.appliesTo.includes(stack)) continue;
    if (feature.onlyFor && !feature.onlyFor.includes(templateId)) continue;
    // Template-local features win over shared ones.
    seen.set(feature.id, feature);
  }
}

/**
 * Loads every template under `templatesDir`.
 * Shared feature packs live in `_shared/features`, template overrides in
 * `<template>/features`.
 */
export async function loadTemplates(templatesDir: string): Promise<Template[]> {
  const entries = await readdir(templatesDir, { withFileTypes: true });
  const templates: Template[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith("_")) continue;
    const dir = join(templatesDir, entry.name);
    const metaPath = join(dir, "template.json");
    if (!(await exists(metaPath))) continue;
    const meta = await readJson<TemplateJson>(metaPath);
    const stack = meta.stack;
    const templateId = meta.id || entry.name;
    const features = new Map<string, Feature>();

    await loadFeatureDir(join(templatesDir, "_shared", "features"), stack, templateId, features);
    await loadFeatureDir(join(dir, "features"), stack, templateId, features);

    for (const id of meta.excludeFeatures ?? []) features.delete(id);

    templates.push({
      ...meta,
      id: templateId,
      dir,
      features: [...features.values()].sort((a, b) => a.label.localeCompare(b.label)),
    });
  }

  return templates.sort((a, b) => a.label.localeCompare(b.label));
}

export function resolveFeatures(
  template: Template,
  requested: string[],
): { selected: Feature[]; unknown: string[]; missingDeps: string[] } {
  const byId = new Map(template.features.map((f) => [f.id, f]));
  const unknown: string[] = [];
  const selected = new Map<string, Feature>();
  const missingDeps: string[] = [];

  for (const id of requested) {
    const feature = byId.get(id);
    if (!feature) {
      unknown.push(id);
      continue;
    }
    selected.set(id, feature);
  }

  // Pull in required features (one level is enough for our packs).
  for (const feature of [...selected.values()]) {
    for (const dep of feature.requires ?? []) {
      const required = byId.get(dep);
      if (!required) {
        missingDeps.push(`${feature.id} -> ${dep}`);
        continue;
      }
      if (!selected.has(dep)) selected.set(dep, required);
    }
  }

  return {
    selected: [...selected.values()],
    unknown,
    missingDeps,
  };
}
