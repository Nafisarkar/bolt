import { describe, expect, it } from "bun:test";
import { symlinkSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { loadTemplates, resolveFeatures } from "../src/registry.ts";
import { scaffold } from "../src/scaffold.ts";

async function withTempDir<T>(fn: (dir: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), "bolt-fix2-"));
  try {
    return await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function writeFiles(root: string, files: Record<string, string>): Promise<void> {
  for (const [rel, content] of Object.entries(files)) {
    const full = join(root, rel);
    await mkdir(dirname(full), { recursive: true });
    await writeFile(full, content);
  }
}

async function pathExists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

async function listAllFiles(dir: string, prefix = ""): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const rel = prefix ? join(prefix, entry.name) : entry.name;
    if (entry.isDirectory()) out.push(...(await listAllFiles(join(dir, entry.name), rel)));
    else out.push(rel);
  }
  return out;
}

const TEMPLATE_META = {
  id: "demo",
  label: "Demo",
  description: "Synthetic template for regression tests",
  stack: "react" as const,
  port: 4000,
};

/** Writes a synthetic templates root (`_shared/features` + one `demo` template). */
async function makeTemplates(dir: string, files: Record<string, string>): Promise<string> {
  const root = join(dir, "templates");
  await mkdir(join(root, "_shared", "features"), { recursive: true });
  await writeFiles(join(root, "demo"), {
    "template.json": `${JSON.stringify(TEMPLATE_META, null, 2)}\n`,
    ...files,
  });
  return root;
}

async function scaffoldDemo(
  templatesRoot: string,
  targetDir: string,
  features: string[] = [],
  force = false,
): Promise<{ files: string[] }> {
  const templates = await loadTemplates(templatesRoot);
  const template = templates.find((item) => item.id === "demo");
  if (!template) throw new Error("synthetic template not loaded");
  const { selected } = resolveFeatures(template, features);
  const result = await scaffold({
    template,
    targetDir,
    packageName: "demo",
    title: "Demo",
    description: "synthetic",
    pm: "bun",
    port: 4000,
    features: selected.map((feature) => feature.id),
    force,
  });
  return { files: result.files };
}

describe("scaffold copy roots", () => {
  it("copies nested features/, template.json, variants/ and feature.json entries", async () => {
    await withTempDir(async (dir) => {
      const root = await makeTemplates(dir, {
        "package.json": '{ "name": "__PACKAGE_NAME__" }\n',
        "src/features/auth.ts": "export const auth = 1;\n",
        "src/template.json": '{ "nested": true }\n',
        "src/variants/notes.md": "nested variants\n",
        "src/feature.json": '{ "nestedFeature": true }\n',
        "features/extra/feature.json": '{ "id": "extra", "label": "Extra" }\n',
        "features/extra/extra.txt": "feature file\n",
      });
      const target = join(dir, "out");
      const { files } = await scaffoldDemo(root, target);

      // Only the template root entries are skipped; everything nested is content.
      expect(await pathExists(join(target, "template.json"))).toBe(false);
      expect(await pathExists(join(target, "features"))).toBe(false);
      expect(await pathExists(join(target, "src", "features", "auth.ts"))).toBe(true);
      expect(await pathExists(join(target, "src", "template.json"))).toBe(true);
      expect(await pathExists(join(target, "src", "variants", "notes.md"))).toBe(true);
      expect(await pathExists(join(target, "src", "feature.json"))).toBe(true);
      expect(await readFile(join(target, "src", "features", "auth.ts"), "utf8")).toBe(
        "export const auth = 1;\n",
      );

      expect(await listAllFiles(target)).toHaveLength(files.length);
      expect(files.map((file) => file.replace(/\\/g, "/")).sort()).toEqual(
        [
          "package.json",
          "src/feature.json",
          "src/features/auth.ts",
          "src/template.json",
          "src/variants/notes.md",
        ].map((file) => join(target, file).replace(/\\/g, "/")),
      );
    });
  });

  it("keeps sequential template -> feature overrides working", async () => {
    await withTempDir(async (dir) => {
      const root = await makeTemplates(dir, {
        "package.json": '{ "name": "__PACKAGE_NAME__" }\n',
        "src/app.ts": 'export const value = "template";\n',
        "features/extra/feature.json": '{ "id": "extra", "label": "Extra" }\n',
        "features/extra/src/app.ts": 'export const value = "feature";\n',
      });
      const target = join(dir, "out");
      const { files } = await scaffoldDemo(root, target, ["extra"]);

      expect(await readFile(join(target, "src", "app.ts"), "utf8")).toBe(
        'export const value = "feature";\n',
      );
      // An override is not a second file, so it must not inflate the count.
      expect(files).toHaveLength(2);
    });
  });
});

