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

/** Windows device names (`con`, `nul`, `com1`, `con.txt`, ...) cannot be used as paths. */
const WINDOWS_RESERVED = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i;

export function isReservedName(name: string): boolean {
  return WINDOWS_RESERVED.test(name);
}

/** Windows silently strips a trailing dot/space, so the directory becomes unreachable. */
export function hasTrailingDotOrSpace(name: string): boolean {
  return /[. ]$/.test(name);
}

/**
 * True when `input` can be used as the created directory's name. Ordinary
 * spaces and dots inside the name are fine (`My Cool App`, `app.v2`); reserved
 * device names and trailing dots/spaces are not.
 */
export function isValidDirectoryName(input: string): boolean {
  return (
    isValidPackageName(toPackageName(input)) &&
    !isReservedName(input) &&
    !hasTrailingDotOrSpace(input)
  );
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
