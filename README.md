<div align="center">

# Claude configuration

**A Claude Code setup for spec-driven projects: subagents, skills, safety hooks and doc templates, in one command.**

[![template-test](https://github.com/Illia-Ivanilov/Claude-configuration/actions/workflows/template-test.yml/badge.svg)](https://github.com/Illia-Ivanilov/Claude-configuration/actions/workflows/template-test.yml)
[![Release](https://img.shields.io/github/v/release/Illia-Ivanilov/Claude-configuration)](CHANGELOG.md)
[![License: MIT](https://img.shields.io/github/license/Illia-Ivanilov/Claude-configuration)](LICENSE)
![Node.js 20+](https://img.shields.io/badge/node-%E2%89%A520-339933?logo=nodedotjs&logoColor=white)
![Dependencies: none](https://img.shields.io/badge/dependencies-none-brightgreen)
[![Claude Code](https://img.shields.io/badge/Claude_Code-ready-D97757?logo=claude&logoColor=white)](https://code.claude.com/docs)
[![Use this template](https://img.shields.io/badge/Use_this_template-2ea44f?logo=github&logoColor=white)](https://github.com/Illia-Ivanilov/Claude-configuration/generate)

**English** · [Русский](README.ru.md) · [Українська](README.uk.md)

</div>

## Why

Claude Code is strong at writing code and weak at staying inside a process: it guesses scope, mixes tasks into one commit, skips tests and happily reads `.env`. This template gives every project the same guard rails: a spec written from an interview, small planned tasks, one commit per task with its tests, an independent review, and hooks that block risky commands before they run.

It was extracted from a real project (Next.js + pnpm monorepo), made project-agnostic, and covers TypeScript, Rust and any other stack.

## Quick start

```bash
git clone https://github.com/Illia-Ivanilov/Claude-configuration.git my-project
cd my-project
node init.mjs
```

Or click **Use this template** on GitHub, clone your new repo and run `node init.mjs` there.

`init.mjs` asks for the preset, the profile, whether commits may carry AI attribution, the project name and whether to start a fresh git history. It applies your choices, removes the template-only files, makes the first commit on `main` (hard: then switches to `develop`) and offers to start Claude Code with `/spec`, which interviews you and writes the spec.

Then review the spec and commit it (hard: from a `chore/*` branch). In `medium` and `hard`, continue with `/run-stage 0`; in `lite`, ask Claude for the first item of `docs/PLAN.md`.

The preset, profile and attribution can also be passed as arguments: `node init.mjs hard --profile=rust --attribution=off`.

## Presets

The preset sets how strict the process is.

| | `lite` | `medium` | `hard` |
|---|---|---|---|
| **For** | portfolio, landing, small apps | spec-driven, solo or small team | spec-driven, teams |
| **Spec** | short `docs/PLAN.md` | full `docs/SPEC.md`, stages | full SPEC with requirement IDs, stages |
| **Agents** | coder, reviewer | planner, coder, reviewer | planner, coder, qa, reviewer |
| **Skills** | `/spec` | `/spec`, `/run-stage`, `/prepare-mr` | `/spec`, `/run-stage`, `/prepare-mr` |
| **Branches** | commits on `main` allowed | `feat/*` into protected `main` | `feat/*` into `develop`, protected `main`/`develop` |
| **Task id in commits** | no | no | `(S1-T3)` required |

## How it works

The full `hard` flow. `medium` has no qa step; `lite` is only coder and reviewer.

```mermaid
flowchart LR
    S["/spec<br/>interview → SPEC.md"] --> P["planner<br/>tasks per requirement"]
    P --> A{{"you approve the plan"}}
    A --> C["coder<br/>one task = one commit + tests"]
    C -->|next task| C
    C --> Q["qa<br/>acceptance criteria → tests"]
    Q -->|gaps| C
    Q --> R["reviewer<br/>whole branch"]
    R -->|blockers| C
    R --> M["/prepare-mr<br/>checks + MR text"]
    M --> H{{"you merge"}}
```

`/run-stage <stage|ID>` drives this loop and stops at every checkpoint: plan approval, open questions, review results and the hand-off. Decisions that need you go to `docs/questions.md` in a fixed format (problem, options, recommendation, what is blocked); small ones go to `docs/decisions.md`.

## Profiles

The profile sets the project type, independent of the preset.

| Profile | For | What you get |
|---|---|---|
| `web` (default) | websites, web apps | TypeScript + pnpm commands, `typescript-lsp`, UI design plugins (impeccable, frontend-design, modern-web-guidance), Playwright check in `qa`, GitHub Actions CI |
| `rust` | Rust, Windows-first (tray apps, CLI, services) | `cargo fmt` / `clippy -D warnings` / `test` as the check command, `rust-analyzer-lsp`, toolchain and format files, static-CRT `.cargo/config.toml`, `windows-latest` CI |
| `generic` | anything else | no stack or UI plugins; `/spec` fills the install, dev and check commands in `CLAUDE.md`; no CI |

<details>
<summary>Details: web CI, Rust toolchain on Windows, two-stack projects</summary>

**Web CI** runs `lint`, `typecheck` and `test` with `--if-present`, then `pnpm audit --prod`. It does nothing until `pnpm-lock.yaml` exists, so it stays green during stage 0. It needs `packageManager` in `package.json` (`corepack use pnpm@latest` adds it).

**Rust toolchain on Windows** is installed by hand: `rustup` with the `stable-x86_64-pc-windows-msvc` host, Visual Studio Build Tools 2022 ("Desktop development with C++" + Windows 11 SDK), and `rustup component add rustfmt clippy rust-analyzer`. A Dev Drive for `CARGO_HOME` and `target/` plus a Defender exclusion speed builds up a lot. Run `cargo build` once at the start: a cold build of big crates is slow, and the Stop hook only warns on a timeout.

**Two stacks** (for example Tauri: `package.json` + `Cargo.toml`): use the `web` profile. The hooks detect the stacks themselves, so the Stop hook runs both the JS and the Rust checks (root or `src-tauri/`).

</details>

## Safety hooks

Plain Node.js scripts in `.claude/hooks/`, wired in `.claude/settings.json`. A blocked call returns a reason to Claude, which then changes course.

| Hook | When | What it does |
|---|---|---|
| `guard-secrets` | before any file or shell tool | Blocks reading or writing `.env*` (except `.env.example`) and key files, commands that print environment variables, and recursive searches that would read `.env` |
| `guard-git` | before shell commands | Blocks `reset --hard`, `clean -f`, rebase, force push, `--no-verify`, commits and pushes on protected branches; enforces Conventional Commits and the task id. Rules come from the repo the command targets |
| `guard-readonly` | before shell commands | Keeps the `reviewer` and `qa` subagents read-only: no git writes, file redirects, deletes or package installs |
| `format-lint` | after edits | Prettier and ESLint `--fix` (once installed), `rustfmt` for `.rs`; a syntax error blocks |
| `stop-check` | before Claude finishes a turn | Runs typecheck and tests (or `cargo clippy` + `cargo test`) for every stack whose files changed; a failure sends Claude back to fix it. Green results are remembered, so an unchanged tree is not checked twice |

> [!IMPORTANT]
> The hooks parse command lines with regular expressions. They stop accidents, not a determined bypass. For a real boundary, enable Claude Code's sandbox (`"sandbox": { "enabled": true }` in `.claude/settings.local.json`); it works on macOS, Linux and WSL2, not on native Windows, so the template leaves it off.

## Add to or update an existing repo

```bash
node init.mjs --into ../my-repo          # or: node init.mjs medium --into ../my-repo
```

Run it from a clone of this template. It shows a plan (`+` add, `~` update, `-` remove) and asks before applying. Nothing is committed in the target.

- **Template-managed files** (`.claude/agents`, `skills`, `hooks`, `settings.json`) are updated to the template version. Your own agents and skills are never touched.
- **Project files** (`CLAUDE.md`, `docs/`, `.gitattributes`, CI and the Rust config files) are only created if missing. `.gitignore` and `.mcp.json` get missing entries merged in.
- **Your choices** (preset, profile, attribution) are stored in `.claude/template.json`, so `git pull` here plus the same command updates the project later.

Put personal settings in `.claude/settings.local.json`: `settings.json` is overwritten on update.

## Configuration

### AI attribution

**Off** (default): `settings.json` hides Claude Code's `Co-Authored-By` trailer and PR footer, `guard-git` blocks commits that contain them, and `CLAUDE.md` says so. **On**: Claude Code's defaults stay, and `guard-git` allows them (`"aiAttribution": true` in `.claude/hooks/git-rules.json`). Switching an existing project with `--into` does not touch its `CLAUDE.md`; edit that line yourself.

### Context7

`.mcp.json` connects the free [Context7](https://context7.com) server, which gives the agents current library docs. No key is needed; Claude Code asks once to approve project MCP servers. For higher rate limits add `"headers": { "Authorization": "Bearer ${CONTEXT7_API_KEY}" }` to the `context7` entry and set `CONTEXT7_API_KEY` in your environment, never in the file.

### Git rules

Per preset in `.claude/hooks/git-rules.json`: `protected` branches (default `main`, `master`, `develop`), `requireTaskId` (default `true`) and `aiAttribution`.

## What's inside

<details>
<summary>File map</summary>

| Path | Purpose |
|---|---|
| `CLAUDE.md` | Project instructions; `/spec` fills the `{{…}}` placeholders. Holds the single **check command** every agent and skill runs |
| `.claude/agents/` | `planner` (opus), `coder` (sonnet), `qa` (sonnet), `reviewer` (opus) |
| `.claude/skills/spec` | `/spec [idea]`: interviews you in rounds with suggested answers, then writes the spec and fills `CLAUDE.md` |
| `.claude/skills/run-stage` | `/run-stage <stage\|ID>`: the plan → code → qa → review loop with human checkpoints |
| `.claude/skills/prepare-mr` | `/prepare-mr [--create]`: checks, commit and diff-size validation, MR/PR text; `--create` opens it with `gh` or `glab` |
| `.claude/hooks/` | The safety hooks above, plus `lib.mjs` |
| `.claude/settings.json` | Hooks, permissions (deny for secrets, allow for read-only git and the check commands), plugins |
| `.mcp.json` | Context7 MCP server |
| `docs/` | `SPEC.md` stub, `tasks/`, `decisions.md`, `questions.md`, `guidelines/` |
| `presets/`, `profiles/` | Overlays applied by `init.mjs` (template only) |
| `init.mjs`, `test.mjs` | Installer and template self-test (template only) |

</details>

## FAQ

**Does it work on Windows?** Yes, Windows is the main platform. The hooks understand PowerShell and Git Bash paths, and CI runs the self-test on Windows and Ubuntu.

**Why does Claude refuse to commit on `main`?** In `medium` and `hard`, `main` (and `develop`) are protected: work happens on `feat/*` or `chore/*` branches and humans merge. Change `protected` in `git-rules.json` if you want otherwise.

**Claude finished, but the Stop hook sent it back. Why?** A typecheck or test failed. Claude gets one round to fix it; after that the turn ends anyway, so it never loops forever. A timeout or a missing tool only warns.

**Can I use only the hooks?** Yes: copy `.claude/hooks/` and the `hooks` block of `.claude/settings.json`. Node.js 20+ is the only requirement. Without a `git-rules.json`, `guard-git` uses the `hard` rules (protected `main`/`master`/`develop`, task id required); copy the one from `presets/lite` or `presets/medium` for looser rules.

## Changing the template

- **Add a preset**: create `presets/<name>/` with the files that differ and an optional `remove.txt`, then add a line to `PRESETS` in `init.mjs`.
- **Add a profile**: create `profiles/<name>.json` (what to remove, add or replace) and optionally `profiles/<name>/` with files to copy over the template.
- **Test**: `node test.mjs` installs every preset and profile into a temp folder, tests `--into`, checks every hook and that the three READMEs have the same structure. CI runs it on every PR.
- **Release**: add the changes to `CHANGELOG.md` under a new version, merge, then tag `vX.Y.Z` on `main` and publish a GitHub release. `--into` shows projects the installed and the current version.
- **Translations**: change `README.md`, `README.ru.md` and `README.uk.md` in the same PR.

Requirements: Node.js 20+ and git. No dependencies.

## License

[MIT](LICENSE) © Illia Ivanilov
