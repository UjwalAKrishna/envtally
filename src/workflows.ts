export type WorkflowContext = "secrets" | "vars";

export interface WorkflowReference {
  context: WorkflowContext;
  name: string;
  line: number;
}

const REFERENCE =
  /(?<![\w.-])(?<context>secrets|vars)(?:\.(?<dotted>[A-Za-z_][A-Za-z0-9_]*)(?![\w-])|\[\s*'(?<quoted>[A-Za-z_][A-Za-z0-9_]*)'\s*\])/g;

function count(text: string, char: string): number {
  return text.split(char).length - 1;
}

/** Blanks a YAML comment. A `#` after an unbalanced quote is taken to be part of a string. */
function blankComment(line: string): string {
  for (const match of line.matchAll(/(?:^|\s)#/g)) {
    const before = line.slice(0, match.index);
    if (count(before, '"') % 2 === 0 && count(before, "'") % 2 === 0) {
      return before.padEnd(line.length);
    }
  }
  return line;
}

/**
 * Finds `secrets.NAME` and `vars.NAME` in a GitHub Actions workflow. Only expressions are searched
 * (`${{ ... }}` and `if:` conditions), so a path such as `config/secrets.yml` is not a reference.
 */
export function scanWorkflow(text: string): WorkflowReference[] {
  const source = text.split("\n").map(blankComment).join("\n");
  const references: WorkflowReference[] = [];
  const expressions =
    /\$\{\{[\s\S]*?\}\}|^[ \t]*(?:-[ \t]+)?if:(?!.*\$\{\{).*$/gm;
  for (const expression of source.matchAll(expressions)) {
    for (const match of expression[0].matchAll(REFERENCE)) {
      const { context, dotted, quoted } = match.groups ?? {};
      const name = dotted ?? quoted;
      if (name === undefined) continue;
      const offset = expression.index + match.index;
      references.push({
        context: context === "vars" ? "vars" : "secrets",
        name,
        line: count(source.slice(0, offset), "\n") + 1,
      });
    }
  }
  return references;
}

export function isWorkflow(file: string): boolean {
  return /^\.github\/workflows\/[^/]+\.ya?ml$/.test(file);
}
