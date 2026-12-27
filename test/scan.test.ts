import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { isScannable, scanSource } from "../src/scan.ts";

function names(source: string, file: string): string[] {
  return scanSource(source, file).map((reference) => reference.name);
}

function located(source: string, file: string): string[] {
  return scanSource(source, file).map(({ name, line }) => `${name}:${line}`);
}

function check(file: string, cases: [string, string[]][]): void {
  for (const [source, expected] of cases) {
    test(JSON.stringify(source), () => {
      assert.deepEqual(names(source, file), expected);
    });
  }
}

describe("JavaScript and TypeScript access", () => {
  check("a.ts", [
    ["process.env.API_KEY", ["API_KEY"]],
    ["process.env.API_KEY!", ["API_KEY"]],
    ["process.env?.API_KEY", ["API_KEY"]],
    ["process?.env?.API_KEY", ["API_KEY"]],
    ["process.env\n  .API_KEY", ["API_KEY"]],
    ["globalThis.process.env.API_KEY", ["API_KEY"]],
    ['process.env["API_KEY"]', ["API_KEY"]],
    ["process.env['API_KEY']", ["API_KEY"]],
    ["process.env[`API_KEY`]", ["API_KEY"]],
    ['process.env?.["API_KEY"]', ["API_KEY"]],
    ["import.meta.env.VITE_URL", ["VITE_URL"]],
    ['Deno.env.get("API_KEY")', ["API_KEY"]],
    ["Bun.env.API_KEY", ["API_KEY"]],
    ["process.env.A || process.env.B", ["A", "B"]],
    ["process.env.A === process.env.B", ["A", "B"]],
    ["process.env.A ??= 'x'", ["A"]],
  ]);
});

describe("JavaScript lookups that are not references", () => {
  check("a.ts", [
    ["process.env[key]", []],
    ['process.env["A" + key]', []],
    ["process.env[`A_$" + "{key}`]", []],
    ["Deno.env.get(key)", []],
    ['process.env["not-a-name"]', []],
    ["process.environment.A", []],
    ["myprocess.env.A", []],
    ['process.env.hasOwnProperty("A")', []],
    ["const env = process.env;", []],
    ['process.env.A = "1"', []],
    ['process.env["A"] = "1"', []],
    ["delete process.env.A", []],
  ]);
});

describe("JavaScript destructuring", () => {
  check("a.ts", [
    ["const { A } = process.env;", ["A"]],
    ['const { A, B: alias, C = "x" } = process.env;', ["A", "B", "C"]],
    ['const { A: alias = "x", ...rest } = process.env;', ["A"]],
    ['const { "A": alias, [key]: other } = process.env;', ["A"]],
    ['const { A = "{,}", B } = process.env;', ["A", "B"]],
    ["const { A = f({ X: 1, Y: 2 }), B } = process.env;", ["A", "B"]],
    ["const { A = process.env.B } = process.env;", ["A", "B"]],
    ["const { A }: Env = process.env;", ["A"]],
    ["const { A } = process.env as Env;", ["A"]],
    ["let A; ({ A } = process.env);", ["A"]],
    ["function f({ A } = process.env) {}", ["A"]],
    ["const { VITE_URL } = import.meta.env;", ["VITE_URL"]],
    ["const { length } = process.env.A;", ["A"]],
    ['const { length } = process.env["A"];', ["A"]],
    ["const { A } = config;", []],
    ["const {} = process.env;", []],
  ]);

  test("reports the line of each name across lines and comments", () => {
    const source = [
      "const {",
      "  A,",
      "  // B,",
      "  C: alias, // trailing",
      '  D = "x",',
      "} = process.env;",
    ].join("\n");
    assert.deepEqual(located(source, "a.js"), ["A:2", "C:4", "D:5"]);
  });
});

describe("JavaScript comments and strings", () => {
  check("a.tsx", [
    ["// process.env.A", []],
    ["x(); // process.env.A", []],
    ["/* process.env.A\n process.env.B */ process.env.C", ["C"]],
    ['const url = "https://x.test"; process.env.A', ["A"]],
    ['log("set process.env.A first")', []],
    ["log('it\\'s process.env.A')", []],
    ["`text process.env.A $" + "{process.env.B} process.env.C`", ["B"]],
    ["`$" + "{`$" + "{process.env.A}`}` + process.env.B", ["A", "B"]],
    ["<p>Don't {process.env.A}</p>", ["A"]],
    ["<p>https://x.test {process.env.A}</p>", ["A"]],
    ["s.replace(/[`'\"]/g, process.env.A)", ["A"]],
    ["s.split(/\\/\\//); process.env.A", ["A"]],
    ["a / b; process.env.A; c / d", ["A"]],
    ["const s = `unclosed; process.env.A", ["A"]],
  ]);
});

