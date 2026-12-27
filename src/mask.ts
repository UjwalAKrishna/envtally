/**
 * A deliberately small lexer that tells comments and string contents apart from code, so that the
 * regex patterns in scan.ts do not match prose. It is a heuristic, not a parser: whenever a quote or
 * comment is not closed where the language says it must be, the opening character is treated as plain
 * text. That keeps an apostrophe in JSX text from hiding the code after it.
 */

export type Language = "js" | "markup" | "python" | "go" | "ruby";

export interface MaskedSource {
  /** The source with every comment replaced by spaces. Offsets and line breaks are unchanged. */
  code: string;
  /** True when the offset is inside a string literal. Interpolated expressions count as code. */
  isString(offset: number): boolean;
}

interface Range {
  start: number;
  end: number;
  kind: "comment" | "string";
}

interface StringRule {
  quote: string;
  multiline: boolean;
  /** Backslash is an ordinary character. */
  raw: boolean;
  /** Opening delimiter of an interpolated expression, closed by `}`. */
  interpolation: string | null;
}

const REGEX_PRECEDERS = "(,=:[!&|?{;+-*%~^";
const REGEX_KEYWORD =
  /(?:^|[^\w$.])(?:return|typeof|case|in|of|delete|void|throw|new|do|else|await|yield)$/;

/** Interpolated expressions nested deeper than this are not followed. */
const MAX_DEPTH = 20;

function blank(text: string): string {
  return text.replace(/[^\r\n]/g, " ");
}

/** Blanks each `open ... close` block. A block that is never closed is left alone. */
function blankBlocks(source: string, open: string, close: string): string {
  let result = "";
  let copied = 0;
  while (true) {
    const start = source.indexOf(open, copied);
    const end = start === -1 ? -1 : source.indexOf(close, start + open.length);
    if (end === -1) return result + source.slice(copied);
    result += source.slice(copied, start);
    copied = end + close.length;
    result += blank(source.slice(start, copied));
  }
}

function stringRuleAt(
  source: string,
  offset: number,
  language: Language,
): StringRule | null {
  const quote = source[offset];
  if (quote !== '"' && quote !== "'" && quote !== "`") return null;
  const plain: StringRule = {
    quote,
    multiline: false,
    raw: false,
    interpolation: null,
  };
  switch (language) {
    case "js":
    case "markup":
      return quote === "`"
        ? { ...plain, multiline: true, interpolation: "${" }
        : plain;
    case "go":
      return quote === "`" ? { ...plain, multiline: true, raw: true } : plain;
    case "ruby":
      return quote === "'" ? plain : { ...plain, interpolation: "#{" };
    case "python": {
      if (quote === "`") return null;
      const prefix = /(?:^|\W)([a-z]{1,2})$/i.exec(
        source.slice(Math.max(0, offset - 3), offset),
      );
      const triple = quote.repeat(3);
      const isTriple = source.startsWith(triple, offset);
      return {
        quote: isTriple ? triple : quote,
        multiline: isTriple,
        raw: false,
        interpolation: /[ft]/i.test(prefix?.[1] ?? "") ? "{" : null,
      };
    }
  }
}

