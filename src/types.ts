export type Stack = "react" | "hono" | "express" | "cloudflare";
export type PkgManager = "bun" | "npm" | "pnpm" | "yarn";

export const PACKAGE_MANAGERS: PkgManager[] = ["bun", "npm", "pnpm", "yarn"];

export interface PkgConfig {
  deps?: Record<string, string>;
  devDeps?: Record<string, string>;
  scripts?: Record<string, string>;
}

/** Shape of `features/<id>/feature.json`. */
export interface FeatureJson extends PkgConfig {
  id: string;
  label: string;
  hint?: string;
  /** Only offer this feature for these template stacks. */
  appliesTo?: Stack[];
  /** Only offer this feature for these template ids (wins over appliesTo). */
  onlyFor?: string[];
  /** Per-stack overrides; also selects a `variants/<stack>` file folder. */
  variants?: Record<string, PkgConfig>;
  /** Feature that must also be selected (e.g. testing requires vitest). */
  requires?: string[];
}

/** Shape of `template.json`. */
export interface TemplateJson {
  id: string;
  label: string;
  description: string;
  stack: Stack;
  tags?: string[];
  /** Default dev server port, injected via __PORT__. */
  port?: number;
  /** Feature packs that make no sense for this template (e.g. docker for a Worker). */
  excludeFeatures?: string[];
  /** npm script started by "next steps", e.g. "dev". */
  run?: string;
  defaultFeatures?: string[];
}

export interface Feature extends FeatureJson {
  dir: string;
  /** Resolved variant name (stack, then "node" fallback). */
  variant?: string;
  variantDir?: string;
  /** deps/devDeps/scripts after applying the variant overrides. */
  config: PkgConfig;
}

export interface Template extends TemplateJson {
  dir: string;
  features: Feature[];
}

export interface RenderContext {
  tokens: Record<string, string>;
  features: Set<string>;
  stack: Stack;
  pm: PkgManager;
  templateId: string;
}

export interface ScaffoldOptions {
  template: Template;
  targetDir: string;
  packageName: string;
  title: string;
  description: string;
  pm: PkgManager;
  port: number;
  features: string[];
  force: boolean;
}

export interface ScaffoldResult {
  files: string[];
  targetDir: string;
}
