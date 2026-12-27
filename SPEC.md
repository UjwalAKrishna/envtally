# envtally — product specification

## 1. Problem and scope
A developer adds `os.getenv("STRIPE_WEBHOOK_SECRET")` in a PR, forgets `.env.example`, and forgets the CI secret.
Tests pass, production crashes on boot. `envtally` is a zero-dependency CLI linter that compares the environment
variables your code reads against `.env.example`, your local `.env`, and (optionally) GitHub Actions secrets.

One sharp problem: **report env var drift in one table, and fail CI when there is any.**

Out of scope: syncing or encrypting env files, secret scanning, schema validation of values, config files, plugins,
any network call other than the optional `gh` CLI lookup.

## 2. Stack
- TypeScript, compiled with `tsc` to ESM in `dist/`. Node `>=22`. **Zero runtime dependencies.**
- Dev dependencies only: `typescript`, `@types/node`, `@biomejs/biome`.
- Tests: built-in `node:test` runner, run against TypeScript sources via Node's native type stripping
  (so sources must use erasable syntax only: no enums, no parameter properties, `.ts` import extensions with
  `rewriteRelativeImportExtensions`).
- npm scripts: `lint` (biome check), `typecheck` (tsc --noEmit), `build` (tsc), `test` (node --test).

## 3. User flow
```
npx envtally                 # scan current directory, print table, exit 1 on drift
npx envtally ./api --json    # machine-readable output
npx envtally --gh            # also check GitHub Actions secrets and variables
```

## 4. CLI contract
`envtally [path] [flags]` — `path` defaults to `.`

| Flag | Meaning |
| :-- | :-- |
| `--example <file>` | Example file, default `.env.example` (relative to path). Missing file is a usage error. |
| `--env <file>` | Local env file, default `.env`. If absent, the local-env check is skipped silently. |
| `--gh` | Check workflow secret and variable references against the repo's GitHub settings via `gh`. |
| `--allow <NAME>` | Repeatable. Variable name to ignore everywhere. |
| `--ignore <glob>` | Repeatable. Path glob to skip (simple `*`, `**`, `?` matcher implemented in-repo). |
| `--strict` | Treat warnings as errors for the exit code. |
| `--json` | Print the JSON report to stdout, nothing else. |
| `--no-color` | Disable ANSI colour. Also honour `NO_COLOR` and non-TTY stdout. `FORCE_COLOR=1` enables colour without a TTY; `NO_COLOR` wins. |
| `-h, --help`, `-v, --version` | Usual meaning. |

Exit codes: `0` no errors, `1` drift found, `2` usage or runtime error (message on stderr).

### File discovery
Inside a git work tree, list files with `git ls-files --cached --others --exclude-standard`. Otherwise walk the
directory, skipping `node_modules`, `.git`, `dist`, `build`, `out`, `.next`, `coverage`, `vendor`, `venv`, `.venv`,
`__pycache__`, `target`. Skip files larger than 1 MB and binary files. Scan these extensions:
`.js .jsx .mjs .cjs .ts .tsx .mts .cts .vue .svelte .astro .py .go .rb`.

### Reference patterns (regex based, line numbers recorded)
- JS/TS: `process.env.NAME`, `process.env["NAME"]`, `import.meta.env.NAME`, `Deno.env.get("NAME")`,
  `Bun.env.NAME`, and destructuring `const { A, B: alias, C = "x" } = process.env`.
- Python: `os.environ["NAME"]`, `os.environ.get("NAME")`, `os.getenv("NAME")`, and the same with a bare
  `environ` / `getenv` after `from os import ...`.
- Go: `os.Getenv("NAME")`, `os.LookupEnv("NAME")`.
- Ruby: `ENV["NAME"]`, `ENV.fetch("NAME")`.
Names must match `[A-Za-z_][A-Za-z0-9_]*`. Dynamic lookups (`process.env[key]`) are ignored.
Bracket access and destructuring also apply to `import.meta.env` and `Bun.env`. Writes (`process.env.X = ...`,
`delete process.env.X`) are not reads. Names in comments or plain string contents do not count, except that strings
in `.vue`, `.svelte` and `.astro` files are scanned because quoted attributes hold code.

Built-in allow list (never reported): `NODE_ENV`, `CI`, `PATH`, `HOME`, `USER`, `SHELL`, `PWD`, `TERM`, `TZ`, `LANG`,
`TMPDIR`, `TEMP`, `TMP`, `DEBUG`, `PORT`, `HOSTNAME`, `NO_COLOR`, `FORCE_COLOR`, `GITHUB_*`, `RUNNER_*`,
plus Vite built-ins `MODE`, `DEV`, `PROD`, `SSR`, `BASE_URL` for `import.meta.env`.

### Env file parsing
Lines of `KEY=value`, optional `export ` prefix, `#` comments, blank lines, quoted values. Only keys matter.
A commented-out key (`# KEY=`) in `.env.example` counts as documented.

