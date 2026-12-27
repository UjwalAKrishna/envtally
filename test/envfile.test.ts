import assert from "node:assert/strict";
import { test } from "node:test";
import { parseEnvFile } from "../src/envfile.ts";

function keys(text: string): string[] {
  return parseEnvFile(text).map(
    ({ name, line, commented }) => `${commented ? "#" : ""}${name}:${line}`,
  );
}

test("reads plain, empty, spaced and exported keys", () => {
  assert.deepEqual(keys("A=1\nB=\n\nC = 3\nexport D=4\n  E=5"), [
    "A:1",
    "B:2",
    "C:4",
    "D:5",
    "E:6",
  ]);
});

test("reads commented-out keys but not prose", () => {
  const text = "# Set FOO=1 to enable\n# A=1\n#B=\n# export C=3\n## heading";
  assert.deepEqual(keys(text), ["#A:2", "#B:3", "#C:4"]);
});

test("ignores lines without a valid key", () => {
  assert.deepEqual(keys("JUST_A_WORD\n1A=x\nmy-key=x\n=x"), []);
});

test("handles quoted values, including quotes that span lines", () => {
  const text = [
    'A="x # y=z"',
    "B='it'",
    'C="line',
    "NOT_A_KEY=x",
    'end \\" still"',
    "D=1",
  ].join("\n");
  assert.deepEqual(keys(text), ["A:1", "B:2", "C:3", "D:6"]);
});

test("treats a quote that is never closed as a one-line value", () => {
  assert.deepEqual(keys("A=\"x\nB='y\nC=1"), ["A:1", "B:2", "C:3"]);
});

test("handles CRLF files and a byte order mark", () => {
  assert.deepEqual(keys('\uFEFFA=1\r\n# B=2\r\nC="3"\r\n'), [
    "A:1",
    "#B:2",
    "C:3",
  ]);
});
