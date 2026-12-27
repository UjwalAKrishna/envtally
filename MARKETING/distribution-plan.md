# Distribution plan

Work through the steps in order. Items marked "verify" depend on a third party and were not tested.

## Before anything else: the name

An unrelated project is also called Envtally (`github.com/david0304git/envtally`, a desktop inventory of installed packages). It uses `envtally.pages.dev` and lists `envtally.org` as its homepage. The npm name `envtally` was still unclaimed on 2026-12-27. Decide whether to keep the name before publishing; renaming is much harder afterwards.

## Repository metadata

Description (under 160 characters):

> Find env var drift between your code, .env.example, .env and GitHub Actions secrets. Zero-dependency CLI for CI and pre-commit.

Topics: `env`, `environment-variables`, `dotenv`, `env-file`, `linter`, `cli`, `static-analysis`, `code-quality`, `developer-tools`, `devtools`, `ci`, `github-actions`, `pre-commit`, `pre-commit-hook`, `nodejs`, `typescript`, `configuration`, `config-drift`

```sh
gh repo edit UjwalAKrishna/envtally \
  --description "Find env var drift between your code, .env.example, .env and GitHub Actions secrets. Zero-dependency CLI for CI and pre-commit." \
  --homepage "https://envtally-cli.pages.dev" \
  --add-topic env,environment-variables,dotenv,env-file,linter,cli,static-analysis,code-quality,developer-tools,devtools,ci,github-actions,pre-commit,pre-commit-hook,nodejs,typescript,configuration,config-drift
```

## 1. Make the repository public

Do this before the first release. npm does not generate provenance for private repositories, and `release.yml` publishes with `--provenance`. GitHub Marketplace also needs a public repository.

- [ ] Check the history for anything that should not be public
- [ ] Settings > General > Change visibility
- [ ] Enable private vulnerability reporting (SECURITY.md points to it)

## 2. npm

Facts checked against npm's documentation on 2026-12-27:

- Provenance is not generated for private repositories.
- Trusted publishing needs npm CLI 11.5.1 or later and Node 22.14.0 or later.
- With trusted publishing from GitHub Actions, provenance is automatic and `--provenance` is not required.
- A new trusted publisher configuration must complete its first successful publish within 2 days, or it expires.
- The trusted publisher is configured on the package's settings page on npmjs.com.

Because that settings page belongs to an existing package, the very first publish probably needs the documented `NPM_TOKEN` fallback (verify on npmjs.com; the documentation does not state this outright).

First release:

- [ ] `npm view envtally` still returns "not found"
- [ ] Create a short-lived npm access token that may publish
- [ ] GitHub: Settings > Environments, create `npm`; add the token as the secret `NPM_TOKEN`
- [ ] Through a pull request, add to the "Publish" step in `release.yml`:

```yaml
        env:
          NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}
```

After the first publish, shortly before the next release (because of the 2-day limit):

- [ ] npmjs.com > package settings > trusted publisher: owner `UjwalAKrishna`, repository `envtally`, workflow `release.yml`, environment `npm`, allow `npm publish`
- [ ] Remove `NODE_AUTH_TOKEN` from the workflow, delete the secret, revoke the token
- [ ] Publish a release within 2 days

Search keywords are already in `package.json` (`env`, `dotenv`, `env-example`, `config-drift` and others).

## 3. Release v1.0.0

- [ ] Open a release branch from `develop` and merge it into `main` through a pull request

```sh
git checkout develop && git pull
git checkout -b release/v1.0.0
git push -u origin release/v1.0.0
gh pr create --base main --title "chore(release): v1.0.0" --body "Release 1.0.0."
```

- [ ] After CI passes and the pull request is merged, tag `main`:

```sh
git checkout main && git pull
git tag v1.0.0
git push origin v1.0.0
```

- [ ] Watch `release.yml`: it publishes to npm, creates the GitHub Release and moves the `v1` tag
- [ ] In an empty directory, run `npx envtally --version`

## 4. GitHub Actions Marketplace

Needs a public repository, two-factor authentication on the account, and the npm package (the action runs it with `npx`).

- [ ] Edit the `v1.0.0` release, tick "Publish this Action to the GitHub Marketplace", accept the terms if asked
- [ ] Categories: Code quality; Continuous integration
- [ ] Check that GitHub accepts the action name `envtally` (verify: names must be unique)
- [ ] Run the workflow from the README in a test repository

## 5. pre-commit

Nothing to submit. Users point at the repository and `rev: v1.0.0`.

- [ ] In a test repository, run `pre-commit try-repo https://github.com/UjwalAKrishna/envtally envtally --all-files`

## 6. Cloudflare Pages

- [ ] Deploy from `main`:

```sh
npx wrangler login
npx wrangler pages project create envtally-cli --production-branch main --force
npx wrangler pages deploy website --project-name envtally-cli
```

- [ ] Check that the assigned address is `https://envtally-cli.pages.dev`. If Cloudflare adds a suffix, replace the URL in `website/`, `package.json`, `scripts/demo/capture.mjs`, `README.md`, `SPEC.md` and these documents, re-record the demo, and update the repository homepage
- [ ] Open the site and check the video, the replay and the copy buttons
- [ ] Check the social preview of the URL in a link debugger

## 7. Social preview

- [ ] Settings > General > Social preview, upload `assets/og-preview.png`

## 8. Announce

Use `launch-pack.md` only after steps 1 to 6, so that every command and link in the posts works. Post on one channel at a time and stay around to answer.

## Later

- `awesome-nodejs` and `analysis-tools-dev/static-analysis` have minimum age or star requirements; see the launch pack.
