import { describe, expect, it } from "bun:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { loadTemplates, resolveFeatures } from "../src/registry.ts";
import { scaffold } from "../src/scaffold.ts";

const TEMPLATES = resolve(import.meta.dir, "../templates");

async function withTempDir<T>(fn: (dir: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), "templatetree-"));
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
      "react-router",
      "react-vite",
    ]);

    for (const template of templates) {
      expect(template.features.map((feature) => feature.id)).toContain("eslint");
      expect(template.port).toBeGreaterThan(0);
    }
  });

  it("resolves variant files and configs per stack", async () => {
    const templates = await loadTemplates(TEMPLATES);
    const react = templates.find((template) => template.id === "react-vite")!;
    const hono = templates.find((template) => template.id === "hono")!;

    const reactDocker = react.features.find((feature) => feature.id === "docker")!;
    expect(reactDocker.variant).toBe("react");
    expect(reactDocker.variantDir).toEndWith(join("variants", "react"));

    const honoDocker = hono.features.find((feature) => feature.id === "docker")!;
    expect(honoDocker.variant).toBe("node");

    const reactEslint = react.features.find((feature) => feature.id === "eslint")!;
    expect(reactEslint.config.devDeps).toHaveProperty("eslint-plugin-react-hooks");

    const honoEslint = hono.features.find((feature) => feature.id === "eslint")!;
    expect(honoEslint.config.devDeps).not.toHaveProperty("eslint-plugin-react-hooks");
  });

  it("flags unknown features", async () => {
    const templates = await loadTemplates(TEMPLATES);
    const express = templates.find((template) => template.id === "express")!;
    expect(resolveFeatures(express, ["tailwind"]).unknown).toEqual(["tailwind"]);
    expect(resolveFeatures(express, ["vitest"]).selected.map((f) => f.id)).toEqual(["vitest"]);
  });
});

describe("scaffold", () => {
  it("writes React files, merges features and strips directives", async () => {
    await withTempDir(async (dir) => {
      const templates = await loadTemplates(TEMPLATES);
      const template = templates.find((item) => item.id === "react-vite")!;
      const { selected } = resolveFeatures(template, ["eslint", "tailwind", "docker"]);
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
      expect(pkg.scripts.lint).toBe("eslint .");
      expect(pkg.devDependencies).toHaveProperty("tailwindcss");

      const app = await readFile(join(target, "src", "App.tsx"), "utf8");
      expect(app).toContain("My App");
      expect(app).not.toContain("@if");
      expect(app).toContain("Tailwind CSS is wired up");

      const dockerfile = await readFile(join(target, "Dockerfile"), "utf8");
      expect(dockerfile).toContain("nginx");
      expect(await Bun.file(join(target, ".gitignore")).exists()).toBe(true);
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
});
