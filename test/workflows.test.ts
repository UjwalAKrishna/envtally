import assert from "node:assert/strict";
import { test } from "node:test";
import { isWorkflow, scanWorkflow } from "../src/workflows.ts";

function found(text: string): string[] {
  return scanWorkflow(text).map(
    ({ context, name, line }) => `${context}.${name}:${line}`,
  );
}

test("finds secrets and vars in expressions with line numbers", () => {
  const text = [
    "env:",
    "  A: $" + "{{ secrets.A_KEY }}",
    "  B: $" + "{{ vars.REGION || secrets['B_KEY'] }}",
    "  C: $" + "{{",
    "    secrets.C_KEY }}",
  ].join("\r\n");
  assert.deepEqual(found(text), [
    "secrets.A_KEY:2",
    "vars.REGION:3",
    "secrets.B_KEY:3",
    "secrets.C_KEY:5",
  ]);
});

test("finds references in bare if conditions once", () => {
  assert.deepEqual(
    found("  if: vars.DEPLOY == 'yes'\n  - if: $" + "{{ vars.X }}"),
    ["vars.DEPLOY:1", "vars.X:2"],
  );
});

test("ignores text outside expressions and dynamic lookups", () => {
  assert.deepEqual(
    found(
      "run: cat config/secrets.yml vars.json\nx: $" +
        "{{ secrets[matrix.key] }} $" +
        "{{ steps.secrets.outputs }}",
    ),
    [],
  );
});

test("ignores comments but keeps a hash inside quotes", () => {
  const text = [
    "# $" + "{{ secrets.A }}",
    "x: 1 # $" + "{{ secrets.B }}",
    'run: echo "issue #5 $' + '{{ secrets.C }}"',
  ].join("\n");
  assert.deepEqual(found(text), ["secrets.C:3"]);
});

test("recognizes workflow files", () => {
  assert.equal(isWorkflow(".github/workflows/ci.yml"), true);
  assert.equal(isWorkflow(".github/workflows/ci.yaml"), true);
  assert.equal(isWorkflow(".github/workflows/nested/ci.yml"), false);
  assert.equal(isWorkflow("app/.github/workflows/ci.yml"), false);
  assert.equal(isWorkflow(".github/dependabot.yml"), false);
});
