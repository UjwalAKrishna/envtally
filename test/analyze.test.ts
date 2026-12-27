import assert from "node:assert/strict";
import { test } from "node:test";
import { type AnalysisInput, analyze } from "../src/analyze.ts";
import { parseEnvFile } from "../src/envfile.ts";
import { scanSource } from "../src/scan.ts";
import { scanWorkflow } from "../src/workflows.ts";

interface Fixture {
  code?: string;
  example?: string;
  env?: string;
  allow?: string[];
  ci?: { workflow: string; secrets?: string[]; variables?: string[] };
}

function input({ code, example, env, allow, ci }: Fixture): AnalysisInput {
  return {
    references: scanSource(code ?? "", "a.ts").map((reference) => ({
      ...reference,
      file: "a.ts",
    })),
    example: { file: ".env.example", entries: parseEnvFile(example ?? "") },
    env:
      env === undefined ? null : { file: ".env", entries: parseEnvFile(env) },
    ci:
      ci === undefined
        ? null
        : {
            references: scanWorkflow(ci.workflow).map((reference) => ({
              ...reference,
              file: "ci.yml",
            })),
            secrets: ci.secrets ?? [],
            variables: ci.variables ?? [],
          },
    allow: allow ?? [],
  };
}

function kinds(fixture: Fixture): string[] {
  return analyze(input(fixture)).findings.map(
    ({ kind, name }) => `${kind} ${name}`,
  );
}

test("reports a variable read in code but not documented", () => {
  const { findings, summary } = analyze(
    input({ code: "process.env.A;\nprocess.env.A + process.env.A;" }),
  );
  assert.deepEqual(findings, [
    {
      kind: "missing-from-example",
      name: "A",
      severity: "error",
      locations: [
        { file: "a.ts", line: 1 },
        { file: "a.ts", line: 2 },
      ],
    },
  ]);
  assert.deepEqual(summary, { referenced: 1, errors: 1, warnings: 0 });
});

test("accepts a commented-out key as documentation", () => {
  assert.deepEqual(kinds({ code: "process.env.A", example: "# A=" }), []);
  assert.deepEqual(kinds({ example: "# A=", env: "" }), []);
});

test("reports unused keys once with a location in each file", () => {
  const { findings } = analyze(input({ example: "A=", env: "\nA=1\nB=2" }));
  assert.deepEqual(findings, [
    {
      kind: "unused",
      name: "A",
      severity: "warning",
      locations: [
        { file: ".env.example", line: 1 },
        { file: ".env", line: 2 },
      ],
    },
    {
      kind: "unused",
      name: "B",
      severity: "warning",
      locations: [{ file: ".env", line: 3 }],
    },
  ]);
});

test("reports documented keys missing from the local env file", () => {
  const code = "process.env.A";
  assert.deepEqual(kinds({ code, example: "A=", env: "" }), [
    "missing-from-env A",
  ]);
  assert.deepEqual(kinds({ code, example: "A=", env: "# A=1" }), [
    "missing-from-env A",
  ]);
  assert.deepEqual(kinds({ code, example: "A=" }), []);
});

test("never reports built-in names", () => {
  const code =
    "process.env.NODE_ENV; process.env.GITHUB_SHA; process.env.RUNNER_OS;";
  const { findings, summary } = analyze(
    input({ code, example: "PORT=3000", env: "DEBUG=1" }),
  );
  assert.deepEqual(findings, []);
  assert.equal(summary.referenced, 0);
});

test("allows Vite names only through import.meta.env", () => {
  assert.deepEqual(kinds({ code: "import.meta.env.BASE_URL" }), []);
  assert.deepEqual(kinds({ code: "process.env.BASE_URL" }), [
    "missing-from-example BASE_URL",
  ]);
});

test("applies --allow to every check", () => {
  assert.deepEqual(
    kinds({
      code: "process.env.A",
      example: "B=\nC=",
      env: "",
      ci: { workflow: "$" + "{{ secrets.D }}" },
      allow: ["A", "B", "C", "D"],
    }),
    [],
  );
});

test("reports workflow names that are not set on the repository", () => {
  const workflow =
    "$" +
    "{{ secrets.GITHUB_TOKEN }} $" +
    "{{ secrets.set_key }} $" +
    "{{ secrets.REGION }} $" +
    "{{ vars.REGION }} $" +
    "{{ vars.OTHER }}";
  assert.deepEqual(
    kinds({ ci: { workflow, secrets: ["SET_KEY"], variables: ["REGION"] } }),
    ["missing-in-ci OTHER", "missing-in-ci REGION"],
  );
});

test("sorts by severity, then name", () => {
  const { findings, summary } = analyze(
    input({ code: "process.env.Z; process.env.Y", example: "B=\nA=" }),
  );
  assert.deepEqual(
    findings.map(({ name }) => name),
    ["Y", "Z", "A", "B"],
  );
  assert.deepEqual(summary, { referenced: 2, errors: 2, warnings: 2 });
});
