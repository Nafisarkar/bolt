const INVALID_CHARS = /[^a-z0-9._-]+/g;

/** Turns arbitrary input into a valid, lowercase npm package/directory name. */
export function toPackageName(input: string): string {
  const name = input
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/^[._]+/, "")
    .replace(INVALID_CHARS, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
  return name || "app";
}

const NPM_NAME = /^(?:@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/;

export function isValidPackageName(name: string): boolean {
  return name.length > 0 && name.length <= 214 && NPM_NAME.test(name);
}

/** "my-cool-app" -> "My Cool App" */
export function toTitle(name: string): string {
  return name
    .replace(/^@[^/]+\//, "")
    .split(/[-_.\s]+/)
    .filter(Boolean)
    .map((word) => word[0]!.toUpperCase() + word.slice(1))
    .join(" ");
}

export function npmRunPrefix(pm: string): string {
  return pm === "yarn" ? "yarn" : `${pm} run`;
}
