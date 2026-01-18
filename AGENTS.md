# Repository Guidelines

## Project Structure & Module Organization

This repository is currently empty; no source, tests, or assets are defined yet. As you add code, keep a predictable layout, for example:

- `src/` for application or library code.
- `tests/` for automated tests.
- `assets/` for non-code artifacts (fixtures, sample audio, etc.).
- `scripts/` for developer utilities.

If you introduce a different structure, document it here and in `README.md`.

## Build, Test, and Development Commands

No build or test commands are configured yet. When you add tooling, expose the main commands in a single place (Makefile, package.json scripts, or similar) and list them here. Examples to follow once configured:

- `make build` builds the project.
- `make test` runs the full test suite.
- `make dev` starts a local dev workflow.

## Coding Style & Naming Conventions

Until a formatter is introduced, use 2 spaces for indentation and LF line endings. Prefer lowercase-with-dashes for directories and lowercase_with_underscores for filenames. Add a formatter or linter early (for example, `prettier`, `black`, or `gofmt`) and keep this section aligned with its rules.

## Testing Guidelines

No testing framework is configured yet. When adding tests, place them under `tests/` and use a consistent naming scheme such as `*_test.ext` or `*.spec.ext`. Document any coverage expectations once tooling is in place.

## Commit & Pull Request Guidelines

No commit history is available to infer conventions. Use Conventional Commits (for example, `feat: add local TTS runner`). PRs should include a short summary, the tests run, and any relevant artifacts (logs or screenshots) that support the change.