### Findings
| kind | Meaning | Severity |
| :-- | :-- | :-- |
| `missing-from-example` | Read in code, absent from `.env.example` | error |
| `unused` | In `.env.example` or `.env`, never read in code | warning |
| `missing-from-env` | In `.env.example`, absent from local `.env` | warning |
| `missing-in-ci` | `secrets.NAME` or `vars.NAME` referenced in `.github/workflows/*.y*ml` but not set on the repo | error |

`--gh` runs `gh secret list --json name` and `gh variable list --json name` in the target directory.
`GITHUB_TOKEN` is always considered set. If `gh` is missing or fails, exit 2 with a clear message.
Only references inside `${{ }}` expressions and `if:` conditions count, and names are compared without regard to
case. `gh` lists repository-level names only, so organisation and environment secrets and variables are reported as
missing unless passed to `--allow`.

### Human output
A single table: status marker, variable name, finding, first location (`file:line`, `+N more`), then a one-line
summary (`3 errors, 2 warnings across 41 referenced variables`). Clean run prints one line saying so.

### JSON output (`--json`)
```json
{
  "version": 1,
  "root": "/abs/path",
  "summary": { "referenced": 41, "errors": 3, "warnings": 2 },
  "findings": [
    { "kind": "missing-from-example", "name": "STRIPE_WEBHOOK_SECRET", "severity": "error",
      "locations": [{ "file": "api/billing.py", "line": 12 }] }
  ]
}
```
Findings are sorted by severity, then name. File paths use forward slashes, relative to root.

## 5. Folder structure
```
src/cli.ts            argument parsing, exit codes, wiring (bin entry)
src/discover.ts       file discovery
src/scan.ts           reference extraction (pure: text in, references out)
src/mask.ts           tells comments and string contents apart from code (pure)
src/envfile.ts        env file parser (pure)
src/workflows.ts      secrets./vars. extraction from workflow YAML (pure)
src/github.ts         gh CLI lookup
src/analyze.ts        findings from the collected sets (pure)
src/report.ts         table and JSON rendering (pure)
test/*.test.ts        unit tests for every pure module, plus a CLI smoke test on examples/
examples/drifted/     small fixture project with known drift (used by tests, demo and docs)
action.yml            composite GitHub Action
.pre-commit-hooks.yaml
website/              static landing page (no build step)
scripts/demo/         demo capture and recording scripts
assets/               demo.mp4, demo.gif, og-preview.png, logo.svg
MARKETING/            distribution-plan.md, launch-pack.md
```

## 6. Integration points
- **npx**: `npx envtally`
- **pre-commit**: `.pre-commit-hooks.yaml` with `id: envtally`, `language: node`, `pass_filenames: false`.
- **GitHub Action**: `action.yml` (composite) with inputs `path` (default `.`), `args` (default empty),
  `version` (default `latest`); runs `npx --yes envtally@<version> <path> <args>`. Branding icon and colour set.
- **package.json script**: `"lint:env": "envtally"`.

## 7. Release channels
| Channel | Install | Publish mechanism |
| :-- | :-- | :-- |
| npm | `npx envtally` | `release.yml` on `v*` tag, npm trusted publishing (OIDC) with provenance |
| GitHub Actions Marketplace | `uses: UjwalAKrishna/envtally@v1` | Manual "publish to Marketplace" tick on the GitHub Release (documented) |
| GitHub Releases | changelog | `release.yml` creates the release with generated notes |

`package.json`: name `envtally`, version `1.0.0`, `bin`, `files` (`dist`, `README.md`, `LICENSE`), `engines`,
`repository`, `homepage` `https://envtally-cli.pages.dev`, `bugs`, and 12-15 search keywords.

## 8. Website and hosting
- Target: **Cloudflare Pages**, project name `envtally-cli` (`envtally.pages.dev` belongs to an unrelated project), URL `https://envtally-cli.pages.dev`.
- `website/` is plain HTML, CSS and vanilla JS. No framework, no build step, no external fonts or scripts.
- `wrangler.toml` at repo root with `pages_build_output_dir = "website"`; `website/_headers` for cache and security headers.
- Deploy: `npx wrangler pages deploy website --project-name envtally-cli`.
- Interactive demo: an in-page terminal that replays real CLI output captured from `examples/` into
  `website/demo-data.json` (scenario picker: default run, `--json`, clean run, GitHub Action workflow).

## 9. Demo media
`scripts/demo/` holds a capture script (runs the real CLI on `examples/`), a terminal player page and a Playwright
recorder. Outputs: `assets/demo.mp4` (1920x1080, H.264, 30-60 s, under 10 MB), `assets/demo.gif` (under 5 MB),
`assets/og-preview.png` (1280x640).

## 10. Definition of done
Lint, typecheck, build and tests pass locally and in CI on Linux, macOS and Windows; `npx .` on `examples/drifted`
prints the expected table and exits 1; every item in sections 4-9 exists.
