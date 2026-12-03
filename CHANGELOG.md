# Changelog

What changed between template versions. `node init.mjs --into <repo>` shows the installed and the current version; read the entries in between before applying an update.

Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions: [SemVer](https://semver.org/) — major when an update needs manual changes in projects (renamed files, changed `CLAUDE.md` contract), minor for new features, patch for fixes.

## [Unreleased]

## [1.0.0] - 2026-12-03

First release.

### Added

- Presets `lite`, `medium`, `hard`: process strictness from a short plan with two agents to a full spec with stages, four agents and task ids.
- Profiles `web`, `rust`, `generic`: project type, independent of the preset (plugins, check command, toolchain files, CI).
- Subagents `planner`, `coder`, `qa`, `reviewer`; skills `/spec`, `/run-stage`, `/prepare-mr`.
- Safety hooks: `guard-secrets`, `guard-git`, `guard-readonly` (read-only `reviewer`/`qa`), `format-lint`, `stop-check` (remembers green results).
- `init.mjs`: new project from the template, or `--into` to install into and update an existing repo; `--attribution=on|off` for AI attribution in commits and PRs.
- CI: template self-test on Ubuntu and Windows; pnpm CI for the `web` profile; Windows cargo CI with `cargo audit` for the `rust` profile.
- README in English, Russian and Ukrainian, kept in sync by `test.mjs`.

[Unreleased]: https://github.com/Illia-Ivanilov/Claude-configuration/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/Illia-Ivanilov/Claude-configuration/releases/tag/v1.0.0
