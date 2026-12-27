import { type Language, type MaskedSource, maskSource } from "./mask.ts";

/** One place in the code that reads an environment variable by name. */
export interface Reference {
  name: string;
  line: number;
  /** Read through `import.meta.env`, where Vite defines a few names itself. */
  importMeta: boolean;
}

const LANGUAGES: Readonly<Record<string, Language>> = {
  ".js": "js",
  ".jsx": "js",
  ".mjs": "js",
  ".cjs": "js",
  ".ts": "js",
  ".tsx": "js",
  ".mts": "js",
  ".cts": "js",
  ".vue": "markup",
  ".svelte": "markup",
  ".astro": "markup",
  ".py": "python",
  ".go": "go",
  ".rb": "ruby",
};

const NAME = "[A-Za-z_][A-Za-z0-9_]*";
const QUOTED = `(?<quote>["'])(?<name>${NAME})\\k<quote>`;

const JS_ENV =
  "(?<![\\w$])(?<object>process\\s*\\??\\.\\s*env|import\\.meta\\.env|Bun\\.env)(?![\\w$])";

// Every pattern requires the name to be the whole argument, so `getenv("PREFIX_" + key)` is dynamic
// and does not match.
const JS_PATTERNS = [
  // A value from the environment is a string, so `process.env.hasOwnProperty(...)` is not a variable.
  `${JS_ENV}\\s*\\??\\.\\s*(?<name>${NAME})(?![\\w$])(?!\\s*\\()`,
  `${JS_ENV}\\s*(?:\\?\\.)?\\s*\\[\\s*(?<quote>["'\`])(?<name>${NAME})\\k<quote>\\s*\\]`,
  `(?<![\\w$])Deno\\.env\\.get\\(\\s*${QUOTED}\\s*,?\\s*\\)`,
];

const JS_DESTRUCTURING = new RegExp(
  `\\}\\s*(?::[^=;{}()]*)?=\\s*${JS_ENV}(?!\\s*(?:\\?\\.|\\.|\\[))`,
  "g",
);

const GO_PATTERNS = [
  `(?<![\\w.])os\\.(?:Getenv|LookupEnv)\\(\\s*(?<quote>["\`])(?<name>${NAME})\\k<quote>\\s*,?\\s*\\)`,
];

const RUBY_PATTERNS = [
  `(?<![\\w.])ENV\\[\\s*${QUOTED}\\s*\\]`,
  `(?<![\\w.])ENV\\.fetch\\(\\s*${QUOTED}\\s*[,)]`,
];

function pythonPatterns(code: string): string[] {
  const environ = (prefix: string): string[] => [
    `(?<![\\w.])${prefix}environ\\s*\\[\\s*${QUOTED}\\s*\\]`,
    `(?<![\\w.])${prefix}environ\\s*\\.\\s*get\\(\\s*${QUOTED}\\s*[,)]`,
  ];
  const getenv = (prefix: string): string =>
    `(?<![\\w.])${prefix}getenv\\(\\s*${QUOTED}\\s*[,)]`;

  const patterns = [...environ("os\\."), getenv("os\\.")];
  const imported = new Set<string>();
  for (const match of code.matchAll(
    /^[ \t]*from[ \t]+os[ \t]+import[ \t]+(?:\(([^)]*)\)|(.*))/gm,
  )) {
    for (const item of (match[1] ?? match[2] ?? "").split(",")) {
      imported.add(item.trim());
    }
  }
  if (imported.has("environ")) patterns.push(...environ(""));
  if (imported.has("getenv")) patterns.push(getenv(""));
  return patterns;
}

function patternsFor(language: Language, code: string): string[] {
  switch (language) {
    case "js":
    case "markup":
      return JS_PATTERNS;
    case "python":
      return pythonPatterns(code);
    case "go":
      return GO_PATTERNS;
    case "ruby":
      return RUBY_PATTERNS;
  }
}

/** `process.env.X = "1"` and `delete process.env.X` set up the environment; they do not read it. */
function isWrite(code: string, start: number, end: number): boolean {
  return (
    /^\s*=(?![=~>])/.test(code.slice(end, end + 200)) ||
    /(?:^|[^\w$.])(?:delete|del)\s+$/.test(
      code.slice(Math.max(0, start - 20), start),
    )
  );
}

/** Splits the pattern closed by the brace at `close` into its top-level entries. */
function destructuredEntries(
  { code, isString }: MaskedSource,
  close: number,
): { text: string; offset: number }[] {
  const commas: number[] = [];
  let depth = 0;
  for (let i = close; i >= 0; i--) {
    const char = code[i] ?? "";
    if (isString(i)) continue;
    if ("}])".includes(char)) depth++;
    else if (char === "," && depth === 1) commas.push(i);
    else if ("{[(".includes(char) && --depth === 0) {
      const bounds = [i, ...commas.reverse(), close];
      return bounds.slice(1).map((end, index) => {
        const start = (bounds[index] ?? i) + 1;
        const text = code.slice(start, end);
        const trimmed = text.trimStart();
        return { text: trimmed, offset: start + text.length - trimmed.length };
      });
    }
  }
  return [];
}

const DESTRUCTURED_KEY = new RegExp(
  `^(?<quote>["']?)(?<name>${NAME})\\k<quote>\\s*(?:[:=]|$)`,
);

export function isScannable(file: string): boolean {
  return languageOf(file) !== undefined;
}

function languageOf(file: string): Language | undefined {
  const dot = file.lastIndexOf(".");
  return dot === -1 ? undefined : LANGUAGES[file.slice(dot).toLowerCase()];
}

/**
 * Finds every environment variable read by a literal name. The language comes from the file
 * extension. References in comments and in plain string contents do not count; references in
 * interpolated expressions (`${process.env.X}`) do.
 */
export function scanSource(source: string, file: string): Reference[] {
  const language = languageOf(file);
  if (language === undefined) return [];

  const masked = maskSource(source, language);
  const { code } = masked;
  // Quoted attributes in Svelte and similar files hold code: `href="{import.meta.env.VITE_URL}"`.
  const ignored = (offset: number): boolean =>
    language !== "markup" && masked.isString(offset);

  const found: { name: string; offset: number; importMeta: boolean }[] = [];
  for (const pattern of patternsFor(language, code)) {
    for (const match of code.matchAll(new RegExp(pattern, "g"))) {
      const { name, object } = match.groups ?? {};
      const end = match.index + match[0].length;
      if (name === undefined || ignored(match.index)) continue;
      if (isWrite(code, match.index, end)) continue;
      found.push({
        name,
        offset: match.index,
        importMeta: object?.startsWith("import") ?? false,
      });
    }
  }

  if (language === "js" || language === "markup") {
    for (const match of code.matchAll(JS_DESTRUCTURING)) {
      if (ignored(match.index)) continue;
      const importMeta = match.groups?.object?.startsWith("import") ?? false;
      for (const entry of destructuredEntries(masked, match.index)) {
        const name = DESTRUCTURED_KEY.exec(entry.text)?.groups?.name;
        if (name !== undefined) {
          found.push({ name, offset: entry.offset, importMeta });
        }
      }
    }
  }

  found.sort((a, b) => a.offset - b.offset);
  let line = 1;
  let position = 0;
  return found.map(({ name, offset, importMeta }) => {
    for (; position < offset; position++) {
      if (code[position] === "\n") line++;
    }
    return { name, line, importMeta };
  });
}