describe("Vue, Svelte and Astro", () => {
  check("a.svelte", [
    ['<a href="{import.meta.env.VITE_URL}/x">it\'s</a>', ["VITE_URL"]],
    ["<!-- {import.meta.env.VITE_URL} -->", []],
    ["<script>\n// import.meta.env.VITE_A\n</script>", []],
  ]);
  check("a.vue", [
    ["<script setup>const u = import.meta.env.VITE_A</script>", ["VITE_A"]],
  ]);
  check("a.astro", [
    ["---\nconst { VITE_A } = import.meta.env;\n---", ["VITE_A"]],
  ]);
});

describe("Python", () => {
  check("a.py", [
    ['os.environ["API_KEY"]', ["API_KEY"]],
    ["os.environ['API_KEY']", ["API_KEY"]],
    ['os.environ.get("API_KEY")', ["API_KEY"]],
    ['os.environ.get("API_KEY", "x")', ["API_KEY"]],
    ['os.getenv("API_KEY")', ["API_KEY"]],
    ['os.getenv(\n    "API_KEY",\n    "x",\n)', ["API_KEY"]],
    ['from os import environ\nenviron["A"]', ["A"]],
    [
      'from os import environ, getenv\nenviron.get("A")\ngetenv("B")',
      ["A", "B"],
    ],
    ['from os import (\n    getenv,\n    path,\n)\ngetenv("A")', ["A"]],
    ['getenv("A")\nenviron["B"]', []],
    ['from os import path\ngetenv("A")', []],
    ["os.getenv(key)", []],
    ['os.getenv("PREFIX_" + key)', []],
    ['os.getenv(f"PREFIX_{key}")', []],
    ['os.environ["A"] = "1"', []],
    ['del os.environ["A"]', []],
    ['if os.environ["A"] == "1": pass', ["A"]],
    ['# os.getenv("A")', []],
    ['x = "#"; os.getenv("A")  # os.getenv("B")', ["A"]],
    ['"""Reads os.getenv(\'A\')."""\nos.getenv(\'B\')', ["B"]],
    ["f\"{os.getenv('A')}: {{os.getenv('B')}}\"", ["A"]],
    ["f\"{n:#x}\"; os.getenv('A')", ["A"]],
  ]);
});

describe("Go", () => {
  check("a.go", [
    ['os.Getenv("API_KEY")', ["API_KEY"]],
    ['v, ok := os.LookupEnv("API_KEY")', ["API_KEY"]],
    ["os.Getenv(key)", []],
    ['os.Setenv("API_KEY", "1")', []],
    ['// os.Getenv("A")', []],
    ['/* os.Getenv("A") */', []],
    ['s := `os.Getenv("A") \\`; os.Getenv("B")', ["B"]],
  ]);
});

describe("Ruby", () => {
  check("a.rb", [
    ['ENV["API_KEY"]', ["API_KEY"]],
    ["ENV['API_KEY']", ["API_KEY"]],
    ['ENV.fetch("API_KEY")', ["API_KEY"]],
    ['ENV.fetch("API_KEY", "x")', ["API_KEY"]],
    ['ENV.fetch("API_KEY") { "x" }', ["API_KEY"]],
    ["ENV[key]", []],
    ['MY_ENV["A"]', []],
    ['ENV["A"] = "1"', []],
    ['ENV["A"] =~ /x/', ["A"]],
    ['# ENV["A"]', []],
    ['=begin\nENV["A"]\n=end\nENV["B"]', ["B"]],
    ["\"postgres://#{ENV['A']}/db\"", ["A"]],
    ["<<~TEXT\n  #{ENV['A']}\nTEXT", ["A"]],
    ["'ENV[\"A\"]'", []],
  ]);
});

describe("scanSource", () => {
  test("records line numbers in CRLF files", () => {
    const source = "a();\r\nprocess.env.A;\r\n\r\nprocess.env.B;\r\n";
    assert.deepEqual(located(source, "a.js"), ["A:2", "B:4"]);
  });

  test("marks names read through import.meta.env", () => {
    assert.deepEqual(scanSource("import.meta.env.MODE", "a.ts"), [
      { name: "MODE", line: 1, importMeta: true },
    ]);
    assert.equal(scanSource("process.env.MODE", "a.ts")[0]?.importMeta, false);
  });

  test("ignores files in other languages", () => {
    assert.equal(isScannable("src/app.TS"), true);
    assert.equal(isScannable("README.md"), false);
    assert.equal(isScannable("Makefile"), false);
    assert.deepEqual(names("process.env.A", "README.md"), []);
  });

  test("handles large files of unclosed delimiters", () => {
    for (const unit of ["`$" + "{", "/* ", "' \n", "} = "]) {
      const source = `process.env.A;\n${unit.repeat(100_000)}`;
      assert.deepEqual(names(source, "a.js"), ["A"]);
    }
  });
});
