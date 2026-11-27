#!/usr/bin/env bun
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8")) as {
  version?: unknown;
};
if (typeof pkg.version !== "string" || !pkg.version) {
  throw new Error("package.json must contain a non-empty version string");
}

const result = spawnSync(
  "bun",
  [
    "build",
    "--compile",
    "--minify",
    "--define",
    `process.env.BOLT_VERSION=${JSON.stringify(pkg.version)}`,
    "src/index.ts",
    "--outfile",
    "dist/bolt",
  ],
  { cwd: root, stdio: "inherit" },
);
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
