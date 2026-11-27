import { describe, expect, it } from "bun:test";
import { parseArgs } from "../src/args.ts";
import { toPackageName, toTitle } from "../src/naming.ts";
import { evalCondition, isTextFile, outputName, renderText } from "../src/render.ts";
import type { RenderContext } from "../src/types.ts";

const ctx: RenderContext = {
  tokens: {
    PACKAGE_NAME: "my-app",
    PROJECT_TITLE: "My App",
    PROJECT_DESCRIPTION: "Demo",
    PORT: "5173",
    YEAR: "2026",
    PM: "bun",
    PM_RUN: "bun run",
    TEMPLATE_ID: "react-vite",
  },
  features: new Set(["tailwind"]),
  stack: "react",
  pm: "bun",
  templateId: "react-vite",
};

describe("renderText", () => {
  it("keeps and drops @@if blocks", () => {
    const source = ["@if tailwind", "kept", "@endif", "@if biome", "dropped", "@endif"].join("\n");
    expect(renderText(source, ctx)).toBe("kept");
  });

  it("supports if-not, else and comment wrappers", () => {
    const source = [
      "/* @if-not tailwind */",
      "no tailwind",
      "/* @else */",
      "tailwind",
      "/* @endif */",
      "// @if stack:react",
      "react",
      "// @endif",
    ].join("\n");
    expect(renderText(source, ctx)).toBe("tailwind\nreact");
  });

  it("supports balanced nested if/else blocks", () => {
    const source = [
      "@if tailwind",
      "a",
      "@if stack:express",
      "wrong nested branch",
      "@else",
      "b",
      "@endif",
      "@else",
      "wrong outer branch",
      "@endif",
    ].join("\n");
    expect(renderText(source, ctx)).toBe("a\nb");
  });

  it("normalises blank lines and the trailing newline", () => {
    const source = ["a", "", "@if vitest", "test", "@endif", "", "", "b", "", ""].join("\n");
    expect(renderText(source, ctx)).toBe("a\n\nb\n");
  });

  it("removes leading blank lines left by a dropped directive block", () => {
    const source = [
      "/* @if tailwind */",
      '@import "tailwindcss";',
      "/* @endif */",
      "",
      "",
      ":root {",
      "  color: red;",
      "}",
    ].join("\n");
    const withoutTailwind = { ...ctx, features: new Set<string>() };

    expect(renderText(source, withoutTailwind)).toBe(":root {\n  color: red;\n}\n");
  });

  it("still collapses three or more blank lines to one", () => {
    const source = ["a", "", "", "", " b"].join("\n");
    expect(renderText(source, ctx)).toBe("a\n\n b\n");
  });

  it("replaces tokens", () => {
    expect(renderText("# __PROJECT_TITLE__ on port __PORT__ (__PM__)", ctx)).toBe(
      "# My App on port 5173 (bun)",
    );
  });

  it("throws on an unmatched endif", () => {
    expect(() => renderText("@endif", ctx)).toThrow();
  });

  it("throws on an unclosed if with a useful location or expression", () => {
    expect(() => renderText(["@if tailwind", "content"].join("\n"), ctx)).toThrow(
      /line 1|tailwind/i,
    );
  });
});

describe("evalCondition", () => {
  it("treats comma separated terms as OR", () => {
    expect(evalCondition("biome, tailwind", ctx)).toBe(true);
    expect(evalCondition("biome, vitest", ctx)).toBe(false);
  });

  it("supports negation", () => {
    expect(evalCondition("!tailwind", ctx)).toBe(false);
    expect(evalCondition("!biome", ctx)).toBe(true);
  });
});

describe("helpers", () => {
  it("maps template filenames to dotfiles", () => {
    expect(outputName("_gitignore")).toBe(".gitignore");
    expect(outputName("_env.example")).toBe(".env.example");
    expect(outputName("package.json")).toBe("package.json");
    expect(outputName("__root.tsx")).toBe("__root.tsx");
    expect(outputName("biome.json.template")).toBe("biome.json");
  });

  it("detects text files", () => {
    expect(isTextFile("src/App.tsx")).toBe(true);
    expect(isTextFile("Dockerfile")).toBe(true);
    expect(isTextFile("_gitignore")).toBe(true);
    expect(isTextFile("logo.png")).toBe(false);
  });

  it("normalizes package names and titles", () => {
    expect(toPackageName("My Cool App!")).toBe("my-cool-app");
    expect(toPackageName("__weird__name")).toBe("weird__name");
    expect(toTitle("my-cool-app")).toBe("My Cool App");
  });
});

describe("parseArgs", () => {
  it("parses flags in every supported form", () => {
    const args = parseArgs([
      "my-app",
      "-t",
      "express",
      "-f=biome,vitest",
      "--pm",
      "pnpm",
      "--port=4000",
      "--no-install",
      "--no-git",
      "-y",
    ]);
    expect(args).toMatchObject({
      dir: "my-app",
      template: "express",
      features: ["biome", "vitest"],
      pm: "pnpm",
      port: 4000,
      install: false,
      git: false,
      yes: true,
    });
  });

  it("supports the list subcommand and resets features with none", () => {
    expect(parseArgs(["list"]).list).toBe(true);
    expect(parseArgs(["app", "-f", "none"]).features).toEqual([]);
  });

  it("rejects unknown options and bad ports", () => {
    expect(() => parseArgs(["--nope"])).toThrow(/Unknown option/);
    expect(() => parseArgs(["--port", "abc"])).toThrow(/Invalid port/);
    expect(() => parseArgs(["--pm", "deno"])).toThrow(/Unknown package manager/);
  });
});
