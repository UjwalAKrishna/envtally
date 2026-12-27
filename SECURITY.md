# Security Policy

## Supported versions

Only the latest release of envtally receives security fixes. Older versions are not patched; upgrade to the most recent release.

## Reporting a vulnerability

Please do not open a public issue for security problems.

Report vulnerabilities through GitHub private vulnerability reporting on this repository: go to the **Security** tab and choose **Report a vulnerability**. This keeps the report private between you and the maintainers until a fix is available.

Include:

- the envtally version (`envtally --version`) and Node.js version
- the steps or input needed to reproduce the issue
- the impact you expect

You can expect an acknowledgement within a few business days. Confirmed issues are fixed in a new release, and the advisory is published once users have had a reasonable chance to upgrade.

## Scope

envtally reads files in the directory you point it at and, with `--gh`, runs the GitHub CLI (`gh`) to list secret and variable names. It makes no other network calls. Reports about the behaviour of `gh` itself should go to the GitHub CLI project.
