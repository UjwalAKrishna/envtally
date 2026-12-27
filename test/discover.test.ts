import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { type TestContext, test } from "node:test";
import { discoverFiles, globToRegExp, readSource } from "../src/discover.ts";

function project(t: TestContext, files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "envtally-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), content);
  }
  return root;
}

test("matches globs against whole paths", () => {
  const cases: [string, string, boolean][] = [
    ["src/*.ts", "src/a.ts", true],
    ["src/*.ts", "src/deep/a.ts", false],
    ["src/**/*.ts", "src/a.ts", true],
    ["src/**/*.ts", "src/deep/er/a.ts", true],
    ["src/**", "src/deep/a.ts", true],
    ["src/**", "lib/a.ts", false],
    ["**/test/**", "a/test/b.ts", true],
    ["src/?.ts", "src/a.ts", true],
    ["src/?.ts", "src/ab.ts", false],
    ["src/a.ts", "src/axts", false],
    ["./src/deep/", "src/deep/a.ts", true],
    ["src\\deep", "src/deep/a.ts", true],
    ["src/de", "src/deep/a.ts", false],
    ["*.test.ts", "src/deep/a.test.ts", true],
    ["fixtures", "src/fixtures/a.ts", true],
    ["(a)[b]+.ts", "(a)[b]+.ts", true],
  ];
  for (const [glob, file, expected] of cases) {
    assert.equal(globToRegExp(glob).test(file), expected, `${glob} ${file}`);
  }
});

test("walks a plain directory and skips dependency folders", async (t) => {
  const root = project(t, {
    "src/b.js": "",
    "src/a.js": "",
    ".github/workflows/ci.yml": "",
    "node_modules/x/index.js": "",
    "api/venv/lib.py": "",
    "test/a.js": "",
  });
  assert.deepEqual(await discoverFiles(root, ["test"]), [
    ".github/workflows/ci.yml",
    "src/a.js",
    "src/b.js",
  ]);
});

test("follows .gitignore inside a git work tree", async (t) => {
  const root = project(t, {
    ".gitignore": "ignored/\n",
    "ignored/a.js": "",
    "tracked.js": "",
    "sub/untracked é.js": "",
  });
  execFileSync("git", ["init", "-q"], { cwd: root });
  execFileSync("git", ["add", ".gitignore", "tracked.js"], {
    cwd: root,
    stdio: "ignore",
  });
  rmSync(join(root, "tracked.js"));
  const files = await discoverFiles(root, []);
  assert.deepEqual(files, [".gitignore", "sub/untracked é.js", "tracked.js"]);
  assert.equal(await readSource(root, "tracked.js"), null);
  assert.deepEqual(await discoverFiles(join(root, "sub"), []), [
    "untracked é.js",
  ]);
});

test("reads text and skips binary and oversized files", async (t) => {
  const root = project(t, {
    "a.js": "a",
    "binary.js": "a\0b",
    "large.js": "a".repeat(1024 * 1024 + 1),
  });
  assert.equal(await readSource(root, "a.js"), "a");
  assert.equal(await readSource(root, "binary.js"), null);
  assert.equal(await readSource(root, "large.js"), null);
});
