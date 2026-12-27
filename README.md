# envtally

Reports environment variable drift between your code, `.env.example`, your local `.env` and GitHub Actions secrets.

```sh
npx envtally
```

| Flag | Meaning |
| :-- | :-- |
| `--example <file>` | Example file, relative to the path (default `.env.example`) |
| `--env <file>` | Local env file, relative to the path (default `.env`); skipped if absent |
| `--gh` | Check workflow secrets and variables against GitHub; needs an authenticated `gh` |
| `--allow <NAME>` | Ignore a variable everywhere; repeatable |
| `--ignore <glob>` | Skip matching paths; repeatable |
| `--strict` | Exit 1 on warnings too |
| `--json` | Print a JSON report |
| `--no-color` | Disable colour; `NO_COLOR` does the same, and `FORCE_COLOR=1` enables colour without a terminal |
| `-h`, `--help` | Show help |
| `-v`, `--version` | Show the version |

Exit codes: `0` no errors, `1` drift found, `2` usage or runtime error.
