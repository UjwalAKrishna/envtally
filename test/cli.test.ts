import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const repository = join(dirname(fileURLToPath(import.meta.url)), "..");
const DRIFTED = ["examples/drifted", "--env", "local.env"];

// The node test runner sets FORCE_COLOR when it runs in a terminal.
const { FORCE_COLOR: _force, NO_COLOR: _no, ...plainEnv } = process.env;

function envtallyWith(env: Record<string, string>, ...args: string[]) {
  return spawnSync(process.execPath, ["src/cli.ts", ...args], {
    cwd: repository,
    encoding: "utf8",
    env: { ...plainEnv, ...env },
  });
}

function envtally(...args: string[]) {
  return envtallyWith({}, ...args);
}

test("reports every kind of local drift in examples/drifted", () => {
  const { status, stdout, stderr } = envtally(...DRIFTED);
  assert.equal(stderr, "");
  assert.equal(
    stdout,
    [
      "   VARIABLE               FINDING                    LOCATION",
      " ✗ SESSION_SECRET         missing from .env.example  web/server.js:3",
      " ✗ STRIPE_WEBHOOK_SECRET  missing from .env.example  api/billing.py:6 +1 more",
      " ✗ VITE_ANALYTICS_KEY     missing from .env.example  web/client.ts:1",
      " ! LEGACY_BILLING_URL     never read in code         .env.example:7 +1 more",
      " ! REDIS_URL              missing from local.env     .env.example:3",
      " ! SMTP_HOST              never read in code         local.env:4",
      "",
      "3 errors, 3 warnings across 7 referenced variables",
      "",
    ].join("\n"),
  );
  assert.equal(status, 1);
});

test("colours piped output only when FORCE_COLOR asks for it", () => {
  const isColoured = (env: Record<string, string>, ...flags: string[]) =>
    envtallyWith(env, ...DRIFTED, ...flags).stdout.includes("\u001b[");
  assert.equal(isColoured({}), false);
  assert.equal(isColoured({ FORCE_COLOR: "1" }), true);
  assert.equal(isColoured({ FORCE_COLOR: "0" }), false);
  assert.equal(isColoured({ FORCE_COLOR: "1", NO_COLOR: "1" }), false);
  assert.equal(isColoured({ FORCE_COLOR: "1" }, "--no-color"), false);
});

test("prints a JSON report with exactly the documented keys", () => {
  const { status, stdout } = envtally(...DRIFTED, "--json");
  const report = JSON.parse(stdout);
  assert.deepEqual(Object.keys(report), [
    "version",
    "root",
    "summary",
    "findings",
  ]);
  assert.equal(report.version, 1);
  assert.equal(
    report.root,
    join(repository, "examples/drifted").replaceAll("\\", "/"),
  );
  assert.deepEqual(report.summary, { referenced: 7, errors: 3, warnings: 3 });
  for (const finding of report.findings) {
    assert.deepEqual(Object.keys(finding), [
      "kind",
      "name",
      "severity",
      "locations",
    ]);
    for (const location of finding.locations) {
      assert.deepEqual(Object.keys(location), ["file", "line"]);
    }
  }
  assert.equal(status, 1);
});

test("exits 0 on examples/clean", () => {
  const { status, stdout } = envtally("examples/clean", "--strict");
  assert.equal(stdout, "✓ No drift across 3 referenced variables\n");
  assert.equal(status, 0);
});

test("warnings fail only with --strict", () => {
  const args = [
    ...DRIFTED,
    "--allow=SESSION_SECRET",
    "--allow=STRIPE_WEBHOOK_SECRET",
    "--ignore=web/*.ts",
  ];
  assert.equal(envtally(...args).status, 0);
  assert.equal(envtally(...args, "--strict").status, 1);
});

test("skips the local check when the env file is absent", () => {
  const { stdout } = envtally("examples/drifted", "--env", "absent.env");
  assert.match(stdout, /3 errors, 1 warning across/);
});

test("prints help and the package version", () => {
  const manifest = JSON.parse(
    readFileSync(join(repository, "package.json"), "utf8"),
  );
  assert.equal(envtally("--version").stdout, `${manifest.version}\n`);
  assert.equal(envtally("-v").status, 0);
  const help = envtally("--help");
  assert.match(help.stdout, /^Usage: envtally \[path\] \[flags\]/);
  assert.equal(help.status, 0);
  assert.equal(envtally("-h").stdout, help.stdout);
});

test("exits 2 with a message on stderr for usage errors", () => {
  const cases: [string[], RegExp][] = [
    [["--nope"], /--nope/],
    [["a", "b"], /Expected one path/],
    [["does-not-exist"], /Not a directory: does-not-exist/],
    [["src"], /Example file not found: \.env\.example/],
    [["--allow", "not-a-name"], /--allow expects a variable name/],
    [["--example"], /--example/],
  ];
  for (const [args, message] of cases) {
    const { status, stdout, stderr } = envtally(...args);
    assert.equal(status, 2, args.join(" "));
    assert.equal(stdout, "");
    assert.match(stderr, message);
  }
});

test("exits 2 when --gh is used and gh is not installed", () => {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => key.toUpperCase() !== "PATH"),
  );
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    ["src/cli.ts", ...DRIFTED, "--gh"],
    { cwd: repository, encoding: "utf8", env: { ...env, PATH: "" } },
  );
  assert.match(stderr, /gh was not found/);
  assert.equal(stdout, "");
  assert.equal(status, 2);
});
