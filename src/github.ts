import { execFile } from "node:child_process";

export interface GhResult {
  /** Exit code, or null when `gh` is not installed. */
  code: number | null;
  stdout: string;
  stderr: string;
}

export type GhRunner = (
  args: readonly string[],
  cwd: string,
) => Promise<GhResult>;

export interface RepositorySettings {
  secrets: string[];
  variables: string[];
}

/** `gh` exits with this code when a command needs authentication. */
const GH_AUTH_REQUIRED = 4;

const runGh: GhRunner = (args, cwd) =>
  new Promise((resolve, reject) => {
    execFile("gh", args, { cwd }, (error, stdout, stderr) => {
      if (error === null) {
        resolve({ code: 0, stdout, stderr });
      } else if (typeof error.code === "number") {
        resolve({ code: error.code, stdout, stderr });
      } else if (error.code === "ENOENT") {
        resolve({ code: null, stdout, stderr });
      } else {
        reject(error);
      }
    });
  });

function failureMessage(command: string, { code, stderr }: GhResult): string {
  if (code === null) {
    return "--gh needs the GitHub CLI, but gh was not found. Install it from https://cli.github.com.";
  }
  if (code === GH_AUTH_REQUIRED) {
    return "--gh needs an authenticated GitHub CLI. Run `gh auth login` or set GH_TOKEN.";
  }
  if (
    /not a git repository|no git remotes|none of the git remotes/i.test(stderr)
  ) {
    return "--gh needs a git repository with a GitHub remote, and this directory has none.";
  }
  const detail = stderr.trim();
  return `\`${command}\` failed with exit code ${code}${detail === "" ? "." : `: ${detail}`}`;
}

function parseNames(command: string, stdout: string): string[] {
  let items: unknown;
  try {
    items = JSON.parse(stdout);
  } catch {
    items = null;
  }
  if (!Array.isArray(items)) {
    throw new Error(`\`${command}\` did not return a JSON list.`);
  }
  return items.map((item: unknown) => {
    if (
      typeof item !== "object" ||
      item === null ||
      !("name" in item) ||
      typeof item.name !== "string"
    ) {
      throw new Error(`\`${command}\` returned an entry without a name.`);
    }
    return item.name;
  });
}

/**
 * Lists the secret and variable names set on the repository that contains `root`. `gh` lists
 * repository-level names only: those set on an organization or an environment are not included and
 * have to be passed to --allow.
 */
export async function fetchRepositorySettings(
  root: string,
  run: GhRunner = runGh,
): Promise<RepositorySettings> {
  const list = async (kind: "secret" | "variable"): Promise<string[]> => {
    const args = [kind, "list", "--json", "name"];
    const command = `gh ${args.join(" ")}`;
    const result = await run(args, root);
    if (result.code !== 0) throw new Error(failureMessage(command, result));
    return parseNames(command, result.stdout);
  };
  return { secrets: await list("secret"), variables: await list("variable") };
}