describe("scaffold duplicate destinations", () => {
  it("rejects two sources that map to one output path", async () => {
    await withTempDir(async (dir) => {
      const root = await makeTemplates(dir, {
        "package.json": '{ "name": "__PACKAGE_NAME__" }\n',
        _gitignore: "node_modules\n",
        ".gitignore": "node_modules\n",
      });
      const target = join(dir, "out");

      const error = await scaffoldDemo(root, target).catch((thrown: Error) => thrown);
      expect(error).toBeInstanceOf(Error);
      const message = (error as Error).message;
      expect(message).toMatch(/duplicate output file/i);
      expect(message).toContain("_gitignore");
      expect(message).toContain(".gitignore");
      // Planned before writing, so nothing landed in the target.
      expect(await readdir(target)).toEqual([]);
    });
  });
});

describe("scaffold empty renders", () => {
  const files = {
    "package.json": '{ "name": "__PACKAGE_NAME__" }\n',
    "src/App.tsx": "<h1>Hello</h1>\n",
    "src/App.test.tsx":
      '// @if vitest\nimport { test } from "vitest";\ntest("x", () => {});\n// @endif\n',
    "solo/never/only.ts": "// @if vitest\nconst only = 1;\n// @endif\n",
    "features/vitest/feature.json": '{ "id": "vitest", "label": "Vitest" }\n',
  };

  it("does not create files or directories for an empty render", async () => {
    await withTempDir(async (dir) => {
      const root = await makeTemplates(dir, files);
      const target = join(dir, "out");
      const { files: written } = await scaffoldDemo(root, target);

      expect(await pathExists(join(target, "src", "App.test.tsx"))).toBe(false);
      expect(await pathExists(join(target, "solo"))).toBe(false);
      expect(written.map((file) => file.replace(/\\/g, "/"))).not.toContain(
        join(target, "src", "App.test.tsx").replace(/\\/g, "/"),
      );
      // The reported count is the number of files that actually exist.
      expect(written).toHaveLength(2);
      expect(await listAllFiles(target)).toHaveLength(written.length);
      for (const file of await listAllFiles(target)) {
        const contents = await readFile(join(target, file), "utf8");
        expect(contents.trim()).not.toBe("");
      }
    });
  });

  it("keeps the file when the feature is selected", async () => {
    await withTempDir(async (dir) => {
      const root = await makeTemplates(dir, files);
      const target = join(dir, "out");
      const { files: written } = await scaffoldDemo(root, target, ["vitest"]);

      expect(await readFile(join(target, "src", "App.test.tsx"), "utf8")).toContain(
        'test("x", () => {});',
      );
      expect(await pathExists(join(target, "solo", "never", "only.ts"))).toBe(true);
      expect(written).toHaveLength(4);
      expect(await listAllFiles(target)).toHaveLength(written.length);
    });
  });
});

describe("scaffold containment", () => {
  const windowsTest = process.platform === "win32" ? it : it.skip;
  windowsTest("fails before creating directories outside the target root", async () => {
    await withTempDir(async (dir) => {
      const root = await makeTemplates(dir, {
        "package.json": '{ "name": "__PACKAGE_NAME__" }\n',
        "escape/deep/nested/payload.txt": "must not escape\n",
      });
      const target = join(dir, "target");
      const outside = join(dir, "outside");
      await mkdir(target);
      await mkdir(outside);
      symlinkSync(outside, join(target, "escape"), "junction");

      const error = await scaffoldDemo(root, target, [], true).catch((thrown: Error) => thrown);
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toMatch(/symlink|junction|outside|escape/i);

      // The junction itself stays, nothing outside and nothing new inside.
      expect(await readdir(outside)).toEqual([]);
      expect(await readdir(target)).toEqual(["escape"]);
    });
  });
});

describe("scaffold rollback", () => {
  it("removes only what this run created when rendering fails", async () => {
    await withTempDir(async (dir) => {
      const root = await makeTemplates(dir, {
        "package.json": '{ "name": "__PACKAGE_NAME__" }\n',
        "aa-first.ts": "export const ok = 1;\n",
        "zz-broken.ts": "// @if vitest\nconst broken = 1;\n",
      });
      const target = join(dir, "busy");
      await mkdir(target);
      await writeFile(join(target, "keep.txt"), "pre-existing");

      const error = await scaffoldDemo(root, target, [], true).catch((thrown: Error) => thrown);
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toMatch(/unclosed @if/i);

      // Pre-existing content survives; files created by the failed run are gone.
      expect(await readdir(target)).toEqual(["keep.txt"]);
      expect(await readFile(join(target, "keep.txt"), "utf8")).toBe("pre-existing");
    });
  });
});
