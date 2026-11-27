import { describe, expect, it } from "bun:test";
import { symlinkSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { loadTemplates, resolveFeatures } from "../src/registry.ts";
import { scaffold } from "../src/scaffold.ts";

const TEMPLATES = resolve(import.meta.dir, "../templates");

async function withTempDir<T>(fn: (dir: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), "bolt-"));
  try {
    return await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

describe("registry", () => {
  it("loads every template with its feature packs", async () => {
    const templates = await loadTemplates(TEMPLATES);
    expect(templates.map((template) => template.id).sort()).toEqual([
      "express",
      "hono",
      "hono-cloudflare",
      "hono-react",
      "react-router",
      "react-tanstack",
      "react-vite",
    ]);

    for (const template of templates) {
      const ids = template.features.map((feature) => feature.id);
      expect(ids).toContain("biome");
      expect(ids).not.toContain("docker");
      expect(ids).not.toContain("eslint");
      expect(ids).not.toContain("prettier");
      expect(template.port).toBeGreaterThan(0);
      if (template.stack === "react") {
        expect(template.defaultFeatures).toContain("tailwind");
      }
    }
  });

  it("resolves variant files and configs per stack", async () => {
    const templates = await loadTemplates(TEMPLATES);
    const react = templates.find((template) => template.id === "react-vite")!;
    const hono = templates.find((template) => template.id === "hono")!;

    const reactVitest = react.features.find((feature) => feature.id === "vitest")!;
    expect(reactVitest.variant).toBe("react");
    expect(reactVitest.config.devDeps).toHaveProperty("jsdom");

    expect(reactVitest.variantDir).toEndWith(join("variants", "react"));

    const honoVitest = hono.features.find((feature) => feature.id === "vitest")!;
    expect(honoVitest.variant).toBeUndefined();
    expect(honoVitest.config.devDeps).not.toHaveProperty("jsdom");
  });

  it("flags unknown features", async () => {
    const templates = await loadTemplates(TEMPLATES);
    const express = templates.find((template) => template.id === "express")!;
    expect(resolveFeatures(express, ["tailwind"]).unknown).toEqual(["tailwind"]);
    expect(resolveFeatures(express, ["vitest"]).selected.map((f) => f.id)).toEqual(["vitest"]);
  });

  it("resolves transitive feature requirements and reports dependency cycles", async () => {
    const templates = await loadTemplates(TEMPLATES);
    const base = templates.find((template) => template.id === "express")!;
    const feature = base.features[0]!;
    const features = [
      { ...feature, id: "a", requires: ["b"] },
      { ...feature, id: "b", requires: ["c"] },
      { ...feature, id: "c", requires: [] },
    ];
    const template = { ...base, features };

    expect(resolveFeatures(template, ["a"]).selected.map((item) => item.id)).toEqual([
      "a",
      "b",
      "c",
    ]);

    const cyclic = {
      ...template,
      features: [
        { ...feature, id: "a", requires: ["b"] },
        { ...feature, id: "b", requires: ["a"] },
      ],
    };
    expect(resolveFeatures(cyclic, ["a"]).missingDeps).toContain("dependency cycle: a -> b -> a");
  });

  it("keeps drizzle off React templates and picks the right driver files", async () => {
    const templates = await loadTemplates(TEMPLATES);
    const ids = templates.map((template) => template.id);
    for (const id of ["react-vite", "react-router", "react-tanstack"]) {
      const template = templates.find((item) => item.id === id)!;
      expect(resolveFeatures(template, ["drizzle"]).unknown).toEqual(["drizzle"]);
    }
    expect(ids).toContain("hono-react");

    const hono = templates.find((item) => item.id === "hono")!;
    const honoDrizzle = hono.features.find((feature) => feature.id === "drizzle")!;
    expect(honoDrizzle.variant).toBe("node");
    expect(honoDrizzle.config.scripts).toHaveProperty("db:migrate", "drizzle-kit migrate");

    const fullstack = templates.find((item) => item.id === "hono-react")!;
    const fullstackDrizzle = fullstack.features.find((feature) => feature.id === "drizzle")!;
    expect(fullstackDrizzle.variant).toBe("hono-react");
    expect(fullstackDrizzle.variantDir).toEndWith(join("variants", "hono-react"));
    expect(fullstackDrizzle.config.scripts?.["db:migrate"]).toContain(
      "wrangler d1 migrations apply",
    );
  });
});

describe("scaffold", () => {
  it("writes React files, merges features and strips directives", async () => {
    await withTempDir(async (dir) => {
      const templates = await loadTemplates(TEMPLATES);
      const template = templates.find((item) => item.id === "react-vite")!;
      const { selected } = resolveFeatures(template, ["biome", "tailwind", "vitest"]);
      const target = join(dir, "my-app");

      await scaffold({
        template,
        targetDir: target,
        packageName: "my-app",
        title: "My App",
        description: "desc",
        pm: "bun",
        port: 5200,
        features: selected.map((feature) => feature.id),
        force: false,
      });

      const pkg = JSON.parse(await readFile(join(target, "package.json"), "utf8"));
      expect(pkg.name).toBe("my-app");
      expect(pkg.scripts.check).toBe("biome check .");
      expect(pkg.devDependencies).toHaveProperty("tailwindcss");
      expect(pkg.devDependencies).toHaveProperty("@biomejs/biome");

      const app = await readFile(join(target, "src", "App.tsx"), "utf8");
      expect(app).toContain("My App");
      expect(app).not.toContain("@if");
      expect(app).toContain("Tailwind CSS is wired up");

      const viteConfig = await readFile(join(target, "vite.config.ts"), "utf8");
      expect(viteConfig).toContain("const plugins = [react(), tailwindcss()]");
      expect(viteConfig).not.toContain("test:");
      expect(await Bun.file(join(target, "vitest.config.ts")).exists()).toBe(true);
      expect(await Bun.file(join(target, ".gitignore")).exists()).toBe(true);
    });
  });

  it("renders tokens inside feature scripts and writes driver files", async () => {
    await withTempDir(async (dir) => {
      const templates = await loadTemplates(TEMPLATES);
      const template = templates.find((item) => item.id === "hono-react")!;
      const { selected } = resolveFeatures(template, ["drizzle"]);
      const target = join(dir, "fullstack");

      await scaffold({
        template,
        targetDir: target,
        packageName: "fullstack",
        title: "Fullstack",
        description: "desc",
        pm: "bun",
        port: 5173,
        features: selected.map((feature) => feature.id),
        force: false,
      });

      const pkg = JSON.parse(await readFile(join(target, "package.json"), "utf8"));
      expect(pkg.dependencies).toHaveProperty("drizzle-orm");
      expect(pkg.devDependencies).toHaveProperty("drizzle-kit");
      expect(pkg.scripts["db:migrate"]).toBe("wrangler d1 migrations apply fullstack-db --local");

      expect(await Bun.file(join(target, "worker", "db", "schema.ts")).exists()).toBe(true);
      expect(await Bun.file(join(target, "src", "db", "schema.ts")).exists()).toBe(false);

      const wrangler = await readFile(join(target, "wrangler.jsonc"), "utf8");
      expect(wrangler).toContain("d1_databases");
      expect(wrangler).toContain("fullstack-db");
      expect(wrangler).not.toContain("@if");
    });
  });

  it("refuses non-empty directories without force", async () => {
    await withTempDir(async (dir) => {
      const templates = await loadTemplates(TEMPLATES);
      const template = templates.find((item) => item.id === "express")!;
      await Bun.write(join(dir, "keep.txt"), "x");

      await expect(
        scaffold({
          template,
          targetDir: dir,
          packageName: "app",
          title: "App",
          description: "desc",
          pm: "bun",
          port: 3000,
          features: [],
          force: false,
        }),
      ).rejects.toThrow(/not empty/);
    });
  });

  const windowsTest = process.platform === "win32" ? it : it.skip;
  windowsTest("refuses to write through a junction outside the target", async () => {
    await withTempDir(async (dir) => {
      const templates = await loadTemplates(TEMPLATES);
      const base = templates.find((item) => item.id === "express")!;
      const templateDir = join(dir, "fixture-template");
      const target = join(dir, "target");
      const outside = join(dir, "outside");
      await mkdir(join(templateDir, "escape"), { recursive: true });
      await writeFile(join(templateDir, "escape", "payload.txt"), "must not escape");
      await mkdir(target);
      await mkdir(outside);
      symlinkSync(outside, join(target, "escape"), "junction");

      await expect(
        scaffold({
          template: { ...base, dir: templateDir, features: [] },
          targetDir: target,
          packageName: "app",
          title: "App",
          description: "desc",
          pm: "bun",
          port: 3000,
          features: [],
          force: true,
        }),
      ).rejects.toThrow(/symlink|junction|outside|escape/i);
      expect(await Bun.file(join(outside, "payload.txt")).exists()).toBe(false);
    });
  });
});
