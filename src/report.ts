import type { Analysis, Finding } from "./analyze.ts";

export interface TableOptions {
  /** Names of the compared files, as shown in the finding column. */
  exampleFile: string;
  envFile: string;
  color: boolean;
}

type Style = "bold" | "dim" | "red" | "yellow" | "green";

const ANSI: Readonly<Record<Style, number>> = {
  bold: 1,
  dim: 2,
  red: 31,
  green: 32,
  yellow: 33,
};

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

function describe(finding: Finding, options: TableOptions): string {
  switch (finding.kind) {
    case "missing-from-example":
      return `missing from ${options.exampleFile}`;
    case "unused":
      return "never read in code";
    case "missing-from-env":
      return `missing from ${options.envFile}`;
    case "missing-in-ci":
      return "not set on GitHub";
  }
}

export function renderTable(
  { summary, findings }: Analysis,
  options: TableOptions,
): string {
  const paint = (style: Style, text: string): string =>
    options.color ? `\u001b[${ANSI[style]}m${text}\u001b[0m` : text;
  const referenced = plural(summary.referenced, "referenced variable");

  if (findings.length === 0) {
    return `${paint("green", "✓")} No drift across ${referenced}\n`;
  }

  const rows = findings.map((finding) => ({
    finding,
    description: describe(finding, options),
  }));
  const width = (header: string, cells: string[]): number =>
    Math.max(header.length, ...cells.map((cell) => cell.length)) + 2;
  const nameWidth = width(
    "VARIABLE",
    findings.map(({ name }) => name),
  );
  const descriptionWidth = width(
    "FINDING",
    rows.map(({ description }) => description),
  );

  const header = `   ${"VARIABLE".padEnd(nameWidth)}${"FINDING".padEnd(descriptionWidth)}LOCATION`;
  const lines = [paint("dim", header)];
  for (const { finding, description } of rows) {
    const marker =
      finding.severity === "error" ? paint("red", "✗") : paint("yellow", "!");
    const [first] = finding.locations;
    const more = finding.locations.length - 1;
    lines.push(
      ` ${marker} ${paint("bold", finding.name.padEnd(nameWidth))}` +
        description.padEnd(descriptionWidth) +
        (first === undefined ? "" : `${first.file}:${first.line}`) +
        (more > 0 ? paint("dim", ` +${more} more`) : ""),
    );
  }

  const errors = plural(summary.errors, "error");
  const warnings = plural(summary.warnings, "warning");
  const counts = [
    summary.errors > 0 ? paint("red", errors) : errors,
    summary.warnings > 0 ? paint("yellow", warnings) : warnings,
  ].join(", ");
  return `${lines.join("\n")}\n\n${counts} across ${referenced}\n`;
}

export function renderJson(
  { summary, findings }: Analysis,
  root: string,
): string {
  const report = {
    version: 1,
    root: root.replaceAll("\\", "/"),
    summary,
    findings,
  };
  return `${JSON.stringify(report, null, 2)}\n`;
}
