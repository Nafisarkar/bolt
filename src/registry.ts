import { readdir, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { Feature, FeatureJson, PkgConfig, Stack, Template, TemplateJson } from "./types.ts";

const VARIANTS_FALLBACK = "node";
const STACKS: readonly Stack[] = ["react", "hono", "express", "cloudflare"];

type ConfigKind = "template" | "feature";

function invalidConfig(kind: ConfigKind, field: string, path: string): Error {
  return new Error(`Invalid ${kind} config (missing/invalid "${field}"): ${path}`);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

/** Fails with the offending file when a required/typed field is unusable. */
function assertField(
  kind: ConfigKind,
  meta: Record<string, unknown>,
  field: string,
  valid: (value: unknown) => boolean,
  path: string,
): void {
  if (!valid(meta[field])) throw invalidConfig(kind, field, path);
}

function validateTemplateJson(meta: Record<string, unknown>, path: string): void {
  assertField("template", meta, "id", isNonEmptyString, path);
  assertField("template", meta, "label", isNonEmptyString, path);
  assertField("template", meta, "stack", (value) => STACKS.includes(value as Stack), path);
  for (const field of ["excludeFeatures", "defaultFeatures", "tags"] as const) {
    if (meta[field] !== undefined) assertField("template", meta, field, isStringArray, path);
  }
}

function validateFeatureJson(meta: Record<string, unknown>, path: string): void {
  assertField("feature", meta, "id", isNonEmptyString, path);
  assertField("feature", meta, "label", isNonEmptyString, path);
  for (const field of ["requires", "excludeFeatures", "appliesTo", "onlyFor"] as const) {
    if (meta[field] !== undefined) assertField("feature", meta, field, isStringArray, path);
  }
}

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
  const metaPath = resolve(join(dir, "feature.json"));
  const meta = await readJson<FeatureJson>(metaPath);
  validateFeatureJson(meta as unknown as Record<string, unknown>, metaPath);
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
    config: mergeConfig(meta, ...configOrder.map((name) => meta.variants?.[name])),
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
    const metaPath = resolve(join(dir, "template.json"));
    if (!(await exists(metaPath))) continue;
    const meta = await readJson<TemplateJson>(metaPath);
    validateTemplateJson(meta as unknown as Record<string, unknown>, metaPath);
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

  // Resolve transitively: adding one required feature may introduce more
  // requirements, so continue until every selected feature has been visited.
  const queue = [...selected.values()];
  for (let index = 0; index < queue.length; index++) {
    const feature = queue[index]!;
    for (const dep of feature.requires ?? []) {
      const required = byId.get(dep);
      if (!required) {
        missingDeps.push(`${feature.id} -> ${dep}`);
        continue;
      }
      if (!selected.has(dep)) {
        selected.set(dep, required);
        queue.push(required);
      }
    }
  }

  // Cycles are invalid even though the feature set itself can be collected.
  // Report them through the existing dependency-error channel.
  const visiting: string[] = [];
  const visited = new Set<string>();
  const reportedCycles = new Set<string>();
  const visit = (feature: Feature): void => {
    const cycleStart = visiting.indexOf(feature.id);
    if (cycleStart !== -1) {
      const cycle = [...visiting.slice(cycleStart), feature.id];
      const ring = cycle.slice(0, -1);
      const rotations = ring.map((_, i) => [...ring.slice(i), ...ring.slice(0, i)].join(" -> "));
      const key = rotations.sort()[0]!;
      if (!reportedCycles.has(key)) {
        reportedCycles.add(key);
        missingDeps.push(`dependency cycle: ${cycle.join(" -> ")}`);
      }
      return;
    }
    if (visited.has(feature.id)) return;
    visiting.push(feature.id);
    for (const dep of feature.requires ?? []) {
      const required = selected.get(dep);
      if (required) visit(required);
    }
    visiting.pop();
    visited.add(feature.id);
  };
  for (const feature of selected.values()) visit(feature);

  return {
    selected: [...selected.values()],
    unknown,
    missingDeps,
  };
}
