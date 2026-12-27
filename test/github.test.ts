import assert from "node:assert/strict";
import { test } from "node:test";
import {
  fetchRepositorySettings,
  type GhResult,
  type GhRunner,
} from "../src/github.ts";

const always =
  (result: Partial<GhResult>): GhRunner =>
  async () => ({ code: 0, stdout: "[]", stderr: "", ...result });

test("lists secret and variable names in the target directory", async () => {
  const calls: string[] = [];
  const settings = await fetchRepositorySettings("/repo", async (args, cwd) => {
    calls.push(`${cwd}: ${args.join(" ")}`);
    const name = args[0] === "secret" ? "API_KEY" : "REGION";
    return { code: 0, stdout: JSON.stringify([{ name }]), stderr: "" };
  });
  assert.deepEqual(settings, { secrets: ["API_KEY"], variables: ["REGION"] });
  assert.deepEqual(calls, [
    "/repo: secret list --json name",
    "/repo: variable list --json name",
  ]);
});

test("accepts a repository with nothing set", async () => {
  assert.deepEqual(await fetchRepositorySettings(".", always({})), {
    secrets: [],
    variables: [],
  });
});

test("explains why gh could not be used", async () => {
  const cases: [Partial<GhResult>, RegExp][] = [
    [{ code: null }, /gh was not found/],
    [{ code: 4, stderr: "please run: gh auth login" }, /gh auth login/],
    [{ code: 1, stderr: "no git remotes found" }, /GitHub remote/],
    [
      { code: 1, stderr: "failed to run git: fatal: not a git repository" },
      /GitHub remote/,
    ],
    [
      {
        code: 1,
        stderr:
          "none of the git remotes configured for this repository point to a known GitHub host.",
      },
      /GitHub remote/,
    ],
    [
      { code: 1, stderr: "HTTP 403: Resource not accessible\n" },
      /`gh secret list --json name` failed with exit code 1: HTTP 403: Resource not accessible$/,
    ],
    [{ stdout: "oops" }, /did not return a JSON list/],
    [{ stdout: '[{"id":1}]' }, /without a name/],
  ];
  for (const [result, message] of cases) {
    await assert.rejects(fetchRepositorySettings(".", always(result)), {
      message,
    });
  }
});
