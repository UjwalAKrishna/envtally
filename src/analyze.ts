import type { EnvEntry } from "./envfile.ts";
import type { Reference } from "./scan.ts";
import type { WorkflowReference } from "./workflows.ts";

export type FindingKind =
  "missing-from-example" | "unused" | "missing-from-env" | "missing-in-ci";

export type Severity = "error" | "warning";

export interface Location {
  file: string;
  line: number;
}

export interface Finding {
  kind: FindingKind;
  name: string;
  severity: Severity;
  locations: Location[];
}

export interface EnvFile {
  file: string;
  entries: readonly EnvEntry[];
}

export interface CiState {
  references: readonly (WorkflowReference & { file: string })[];
  /** Names of the secrets and variables set on the repository. */
  secrets: readonly string[];
  variables: readonly string[];
}

export interface AnalysisInput {
  references: readonly (Reference & { file: string })[];
  example: EnvFile;
  /** Null when there is no local env file; the checks that need it are skipped. */
  env: EnvFile | null;
  /** Null when GitHub settings were not looked up. */
  ci: CiState | null;
  /** Names to ignore in addition to the built-in list. */
  allow: readonly string[];
}

export interface Analysis {
  summary: { referenced: number; errors: number; warnings: number };
  findings: Finding[];
}

const SEVERITY: Readonly<Record<FindingKind, Severity>> = {
  "missing-from-example": "error",
  unused: "warning",
  "missing-from-env": "warning",
  "missing-in-ci": "error",
};

/** Set by the operating system, the shell, the runtime or the CI runner, not by the project. */
const BUILT_IN = new Set(
  (
    "NODE_ENV CI PATH HOME USER SHELL PWD TERM TZ LANG TMPDIR TEMP TMP DEBUG PORT HOSTNAME " +
    "NO_COLOR FORCE_COLOR"
  ).split(" "),
);
const BUILT_IN_PREFIXES = ["GITHUB_", "RUNNER_"];
const VITE_BUILT_IN = new Set(["MODE", "DEV", "PROD", "SSR", "BASE_URL"]);

/** Collects locations per variable, in the order they are added and without duplicates. */
class LocationIndex {
  readonly byName = new Map<string, Location[]>();

  add(name: string, file: string, line: number): void {
    const locations = this.byName.get(name) ?? [];
    this.byName.set(name, locations);
    if (!locations.some((seen) => seen.file === file && seen.line === line)) {
      locations.push({ file, line });
    }
  }
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function analyze(input: AnalysisInput): Analysis {
  const allow = new Set(input.allow);
  const isAllowed = (name: string): boolean =>
    allow.has(name) ||
    BUILT_IN.has(name) ||
    BUILT_IN_PREFIXES.some((prefix) => name.startsWith(prefix));

  const findings: Finding[] = [];
  const report = (kind: FindingKind, index: LocationIndex): void => {
    for (const [name, locations] of index.byName) {
      findings.push({ kind, name, severity: SEVERITY[kind], locations });
    }
  };

  const read = new Set(input.references.map((reference) => reference.name));
  const checked = new Set<string>();
  const documented = new Set(input.example.entries.map((entry) => entry.name));
  const undocumented = new LocationIndex();
  for (const { name, file, line, importMeta } of input.references) {
    if (isAllowed(name) || (importMeta && VITE_BUILT_IN.has(name))) continue;
    checked.add(name);
    if (!documented.has(name)) undocumented.add(name, file, line);
  }
  report("missing-from-example", undocumented);

  // A commented-out key documents an optional variable, so it is never reported as unused or as
  // missing from the local env file.
  const active = ({ entries }: EnvFile): EnvEntry[] =>
    entries.filter((entry) => !entry.commented && !isAllowed(entry.name));

  const unused = new LocationIndex();
  for (const envFile of [input.example, input.env]) {
    if (envFile === null) continue;
    for (const { name, line } of active(envFile)) {
      if (!read.has(name)) unused.add(name, envFile.file, line);
    }
  }
  report("unused", unused);

  if (input.env !== null) {
    const local = new Set(active(input.env).map((entry) => entry.name));
    const absent = new LocationIndex();
    for (const { name, line } of active(input.example)) {
      if (!local.has(name)) absent.add(name, input.example.file, line);
    }
    report("missing-from-env", absent);
  }

  if (input.ci !== null) {
    // GitHub treats secret and variable names as case-insensitive.
    const upper = (names: readonly string[]): Set<string> =>
      new Set(names.map((name) => name.toUpperCase()));
    const set = {
      secrets: upper(input.ci.secrets),
      vars: upper(input.ci.variables),
    };
    const unset = new LocationIndex();
    for (const { context, name, file, line } of input.ci.references) {
      const key = name.toUpperCase();
      if (isAllowed(name) || isAllowed(key) || set[context].has(key)) continue;
      unset.add(key, file, line);
    }
    report("missing-in-ci", unset);
  }

  // "error" sorts before "warning".
  findings.sort(
    (a, b) =>
      compare(a.severity, b.severity) ||
      compare(a.name, b.name) ||
      compare(a.kind, b.kind),
  );
  const errors = findings.filter(({ severity }) => severity === "error").length;
  return {
    summary: {
      referenced: checked.size,
      errors,
      warnings: findings.length - errors,
    },
    findings,
  };
}
