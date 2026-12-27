<img src="assets/logo.svg" alt="" width="240">

# envtally

Finds the environment variables your code reads that `.env.example`, your local `.env` or your GitHub repository do not know about, and fails CI when it does.

[![CI](https://img.shields.io/github/actions/workflow/status/UjwalAKrishna/envtally/ci.yml?branch=main&label=CI)](https://github.com/UjwalAKrishna/envtally/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/envtally)](https://www.npmjs.com/package/envtally)
[![npm downloads](https://img.shields.io/npm/dm/envtally)](https://www.npmjs.com/package/envtally)
[![licence: MIT](https://img.shields.io/badge/licence-MIT-green)](LICENSE)
[![live demo](https://img.shields.io/badge/live%20demo-envtally--cli.pages.dev-34d399)](https://envtally-cli.pages.dev)

```sh
npx envtally
```

[![envtally reporting three errors and three warnings on a sample project](assets/demo.gif)](assets/demo.mp4)

Social preview image: [assets/og-preview.png](assets/og-preview.png)

Website with an interactive replay: <https://envtally-cli.pages.dev>

## Quickstart

Needs Node.js 22 or later. In your project:

```sh
npx envtally
```

envtally compares against `.env.example` and stops with exit code 2 if there is none. If your project has no example file yet, create an empty one and run again: every variable your code reads is listed as missing.

To try it on the sample project in this repository:

```sh
git clone https://github.com/UjwalAKrishna/envtally.git
cd envtally
npm ci
npm run build
node dist/cli.js examples/drifted --env local.env
```

```text
   VARIABLE               FINDING                    LOCATION
 ✗ SESSION_SECRET         missing from .env.example  web/server.js:3
 ✗ STRIPE_WEBHOOK_SECRET  missing from .env.example  api/billing.py:6 +1 more
 ✗ VITE_ANALYTICS_KEY     missing from .env.example  web/client.ts:1
 ! LEGACY_BILLING_URL     never read in code         .env.example:7 +1 more
 ! REDIS_URL              missing from local.env     .env.example:3
 ! SMTP_HOST              never read in code         local.env:4

3 errors, 3 warnings across 7 referenced variables
```

The sample keeps its local env file in `local.env`, hence `--env`. Your own project uses `.env` by default.

## Findings

| Finding | What it means | Severity |
| :-- | :-- | :-- |
| `missing-from-example` | Read in code, absent from `.env.example` | error |
| `missing-in-ci` | `secrets.NAME` or `vars.NAME` in a workflow, not set on the repository (needs `--gh`) | error |
| `unused` | In `.env.example` or `.env`, never read in code | warning |
| `missing-from-env` | In `.env.example`, absent from the local `.env` | warning |

Only names are compared. Values are never checked or printed. A commented-out key (`# LOG_LEVEL=debug`) in `.env.example` documents an optional variable: it satisfies the first check and is not reported as unused or missing.

## What counts as a read

| Language (extensions) | Patterns |
| :-- | :-- |
| JavaScript, TypeScript (`.js .jsx .mjs .cjs .ts .tsx .mts .cts .vue .svelte .astro`) | `process.env.NAME`, `process.env["NAME"]`, `import.meta.env.NAME`, `Bun.env.NAME`, `Deno.env.get("NAME")`, `const { A, B: alias, C = "x" } = process.env`. Bracket access and destructuring also work on `import.meta.env` and `Bun.env`. |
| Python (`.py`) | `os.environ["NAME"]`, `os.environ.get("NAME")`, `os.getenv("NAME")`, and bare `environ` / `getenv` after `from os import ...` |
| Go (`.go`) | `os.Getenv("NAME")`, `os.LookupEnv("NAME")` |
| Ruby (`.rb`) | `ENV["NAME"]`, `ENV.fetch("NAME")` |

- Writes such as `process.env.X = "1"` or `delete process.env.X` are not reads.
- Names inside comments or plain strings are not counted. The exception is `.vue`, `.svelte` and `.astro` files, where quoted attributes can hold code, so strings are scanned too.
- Dynamic lookups such as `process.env[key]` are ignored.

These names are never reported: `NODE_ENV`, `CI`, `PATH`, `HOME`, `USER`, `SHELL`, `PWD`, `TERM`, `TZ`, `LANG`, `TMPDIR`, `TEMP`, `TMP`, `DEBUG`, `PORT`, `HOSTNAME`, `NO_COLOR`, `FORCE_COLOR`, anything starting with `GITHUB_` or `RUNNER_`, and Vite's `MODE`, `DEV`, `PROD`, `SSR` and `BASE_URL` on `import.meta.env`.

## Usage

```text
envtally [path] [flags]
```

`path` is the directory to check and defaults to `.`.

| Flag | Meaning |
| :-- | :-- |
| `--example <file>` | Example file, relative to the path (default `.env.example`). A missing file is an error. |
| `--env <file>` | Local env file, relative to the path (default `.env`). Skipped silently if absent. |
| `--gh` | Also check workflow secrets and variables against GitHub |
| `--allow <NAME>` | Ignore a variable everywhere; repeatable |
| `--ignore <glob>` | Skip matching paths (`*`, `**`, `?`); repeatable. Quote the glob so your shell does not expand it. |
| `--strict` | Exit 1 on warnings too |
| `--json` | Print the JSON report and nothing else |
| `--no-color` | Disable colour. `NO_COLOR` does the same and wins over `FORCE_COLOR=1`, which enables colour without a terminal. |
| `-h`, `--help` | Show help |
| `-v`, `--version` | Show the version |

```sh
npx envtally ./api --strict
npx envtally --allow SENTRY_DSN --ignore "docs/**"
```

Inside a git work tree envtally scans the files git tracks or has not ignored. Elsewhere it walks the directory and skips `node_modules`, `.git`, `dist`, `build`, `out`, `.next`, `coverage`, `vendor`, `venv`, `.venv`, `__pycache__` and `target`. Binary files and files over 1 MB are skipped.

### Exit codes

| Code | Meaning |
| :-- | :-- |
| `0` | No errors. Warnings may be present unless `--strict` is set. |
| `1` | Drift found |
| `2` | Usage or runtime error, with a message on stderr |

### JSON output

`--json` prints one object. Errors come first, then findings are ordered by name. Paths use forward slashes and are relative to `root`.

```json
{
  "version": 1,
  "root": "/path/to/project",
  "summary": { "referenced": 7, "errors": 3, "warnings": 3 },
  "findings": [
    {
      "kind": "missing-from-example",
      "name": "SESSION_SECRET",
      "severity": "error",
      "locations": [{ "file": "web/server.js", "line": 3 }]
    }
  ]
}
```

(Excerpt: one of the six findings on the sample project.)

## Integrations

### GitHub Action

```yaml
name: Env
on: pull_request
jobs:
  envtally:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 24
      - uses: UjwalAKrishna/envtally@v1
```

| Input | Default | Meaning |
| :-- | :-- | :-- |
| `path` | `.` | Directory to check |
| `args` | empty | Extra flags separated by spaces, for example `--strict --ignore docs/**`. Quotes are not interpreted. |
| `version` | `latest` | envtally version or dist-tag to run from npm |

### pre-commit

```yaml
repos:
  - repo: https://github.com/UjwalAKrishna/envtally
    rev: v1.0.0
    hooks:
      - id: envtally
        # args: ["--strict"]
```

The hook checks the whole repository, not only staged files. pre-commit trims the hook output, so the table header loses its leading spaces.

### npm script

```sh
npm install --save-dev envtally
npm pkg set scripts.lint:env=envtally
npm run lint:env
```

This adds `"lint:env": "envtally"` to `package.json`.

## Checking GitHub secrets and variables

```sh
npx envtally --gh
```

`--gh` reads `.github/workflows/*.yml` and `*.yaml` under the checked directory for `secrets.NAME` and `vars.NAME`, then runs `gh secret list` and `gh variable list` there. It needs the [GitHub CLI](https://cli.github.com), signed in (`gh auth login` or `GH_TOKEN`), and a GitHub remote. `GITHUB_TOKEN` always counts as set.

Limits:

- Only repository-level secrets and variables are listed. Organisation and environment ones are reported as missing unless you pass them with `--allow`.
- Run it from the repository root. In a subdirectory there are no workflow files to read.
- In GitHub Actions the default `GITHUB_TOKEN` cannot list secrets. Pass a token that can read the repository's secrets and variables as `GH_TOKEN`:

```yaml
      - uses: UjwalAKrishna/envtally@v1
        with:
          args: --gh
        env:
          GH_TOKEN: ${{ secrets.ENVTALLY_TOKEN }}
```

## Deploy the site

The landing page in `website/` is static and has no build step. `wrangler.toml` configures the Cloudflare Pages project `envtally-cli`.

```sh
npx wrangler login
npx wrangler pages project create envtally-cli --production-branch main --force
npx wrangler pages deploy website --project-name envtally-cli
```

The project is called `envtally-cli` because `envtally.pages.dev` belongs to an unrelated project. Static files are cached for 30 days; when you change one, raise its `?v=` number in `website/index.html` or `website/app.js`.

[![Deploy to Cloudflare Pages](https://img.shields.io/badge/Deploy%20to-Cloudflare%20Pages-f38020?logo=cloudflare&logoColor=white)](https://dash.cloudflare.com/?to=/:account/pages/new)

The button opens the Pages setup in your Cloudflare dashboard: connect your fork, choose no framework and no build command, and set the output directory to `website`. Cloudflare's one-click deploy button supports Workers only, so it is not used here.

## Tech stack

TypeScript compiled to ESM, Node.js 22 or later, no runtime dependencies. Tests use `node:test`; Biome handles lint and formatting. The site is plain HTML, CSS and JavaScript.

## Limitations

- Matching uses regular expressions and a small comment and string lexer, not a parser. Unusual code can be missed or misread.
- Variables read through a config library, a framework or a wrapper function are not seen. So are those used only by Docker Compose, shell scripts or other tools. They show up as `unused`; silence them with `--allow`.
- No support for PHP, Rust, Java, C#, shell or other languages not listed above.
- One example file per run. In a monorepo, run it once per package directory.
- It does not scan for leaked secrets, sync or encrypt env files, or validate values.
- The only network access is the `gh` lookup behind `--gh`.

## Roadmap

Candidates, to be taken up if users ask for them. None is scheduled.

- Organisation and environment secrets in `--gh`
- More languages
- Fewer missed reads in the patterns already supported

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) and the [code of conduct](CODE_OF_CONDUCT.md). A small code sample that envtally gets wrong is a very useful bug report. Security reports: [SECURITY.md](SECURITY.md).

## Licence

[MIT](LICENSE)
