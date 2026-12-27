export interface EnvEntry {
  name: string;
  line: number;
  /** Written as `# KEY=`: documented, but not set. */
  commented: boolean;
}

const ENTRY =
  /^\s*(?<comment>#[#\s]*)?(?:export\s+)?(?<name>[A-Za-z_][A-Za-z0-9_]*)\s*=\s*(?<value>.*)$/;

/** Returns true when a value that opens with `quote` is also closed within `text`. */
function closesQuote(text: string, quote: string): boolean {
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "\\" && quote === '"') i++;
    else if (text[i] === quote) return true;
  }
  return false;
}

/** Lists the keys of a dotenv file. Values are only read far enough to find where they end. */
export function parseEnvFile(text: string): EnvEntry[] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r\n|\n|\r/);
  const entries: EnvEntry[] = [];
  for (let index = 0; index < lines.length; index++) {
    const groups = ENTRY.exec(lines[index] ?? "")?.groups;
    if (groups?.name === undefined) continue;
    const commented = groups.comment !== undefined;
    entries.push({ name: groups.name, line: index + 1, commented });

    const value = groups.value ?? "";
    const quote = value[0];
    if (commented || (quote !== '"' && quote !== "'" && quote !== "`")) {
      continue;
    }
    if (closesQuote(value.slice(1), quote)) continue;
    // A quoted value may span lines (a PEM key, for example). Skip to its closing quote so that
    // its content is not read as keys. An unclosed quote is treated as a one-line value.
    const closing = lines.findIndex(
      (line, i) => i > index && closesQuote(line, quote),
    );
    if (closing !== -1) index = closing;
  }
  return entries;
}
