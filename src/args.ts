import { PACKAGE_MANAGERS, type PkgManager } from "./types.ts";

export interface CliArgs {
  help: boolean;
  version: boolean;
  list: boolean;
  dir?: string;
  template?: string;
  features?: string[];
  pm?: PkgManager;
  install?: boolean;
  git?: boolean;
  open?: boolean;
  yes: boolean;
  force: boolean;
  port?: number;
}

export const HELP = `
  bolt — scaffold React, Hono and Express apps

  Usage
    bolt [directory] [options]
    bolt list

  Options
    -t, --template <id>     Template id (see "bolt list")
    -f, --features <ids>    Comma separated feature packs, e.g. biome,tailwind
        --port <number>     Dev server port written into the project
    -p, --pm <name>         Package manager: ${PACKAGE_MANAGERS.join(" | ")} (default: bun)
        --install           Install dependencies
        --no-install        Skip dependency installation
        --git               Initialise a git repository with a first commit
        --no-git            Skip git initialisation
        --open              Open the project in $EDITOR / VS Code
        --no-open           Do not open an editor
    -y, --yes               Accept defaults, no prompts
        --force             Write into a non-empty directory
    -l, --list              List available templates and feature packs
    -h, --help              Show this help
    -v, --version           Show the version

  Examples
    bolt my-app
    bolt my-api --template express --features biome,drizzle --no-install
    bolt web -t react-vite -f tailwind,vitest -y
    bolt list
`.trim();

function normalizePm(value: string): PkgManager | undefined {
  return PACKAGE_MANAGERS.includes(value as PkgManager) ? (value as PkgManager) : undefined;
}

/**
 * Tiny dependency-free argument parser. Supports `--flag`, `--flag=value`,
 * `--flag value`, `--no-flag`, short flags and clustered positional input.
 */
export function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = {
    help: false,
    version: false,
    list: false,
    yes: false,
    force: false,
  };
  const positionals: string[] = [];
  const unknown: string[] = [];

  const takeValue = (index: number, inline: string | undefined): string | undefined => {
    if (inline !== undefined) return inline;
    return argv[index + 1];
  };

  for (let i = 0; i < argv.length; i += 1) {
    const raw = argv[i]!;
    if (!raw.startsWith("-") || raw === "-") {
      positionals.push(raw);
      continue;
    }
    const [flagPart, inline] = raw.split(/=(.*)/s);
    const flag = flagPart!;

    switch (flag) {
      case "-h":
      case "--help":
        args.help = true;
        break;
      case "-v":
      case "--version":
        args.version = true;
        break;
      case "-l":
      case "--list":
        args.list = true;
        break;
      case "-y":
      case "--yes":
        args.yes = true;
        break;
      case "--force":
        args.force = true;
        break;
      case "-t":
      case "--template": {
        const value = takeValue(i, inline);
        if (value === undefined) throw new Error(`${flag} requires a value`);
        args.template = value;
        if (inline === undefined) i += 1;
        break;
      }
      case "-f":
      case "--features": {
        const value = takeValue(i, inline);
        if (value === undefined) throw new Error(`${flag} requires a value`);
        args.features = value
          .split(",")
          .map((id) => id.trim())
          .filter((id) => Boolean(id) && id !== "none");
        if (inline === undefined) i += 1;
        break;
      }
      case "-p":
      case "--pm": {
        const value = takeValue(i, inline);
        if (value === undefined) throw new Error(`${flag} requires a value`);
        const pm = normalizePm(value);
        if (!pm) throw new Error(`Unknown package manager "${value}"`);
        args.pm = pm;
        if (inline === undefined) i += 1;
        break;
      }
      case "--port": {
        const value = takeValue(i, inline);
        if (value === undefined) throw new Error(`${flag} requires a value`);
        const port = Number(value);
        if (!Number.isInteger(port) || port < 1 || port > 65535) {
          throw new Error(`Invalid port "${value}"`);
        }
        args.port = port;
        if (inline === undefined) i += 1;
        break;
      }
      case "--install":
        args.install = true;
        break;
      case "--no-install":
        args.install = false;
        break;
      case "--git":
        args.git = true;
        break;
      case "--no-git":
        args.git = false;
        break;
      case "--open":
        args.open = true;
        break;
      case "--no-open":
        args.open = false;
        break;
      default:
        unknown.push(flag);
        break;
    }
  }

  if (unknown.length > 0) {
    throw new Error(`Unknown option(s): ${unknown.join(", ")}\nRun "bolt --help" for usage.`);
  }

  // Subcommand style aliases: `bolt list`, `bolt new <dir>`.
  const [first] = positionals;
  if (first === "list" || first === "ls") {
    args.list = true;
    positionals.shift();
  } else if (first === "new" || first === "init" || first === "create") {
    positionals.shift();
  }

  if (positionals.length > 1) {
    throw new Error(`Expected at most one directory, got: ${positionals.join(" ")}`);
  }
  if (positionals[0]) args.dir = positionals[0];

  return args;
}
