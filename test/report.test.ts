import assert from "node:assert/strict";
import { test } from "node:test";
import type { Analysis } from "../src/analyze.ts";
import { renderJson, renderTable } from "../src/report.ts";

const options = { exampleFile: ".env.example", envFile: ".env", color: false };

const drifted: Analysis = {
  summary: { referenced: 1, errors: 2, warnings: 2 },
  findings: [
    {
      kind: "missing-from-example",
      name: "STRIPE_WEBHOOK_SECRET",
      severity: "error",
      locations: [
        { file: "api/billing.py", line: 12 },
        { file: "web/a.js", line: 3 },
        { file: "web/a.js", line: 9 },
      ],
    },
    {
      kind: "missing-in-ci",
      name: "TOKEN",
      severity: "error",
      locations: [{ file: ".github/workflows/ci.yml", line: 7 }],
    },
    {
      kind: "missing-from-env",
      name: "A",
      severity: "warning",
      locations: [{ file: ".env.example", line: 1 }],
    },
    {
      kind: "unused",
      name: "B",
      severity: "warning",
      locations: [{ file: ".env.example", line: 2 }],
    },
  ],
};

test("renders an aligned table with a summary", () => {
  assert.equal(
    renderTable(drifted, options),
    [
      "   VARIABLE               FINDING                    LOCATION",
      " ✗ STRIPE_WEBHOOK_SECRET  missing from .env.example  api/billing.py:12 +2 more",
      " ✗ TOKEN                  not set on GitHub          .github/workflows/ci.yml:7",
      " ! A                      missing from .env          .env.example:1",
      " ! B                      never read in code         .env.example:2",
      "",
      "2 errors, 2 warnings across 1 referenced variable",
      "",
    ].join("\n"),
  );
});

test("colour adds escape codes and nothing else", () => {
  const colored = renderTable(drifted, { ...options, color: true });
  const escapes = new RegExp(`${String.fromCharCode(27)}\\[\\d+m`, "g");
  assert.match(colored, escapes);
  assert.equal(colored.replace(escapes, ""), renderTable(drifted, options));
});

test("prints one line when there is no drift", () => {
  const clean: Analysis = {
    summary: { referenced: 3, errors: 0, warnings: 0 },
    findings: [],
  };
  assert.equal(
    renderTable(clean, options),
    "✓ No drift across 3 referenced variables\n",
  );
});

test("renders JSON with a slash-separated root", () => {
  const report = JSON.parse(renderJson(drifted, "C:\\work\\app"));
  assert.deepEqual(report, { version: 1, root: "C:/work/app", ...drifted });
});
