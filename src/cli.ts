#!/usr/bin/env node
import { readFile, stat } from "node:fs/promises";
import { relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import {
  type AnalysisInput,
  analyze,
  type CiState,
  type EnvFile,
} from "./analyze.ts";
import { discoverFiles, isNotFound, readSource } from "./discover.ts";
import { parseEnvFile } from "./envfile.ts";
import { fetchRepositorySettings } from "./github.ts";
import { renderJson, renderTable } from "./report.ts";
import { isScannable, scanSource } from "./scan.ts";
import { isWorkflow, scanWorkflow } from "./workflows.ts";

const HELP = `Usage: envtally [path] [flags]

Reports environment variable drift between code, .env.example, .env and
GitHub Actions secrets.

  path               Directory to check (default: .)

Flags:
  --example <file>   Example file, relative to path (default: .env.example)
  --env <file>       Local env file, relative to path (default: .env); skipped if absent
  --gh               Check workflow secrets and variables against GitHub (needs gh)
  --allow <NAME>     Ignore a variable everywhere; repeatable
  --ignore <glob>    Skip matching paths (*, **, ?); repeatable
  --strict           Exit 1 on warnings too
  --json             Print a JSON report
  --no-color         Disable colour (also: NO_COLOR); FORCE_COLOR=1 forces it on
  -h, --help         Show this help
  -v, --version      Show the version

Exit codes: 0 no errors, 1 drift found, 2 usage or runtime error
`;

function parseArguments(args: string[]) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      example: { type: "string", default: ".env.example" },
      env: { type: "string", default: ".env" },
      gh: { type: "boolean", default: false },
      allow: { type: "string", multiple: true, default: [] },
      ignore: { type: "string", multiple: true, default: [] },
      strict: { type: "boolean", default: false },
      json: { type: "boolean", default: false },
      "no-color": { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
      version: { type: "boolean", short: "v", default: false },
    },
  });
  if (positionals.length > 1) {
    throw new Error(
      `Expected one path, got ${positionals.length}: ${positionals.join(" ")}`,
    );
  }
  for (const name of values.allow) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) {
      throw new Error(`--allow expects a variable name, got "${name}"`);
    }
  }
  return { ...values, path: positionals[0] ?? "." };
}

async function readVersion(): Promise<string> {
  const manifest: unknown = JSON.parse(
    await readFile(new URL("../package.json", import.meta.url), "utf8"),
  );
  if (
    typeof manifest !== "object" ||
    manifest === null ||
    !("version" in manifest) ||
    typeof manifest.version !== "string"
  ) {
    throw new Error("Could not read the version from package.json");
  }
  return manifest.version;
}

async function isDirectory(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory();
  } catch (error) {
    if (isNotFound(error)) return false;
    throw error;
  }
}

/** Returns null when the file does not exist. */
async function loadEnvFile(
  root: string,
  file: string,
): Promise<EnvFile | null> {
  const path = resolve(root, file);
  try {
    const entries = parseEnvFile(await readFile(path, "utf8"));
    return { file: relative(root, path).replaceAll("\\", "/"), entries };
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}

async function collectReferences(
  root: string,
  files: readonly string[],
): Promise<AnalysisInput["references"]> {
  const references: {
    name: string;
    line: number;
    importMeta: boolean;
    file: string;
  }[] = [];
  for (const file of files) {
    if (!isScannable(file)) continue;
    const source = await readSource(root, file);
    if (source === null) continue;
    for (const reference of scanSource(source, file)) {
      references.push({ ...reference, file });
    }
  }
  return references;
}

async function collectCiState(
  root: string,
  files: readonly string[],
): Promise<CiState> {
  const { secrets, variables } = await fetchRepositorySettings(root);
  const references: CiState["references"][number][] = [];
  for (const file of files.filter(isWorkflow)) {
    const source = await readSource(root, file);
    if (source === null) continue;
    for (const reference of scanWorkflow(source)) {
      references.push({ ...reference, file });
    }
  }
  return { references, secrets, variables };
}

async function run(args: string[]): Promise<number> {
  const options = parseArguments(args);
  if (options.help) {
    process.stdout.write(HELP);
    return 0;
  }
  if (options.version) {
    process.stdout.write(`${await readVersion()}\n`);
    return 0;
  }

  const root = resolve(options.path);
  if (!(await isDirectory(root))) {
    throw new Error(`Not a directory: ${options.path}`);
  }
  const example = await loadEnvFile(root, options.example);
  if (example === null) {
    throw new Error(
      `Example file not found: ${options.example} (in ${root}). Create it or pass --example <file>.`,
    );
  }

  const files = await discoverFiles(root, options.ignore);
  const analysis = analyze({
    references: await collectReferences(root, files),
    example,
    env: await loadEnvFile(root, options.env),
    ci: options.gh ? await collectCiState(root, files) : null,
    allow: options.allow,
  });

  if (options.json) {
    process.stdout.write(renderJson(analysis, root));
  } else {
    const { NO_COLOR, FORCE_COLOR } = process.env;
    const supportsColor = FORCE_COLOR
      ? FORCE_COLOR !== "0"
      : process.stdout.isTTY === true;
    const color = supportsColor && !NO_COLOR && !options["no-color"];
    process.stdout.write(
      renderTable(analysis, {
        exampleFile: example.file,
        envFile: options.env,
        color,
      }),
    );
  }

  const { errors, warnings } = analysis.summary;
  return errors > 0 || (options.strict && warnings > 0) ? 1 : 0;
}

// Setting exitCode instead of calling process.exit lets piped output finish.
try {
  process.exitCode = await run(process.argv.slice(2));
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(
    `envtally: ${message}\nRun "envtally --help" for usage.\n`,
  );
  process.exitCode = 2;
}
