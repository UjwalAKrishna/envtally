# Launch pack

Post only after the repository is public, the package is on npm and the site is deployed. Fill in every bracketed placeholder, or delete the sentence.

## Product Hunt

Tagline (52 characters):

> Catch missing env vars before your deploy finds them

Description:

> envtally is a zero-dependency CLI that lists the environment variables your code reads and compares them with .env.example, your local .env and, optionally, the secrets your GitHub Actions workflows use. One table, exit code 1 on drift. JavaScript, TypeScript, Python, Go and Ruby. MIT licensed.

First comment:

> Hi, I made envtally. [Your own experience here.]
>
> The problem is simple to describe: someone adds `os.getenv("STRIPE_WEBHOOK_SECRET")`, forgets `.env.example`, forgets the CI secret, and the tests still pass. The failure shows up when the app starts somewhere else.
>
> A few choices I made. It starts from the code, because the code is what actually needs the variable. It compares names only and never prints values. It has no runtime dependencies and no config file. The only network call is the `gh` lookup you ask for with `--gh`.
>
> It is regex based, so it does not see dynamic lookups or variables read through a config library. If it misses or misreads something in your project, a small code sample is the most useful thing you can send me.

Gallery captions:

1. Drift in one table: what is missing, what is unused, and where
2. A clean project gets one line and exit code 0
3. JSON output for scripts
4. A GitHub Action step checks every pull request

## Hacker News

Title:

> Show HN: Envtally – find env vars your code reads that .env.example and CI miss

First comment:

> envtally scans JS/TS, Python, Go and Ruby for variables read by a literal name, then compares that set with .env.example, the local .env, and with `--gh`, the secrets and variables referenced in `.github/workflows` against what is set on the repository.
>
> Implementation: a small lexer separates comments and strings from code, then per-language regexes run over what is left. Writes (`process.env.X = ...`) do not count as reads. I chose this over real parsers to keep it at zero runtime dependencies. The cost is that it is a heuristic: dynamic lookups and variables read through config libraries are invisible, and those show up as "unused" until you `--allow` them.
>
> `--gh` only sees repository-level secrets and variables, because it uses `gh secret list` and `gh variable list` as is. Organisation and environment secrets need `--allow`.
>
> Exit codes are 0, 1 (drift) and 2 (usage or runtime error). `--json` for machine-readable output.
>
> [Your own reason for building it.] I would like to hear about patterns it gets wrong.

## Reddit

Read each subreddit's rules on self-promotion before posting; they change.

### r/node (check the self-promotion rules)

Title: How do you keep .env.example in step with process.env?

> A variable added in code but not in `.env.example` passes tests and fails on the next machine. I wrote a small CLI for this: it reads `process.env`, `import.meta.env`, `Bun.env` and `Deno.env.get` usage, including destructuring, and reports what `.env.example` is missing and what nothing reads any more. `npx envtally`, no runtime dependencies, exit code 1 for CI.
>
> It only sees literal names, so `process.env[key]` and config wrappers are not covered. How do you handle those cases?
>
> [repository link]

### r/Python (check the self-promotion rules; some project posts are limited to a set thread or format)

Title: Finding os.getenv() names that never made it into .env.example

> envtally scans for `os.environ[...]`, `os.environ.get` and `os.getenv`, including the bare forms after `from os import ...`, and compares the names with `.env.example`. It skips comments, docstrings and writes such as `os.environ["X"] = "1"`.
>
> It is a Node tool (`npx envtally`), so you need Node 22 installed even in a Python project. It does not see variables read through settings classes such as pydantic-settings.
>
> [repository link]

### r/devops (check the self-promotion rules)

Title: Catching missing GitHub Actions secrets before the workflow runs

> A workflow that references a secret nobody created gets an empty string, not an error. `envtally --gh` lists every `secrets.NAME` and `vars.NAME` in your workflows and reports the ones not set on the repository, next to the drift between your code and `.env.example`.
>
> Limits: repository-level secrets and variables only (pass organisation and environment ones with `--allow`), and in Actions it needs a token that may list secrets, which the default `GITHUB_TOKEN` cannot.
>
> [repository link]

## X

1. Someone adds `os.getenv("STRIPE_WEBHOOK_SECRET")`, forgets `.env.example` and the CI secret. Tests pass. The app fails where it is deployed. I built envtally to catch that. #devtools #opensource
2. `npx envtally` reads your JS/TS, Python, Go and Ruby, and compares the variables with `.env.example` and your local `.env`. One table, with file and line.
3. It reports both directions: read but undocumented (error), listed but never read (warning).
4. `--gh` also checks the secrets and variables your GitHub Actions workflows reference. Repository level only.
5. Zero runtime dependencies, names only, exit code 1 on drift. There is a GitHub Action and a pre-commit hook.
6. It is regex based, so dynamic lookups are not seen. Tell me what it misses: [repository link] #nodejs #github

## LinkedIn

> A variable that exists on one laptop and nowhere else is an easy bug to create and an annoying one to find.
>
> I built envtally, an open source command line tool that compares the environment variables your code reads with `.env.example`, your local `.env` and your GitHub Actions secrets, and fails the build when they disagree.
>
> It is deliberately narrow: names only, no values, no config file, no runtime dependencies. It does not replace a secret manager or a secret scanner.
>
> [Your own experience here.]
>
> [repository link]
>
> #opensource #devops #developertools #nodejs

## Directories

Free listings, or listings with a free tier. Verify before submitting that each still accepts submissions at no cost.

| Directory | Note |
| :-- | :-- |
| Terminal Trove | Catalogue of terminal tools (verify before submitting) |
| Console.dev | Reviews developer tools; suggest it to the editors (verify before submitting) |
| AlternativeTo | Add it as a developer tool (verify before submitting) |
| LibHunt | Indexes open source projects (verify before submitting) |
| DevHunt | Launches for developer tools (verify before submitting) |
| Uneed | Product launches, free queue (verify before submitting) |
| Peerlist Launchpad | Weekly project launches (verify before submitting) |
| Fazier | Product launches (verify before submitting) |
| SourceForge | Project directory (verify before submitting) |
| StackShare | Tool listings (verify before submitting) |

## Awesome lists

Read each list's contribution guide first. One pull request per list.

Suggested entry:

> [envtally](https://github.com/UjwalAKrishna/envtally) - Reports environment variables your code reads that are missing from .env.example or CI settings.

| List | Section | Note |
| :-- | :-- | :-- |
| `caramelomartins/awesome-linters` | Env | Has an Env section; alphabetical order. Last push 2024, so merging may be slow (verify before submitting) |
| `sdras/awesome-actions` | Static Analysis, Linting | After the Marketplace listing. Last push 2024 (verify before submitting) |
| `sindresorhus/awesome-nodejs` | Command-line utilities | Requires 100 stars and a repository older than 30 days; high bar (verify before submitting) |
| `analysis-tools-dev/static-analysis` | add a file under `data/tools` | Requires six months public, 20 stars and more than one human contributor (verify before submitting) |

## Alternatives, for answering questions

- `dotenv-linter` lints `.env` files themselves.
- `envalid` and `t3-env` validate variables when the application runs.
- `dotenvx` focuses on loading and encrypting env files.

envtally's part is different: it starts from what the source code reads and compares that with the files and CI settings. These tools can be used together. Do not claim that nothing else does this.