export function maskSource(original: string, language: Language): MaskedSource {
  let source = original;
  if (language === "markup") {
    source = blankBlocks(source, "<!--", "-->");
  } else if (language === "ruby") {
    source = source.replace(/^=begin\b[\s\S]*?^=end\b.*$/gm, blank);
  }

  const hashComments = language === "python" || language === "ruby";
  const hasRegexLiterals = language === "js" || language === "markup";
  const ranges: Range[] = [];
  /** Offsets of quotes already known to be unclosed, so that no quote is scanned twice. */
  const unclosed = new Set<number>();
  const lastBlockEnd = source.lastIndexOf("*/");

  function lineEnd(offset: number): number {
    const end = source.indexOf("\n", offset);
    return end === -1 ? source.length : end;
  }

  /** Returns the end offset of a comment starting at `offset`, or -1. */
  function commentEnd(offset: number, nesting: number): number {
    if (hashComments) {
      // `#` inside an interpolated expression is a format spec, and `#{` in Ruby is
      // interpolation in a heredoc or %-literal, which this lexer does not track.
      if (source[offset] !== "#" || nesting > 0) return -1;
      if (language === "ruby" && source[offset + 1] === "{") return -1;
      return lineEnd(offset);
    }
    if (source.startsWith("//", offset)) {
      // An unquoted `https://` only appears in markup text, where it starts no comment.
      return source[offset - 1] === ":" ? -1 : lineEnd(offset);
    }
    if (source.startsWith("/*", offset)) {
      if (lastBlockEnd < offset + 2) return -1;
      return source.indexOf("*/", offset + 2) + 2;
    }
    return -1;
  }

  function regexEnd(offset: number): number {
    let before = offset - 1;
    while (before >= 0 && /\s/.test(source[before] ?? "")) before--;
    const previous = source[before];
    const allowed =
      previous === undefined ||
      REGEX_PRECEDERS.includes(previous) ||
      (previous === ">" && source[before - 1] === "=") ||
      REGEX_KEYWORD.test(source.slice(Math.max(0, before - 10), before + 1));
    if (!allowed) return -1;
    let inClass = false;
    for (let i = offset + 1; i < source.length; i++) {
      const char = source[i];
      if (char === "\n") return -1;
      if (char === "\\") i++;
      else if (char === "[") inClass = true;
      else if (char === "]") inClass = false;
      else if (char === "/" && !inClass) return i + 1;
    }
    return -1;
  }

  /** Returns the offset after the closing quote, or -1 when the string is never closed. */
  function lexString(
    offset: number,
    rule: StringRule,
    nesting: number,
  ): number {
    if (unclosed.has(offset)) return -1;
    const rollback = ranges.length;
    let start = offset;
    let i = offset + rule.quote.length;
    while (i < source.length) {
      const char = source[i];
      if (char === "\\" && !rule.raw) {
        i += 2;
        continue;
      }
      if (source.startsWith(rule.quote, i)) {
        const end = i + rule.quote.length;
        ranges.push({ start, end, kind: "string" });
        return end;
      }
      if (char === "\n" && !rule.multiline) break;
      const open = rule.interpolation;
      if (open !== null && source.startsWith(open, i)) {
        if (open === "{" && source[i + 1] === "{") {
          i += 2;
          continue;
        }
        ranges.push({ start, end: i + open.length, kind: "string" });
        const end = lexCode(i + open.length, nesting + 1);
        if (end === -1) break;
        start = end - 1;
        i = end;
        continue;
      }
      i++;
    }
    ranges.length = rollback;
    unclosed.add(offset);
    return -1;
  }

  /** Lexes code to the end of the source, or to the `}` closing an interpolated expression. */
  function lexCode(from: number, nesting: number): number {
    if (nesting > MAX_DEPTH) return -1;
    const nested = nesting > 0;
    let depth = 0;
    let i = from;
    while (i < source.length) {
      const char = source[i];
      if (nested && char === "{") depth++;
      if (nested && char === "}") {
        if (depth === 0) return i + 1;
        depth--;
      }
      const comment = commentEnd(i, nesting);
      if (comment !== -1) {
        ranges.push({ start: i, end: comment, kind: "comment" });
        i = comment;
        continue;
      }
      const rule = stringRuleAt(source, i, language);
      if (rule !== null) {
        const end = lexString(i, rule, nesting);
        i = end === -1 ? i + 1 : end;
        continue;
      }
      if (hasRegexLiterals && char === "/") {
        const end = regexEnd(i);
        if (end !== -1) {
          ranges.push({ start: i, end, kind: "string" });
          i = end;
          continue;
        }
      }
      i++;
    }
    return nested ? -1 : source.length;
  }

  lexCode(0, 0);

  const strings = new Uint8Array(source.length);
  let code = "";
  let copied = 0;
  for (const range of ranges) {
    if (range.kind === "string") {
      strings.fill(1, range.start, range.end);
    } else {
      code += source.slice(copied, range.start);
      code += blank(source.slice(range.start, range.end));
      copied = range.end;
    }
  }
  code += source.slice(copied);
  return { code, isString: (offset) => strings[offset] === 1 };
}
