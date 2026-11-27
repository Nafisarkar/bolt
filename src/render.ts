import type { RenderContext } from "./types.ts";

/**
 * Line-based conditional directives:
 *
 *   // @if tailwind
 *   // @if-not stack:react
 *   // @else
 *   // @endif
 *
 * The `//`, `#`, `--`, block-comment (`/* ... *\/`) and HTML wrappers are all
 * optional, so the same syntax works in TS, JSON, CSS, YAML and Markdown.
 */
const DIRECTIVE =
  /^\s*(?:(?:\/\/|#|--|\/\*|<!--)\s*)?@(if-not|if|else|endif)(?:\s+(.+?))?\s*(?:\*\/|-->)?\s*$/;

const TOKEN =
  /__(PROJECT_TITLE|PROJECT_DESCRIPTION|PACKAGE_NAME|PORT|YEAR|PM_RUN|PM|TEMPLATE_ID)__/g;

type Frame = { active: boolean; emitted: boolean; line: number; expression: string };

function evalTerm(term: string, ctx: RenderContext): boolean {
  const trimmed = term.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith("!")) return !evalTerm(trimmed.slice(1), ctx);

  const separator = trimmed.indexOf(":");
  if (separator !== -1) {
    const key = trimmed.slice(0, separator);
    const value = trimmed.slice(separator + 1);
    switch (key) {
      case "stack":
        return ctx.stack === value;
      case "pm":
        return ctx.pm === value;
      case "template":
        return ctx.templateId === value;
      default:
        return ctx.features.has(trimmed);
    }
  }

  return ctx.features.has(trimmed);
}

/** Comma-separated terms are OR-ed: `@if tailwind, stack:react`. */
export function evalCondition(expression: string, ctx: RenderContext): boolean {
  if (!expression.trim()) return false;
  return expression.split(",").some((term) => evalTerm(term, ctx));
}

export function replaceTokens(text: string, tokens: Record<string, string>): string {
  return text.replace(TOKEN, (_match, key: string) => tokens[key] ?? "");
}

export function renderText(text: string, ctx: RenderContext): string {
  const lines = text.split(/\r?\n/);
  const stack: Frame[] = [];
  const output: string[] = [];
  const isActive = () => stack.every((frame) => frame.active);

  for (const [index, line] of lines.entries()) {
    const match = line.match(DIRECTIVE);
    if (match) {
      const kind = match[1]!;
      const expression = (match[2] ?? "").trim();

      if (kind === "if" || kind === "if-not") {
        const result = evalCondition(expression, ctx);
        const active = kind === "if" ? result : !result;
        stack.push({ active, emitted: active, line: index + 1, expression });
        continue;
      }

      if (kind === "else") {
        const frame = stack.pop();
        if (!frame) throw new Error(`@else without @if near: ${line.trim()}`);
        stack.push({ ...frame, active: !frame.emitted, emitted: true });
        continue;
      }

      if (!stack.pop()) throw new Error(`@endif without @if near: ${line.trim()}`);
      continue;
    }

    if (isActive()) output.push(line);
  }

  if (stack.length > 0) {
    const frame = stack[stack.length - 1]!;
    throw new Error(
      `Unclosed @if on line ${frame.line}: ${frame.expression || "(empty expression)"}`,
    );
  }

  // Removing a directive block can leave doubled blank lines or a leading one.
  const joined = output.join("\n");
  const collapsed = joined.replace(/\n{3,}/g, "\n\n");
  const withoutLeadingBlanks = collapsed.replace(/^(?:[ \t]*\n)+/, "");
  const needsTrailingNewline =
    /\n+$/.test(joined) || collapsed !== joined || withoutLeadingBlanks !== collapsed;
  const normalized = withoutLeadingBlanks.replace(/\n+$/, "");
  const rendered = needsTrailingNewline ? `${normalized}\n` : normalized;
  return replaceTokens(rendered, ctx.tokens);
}

/** Text files that get directive + token processing. Everything else is copied raw. */
const TEXT_EXTENSIONS = new Set([
  "",
  "cjs",
  "css",
  "csv",
  "env",
  "example",
  "gitignore",
  "graphql",
  "html",
  "js",
  "json",
  "json5",
  "jsonc",
  "jsx",
  "local",
  "md",
  "mdx",
  "mjs",
  "npmrc",
  "prettierrc",
  "prisma",
  "scss",
  "sh",
  "sql",
  "svg",
  "toml",
  "ts",
  "tsx",
  "txt",
  "yaml",
  "yml",
]);

const TEXT_BASENAMES = new Set(["Dockerfile", "Makefile", "Procfile", "bunfig.toml", "nginx.conf"]);

export function isTextFile(path: string): boolean {
  const base = path.split(/[\\/]/).pop() ?? "";
  if (TEXT_BASENAMES.has(base)) return true;
  const name = (base.startsWith("_") ? base.slice(1) : base).replace(/\.template$/, "");
  if (!name.includes(".")) return TEXT_EXTENSIONS.has("");
  const extension = name.split(".").pop()!.toLowerCase();
  return TEXT_EXTENSIONS.has(extension);
}

/**
 * `_gitignore` -> `.gitignore`, `_env.example` -> `.env.example`. A double
 * underscore is an escape hatch for real files such as TanStack's `__root.tsx`,
 * and a `.template` suffix is dropped (`biome.json.template` -> `biome.json`).
 */
export function outputName(name: string): string {
  const stripped = name.replace(/\.template$/, "");
  if (!stripped.startsWith("_") || stripped.startsWith("__")) return stripped;
  return `.${stripped.slice(1)}`;
}
