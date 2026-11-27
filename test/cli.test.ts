import { describe, expect, it } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { copyFile, mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const BUILT_CLI = resolve(import.meta.dir, "../dist/index.js");
const builtCliTest = existsSync(BUILT_CLI) ? it : it.skip;

describe("CLI process behavior", () => {
  builtCliTest(
    "prints help for non-TTY no-args invocation without a templates directory",
    async () => {
      const temp = await mkdtemp(join(tmpdir(), "bolt-cli-"));
      try {
        const isolatedDist = join(temp, "isolated", "dist");
        const cwd = join(temp, "empty-cwd");
        await mkdir(isolatedDist, { recursive: true });
        await mkdir(cwd);
        await copyFile(BUILT_CLI, join(isolatedDist, "index.js"));

        const result = spawnSync(process.execPath, [join(isolatedDist, "index.js")], {
          cwd,
          encoding: "utf8",
          windowsHide: true,
        });
        expect(result.error).toBeUndefined();
        expect(result.status).toBe(0);
        expect(`${result.stdout}\n${result.stderr}`).toContain("Usage");
      } finally {
        await rm(temp, { recursive: true, force: true });
      }
    },
  );
});
