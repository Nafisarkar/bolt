import { describe, expect, it } from "bun:test";
import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { loadTemplates } from "../src/registry.ts";

const TEMPLATES = resolve(import.meta.dir, "../templates");
const STACKS = new Set(["react", "hono", "express", "cloudflare"]);

async function findMetadata(dir: string, basename: string): Promise<string[]> {
  const found: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...(await findMetadata(path, basename)));
    else if (entry.isFile() && entry.name === basename) found.push(path);
  }
  return found;
}

async function readObject(path: string): Promise<Record<string, unknown>> {
  return JSON.parse(await readFile(path, "utf8")) as Record<string, unknown>;
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function assertDisjointDeps(config: Record<string, unknown>, path: string): void {
  const deps =
    config.deps && typeof config.deps === "object"
      ? Object.keys(config.deps as Record<string, unknown>)
      : [];
  const devDeps =
    config.devDeps && typeof config.devDeps === "object"
      ? Object.keys(config.devDeps as Record<string, unknown>)
      : [];
  expect(
    deps.filter((name) => devDeps.includes(name)),
    `${path}: deps/devDeps overlap`,
  ).toEqual([]);
}

describe("template and feature metadata", () => {
  it("uses unique ids and only references valid templates, stacks, and feature packs", async () => {
    const templatePaths = await findMetadata(TEMPLATES, "template.json");
    const featurePaths = await findMetadata(TEMPLATES, "feature.json");
    const templateMetadata = await Promise.all(templatePaths.map(readObject));
    const featureMetadata = await Promise.all(featurePaths.map(readObject));
    const templateIds = templateMetadata.map((meta) => String(meta.id));
    const featureIds = featureMetadata.map((meta) => String(meta.id));
    const templates = await loadTemplates(TEMPLATES);
    const ids = new Set<string>();

    for (const id of templateIds) {
      expect(ids.has(id), `duplicate template id: ${id}`).toBe(false);
      ids.add(id);
    }
    ids.clear();
    for (const id of featureIds) {
      expect(ids.has(id), `duplicate feature id: ${id}`).toBe(false);
      ids.add(id);
    }

    const templateIdSet = new Set(templateIds);
    const featureIdSet = new Set(featureIds);
    for (const metadata of templateMetadata) {
      expect(STACKS.has(String(metadata.stack)), `invalid stack: ${String(metadata.stack)}`).toBe(
        true,
      );
      const template = templates.find((item) => item.id === metadata.id);
      expect(template, `template failed to load: ${String(metadata.id)}`).toBeDefined();
      for (const id of stringArray(metadata.defaultFeatures)) {
        expect(
          template!.features.some((feature) => feature.id === id),
          `${String(metadata.id)} has unknown default feature ${id}`,
        ).toBe(true);
      }
    }

    for (let i = 0; i < featureMetadata.length; i++) {
      const metadata = featureMetadata[i]!;
      const path = featurePaths[i]!;
      for (const stack of stringArray(metadata.appliesTo)) {
        expect(STACKS.has(stack), `${path}: invalid appliesTo stack ${stack}`).toBe(true);
      }
      for (const templateId of stringArray(metadata.onlyFor)) {
        expect(
          templateIdSet.has(templateId),
          `${path}: unknown onlyFor template ${templateId}`,
        ).toBe(true);
      }
      for (const required of stringArray(metadata.requires)) {
        expect(featureIdSet.has(required), `${path}: unresolved requirement ${required}`).toBe(
          true,
        );
      }

      const variants = metadata.variants;
      if (variants && typeof variants === "object") {
        for (const [key, config] of Object.entries(variants as Record<string, unknown>)) {
          // "node" is the registry's documented fallback variant key.
          expect(
            STACKS.has(key) || templateIdSet.has(key) || key === "node",
            `${path}: invalid variant key ${key}`,
          ).toBe(true);
          if (config && typeof config === "object") {
            const variantConfig = config as Record<string, unknown>;
            assertDisjointDeps(variantConfig, `${path} (${key})`);
            const mergedConfig: Record<string, unknown> = {
              deps: {
                ...((metadata.deps as Record<string, unknown> | undefined) ?? {}),
                ...((variantConfig.deps as Record<string, unknown> | undefined) ?? {}),
              },
              devDeps: {
                ...((metadata.devDeps as Record<string, unknown> | undefined) ?? {}),
                ...((variantConfig.devDeps as Record<string, unknown> | undefined) ?? {}),
              },
            };
            assertDisjointDeps(mergedConfig, `${path} merged with ${key}`);
          }
        }
      }
      assertDisjointDeps(metadata, path);
    }
  });
});
