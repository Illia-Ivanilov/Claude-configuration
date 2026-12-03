# Claude configuration

Reusable Claude Code setup for spec-driven projects (TypeScript by default, Rust and generic profiles): subagents, skills, safety hooks and doc templates. Extracted from a real project (Next.js + pnpm monorepo) and made project-agnostic.

## What's inside

| Path | Purpose |
|------|---------|
| `CLAUDE.md` | Project instructions template – `/spec` fills the `{{…}}` placeholders. Holds the single **check command** all agents and skills use |
| `.claude/agents/` | `planner` (opus) → `coder` (sonnet) → `qa` (sonnet) → `reviewer` (opus) |
| `.claude/skills/spec` | `/spec [idea]` – interviews you in rounds (with suggested answers) until there is enough to build, then writes `docs/SPEC.md` (lite: `docs/PLAN.md`) and fills `CLAUDE.md` |
| `.claude/skills/run-stage` | `/run-stage <stage\|ID>` – runs the whole plan → code → qa → review loop with human checkpoints |
| `.claude/skills/prepare-mr` | `/prepare-mr [--create]` – checks, commit/diff validation, MR/PR text |
| `.claude/hooks/guard-secrets.mjs` | Blocks reading/writing `.env*` and keys, commands that dump env vars, and recursive searches that would read `.env` (`grep -r`, `rg -uu`, `Select-String -Recurse`, …). Commit message text is ignored, commands chained after `git` are checked |
| `.claude/hooks/guard-readonly.mjs` | Keeps the `reviewer` and `qa` subagents read-only in the shell: no git commands that change the repo, no redirects into files, `rm`/`mv`/`sed -i`/`Remove-Item`, no package installs |
| `.claude/hooks/guard-git.mjs` | Blocks `reset --hard`, `clean -f`, rebase, force push, commits/pushes on protected branches (incl. `push origin HEAD`); enforces Conventional Commits + `(Sx-Ty)` task id. Rules come from the repo the command targets (`cd …`/`git -C …`) |
| `.claude/hooks/format-lint.mjs` | After edits: Prettier + ESLint `--fix` (no-op until installed); `.rs` files with `rustfmt` |
| `.claude/hooks/stop-check.mjs` | Before finishing a turn, for every stack whose files changed: `typecheck` + `test:fast`/`test` scripts (package manager of the lockfile), and for Rust `cargo clippy -D warnings` + `cargo test`. A failing check blocks; a timeout or a missing tool only warns (`STOP_CHECK_BUDGET_MS`, default 270000, caps the total time). A green result is remembered (fingerprint of the diff and untracked files, in `.git/`), so an unchanged tree is not checked again. After one blocked stop the next one passes (`stop_hook_active`), so Claude gets one round to fix a failure, not an endless loop |
| `.claude/settings.json` | Wires the hooks, denies reading/editing `.env` and key files, allows read-only `git diff`/`git log` (`--output` is blocked by `guard-git`), enables the TypeScript LSP plugin |
| `.mcp.json` | Context7 MCP server (current library docs for the agents; free, no key needed) |
| `.claude/template.json` | Written on install: preset and template version, used by `--into` updates |
| `docs/` | `SPEC.md` stub, `tasks/`, `decisions.md`, `questions.md`, `guidelines/` |
| `init.mjs` / `test.mjs` | Preset installer / template self-test (both removed from new projects) |
| `.github/workflows/template-test.yml` | Runs `node test.mjs` on Ubuntu and Windows with Node 20 for pushes to `main` and PRs (removed from new projects) |

## Presets

| Preset | For | What you get |
|--------|-----|--------------|
| `lite` | portfolio, landing, small apps | `coder` + `reviewer`, `/spec` → short `docs/PLAN.md`, commits on `main` allowed, no task ids, no stages |
| `medium` | spec-driven, solo or small team | `/spec` → full SPEC, stages, `planner` → `coder` → `reviewer` (no qa), `/run-stage`, `/prepare-mr`, `feat/*` branches into protected `main`, no task ids, no `develop` |
| `hard` | spec-driven projects, teams | `/spec` → full SPEC with requirement IDs, stages, 4 agents, `/run-stage`, `/prepare-mr`, protected `main`/`develop`, `(Sx-Ty)` in commits |

The repo root is the `hard` preset; `presets/lite/` and `presets/medium/` are overlays (files copied over the root, `remove.txt` lists what to delete). Git rules per preset live in `.claude/hooks/git-rules.json` (`protected` branches, `requireTaskId`; defaults: `main`/`master`/`develop`, `true`).

## Profiles (project type)

Independent of the preset: the preset sets process strictness, the profile sets the project type. Chosen by `init.mjs` (or `--profile=<name>`) and stored in `.claude/template.json`.

| Profile | For | What you get |
|---------|-----|--------------|
| `web` (default) | websites, web apps | TypeScript + pnpm commands, `typescript-lsp`, impeccable, frontend-design, modern-web-guidance, Playwright check in `qa`, GitHub Actions CI (`--if-present` lint/typecheck/test, `pnpm audit --prod`; does nothing until `pnpm-lock.yaml` exists; needs `packageManager` in `package.json`) |
| `rust` | Rust, Windows-first (tray apps, CLI, services) | `cargo fmt`/`clippy -D warnings`/`test` as the check command, `rust-analyzer-lsp`, `rust-toolchain.toml`, `rustfmt.toml` (edition), static-CRT `.cargo/config.toml`, a `windows-latest` GitHub Actions CI, Rust guidelines, `target/` ignored; no web plugins |
| `generic` | anything else | no stack or UI plugins; `{{INSTALL_COMMAND}}`/`{{DEV_COMMAND}}`/`{{CHECK_COMMAND}}` in `CLAUDE.md` are filled by `/spec`; no CI (add a workflow that runs the check command) |

The repo root is the `web` profile; `profiles/<name>.json` lists what another profile removes, adds or replaces (plugins, marketplaces, permissions, `.gitignore` lines, text lines), and the files in `profiles/<name>/` are copied over the template. Add a profile: create the JSON (and the folder) and run `node test.mjs`.

**Rust toolchain on Windows** (installed by hand, not by the template): `rustup` with the `stable-x86_64-pc-windows-msvc` host, Visual Studio Build Tools 2022 ("Desktop development with C++" + Windows 11 SDK), and `rustup component add rustfmt clippy rust-analyzer`. A Dev Drive for `CARGO_HOME` and `target/` and a Defender exclusion speed up builds a lot. Run `cargo build` once at the start: a cold build of big crates (such as `windows`) is slow, and the Stop hook only warns on a timeout.

**Projects with two stacks** (e.g. Tauri: `package.json` + `Cargo.toml`): use the `web` profile; the hooks detect the stacks themselves, so the Stop hook runs the JS checks and the Rust checks (root or `src-tauri/`).

## Use in a new project

Either click **Use this template** on GitHub (new repo with a clean history), clone it and run `node init.mjs`, or:

```bash
git clone https://github.com/Illia-Ivanilov/Claude-configuration.git my-project
cd my-project
node init.mjs
```

`init.mjs` asks for the preset (or pass it: `node init.mjs lite`), whether commits and PRs may carry AI attribution (`--attribution=on|off`, default off), the project name and whether to start a fresh git history (default: yes for a plain clone of this repo, no for a repo made from the template). It applies the preset, deletes itself, `test.mjs` and `presets/`, and makes the first commit on `main` (hard: then switches to a new `develop` branch). Finally it offers to start Claude Code with `/spec`, which interviews you and writes the spec; you can run `/spec` again later to fill gaps.

Then:

1. Review the spec `/spec` wrote and commit it (hard: from a `chore/*` branch – Claude may not commit on `main`/`develop`).
2. Rust project? Choose the `rust` profile. Another non-web stack? Choose `generic`; `/spec` fills the commands and **check command** in `CLAUDE.md`. Add your language-server plugin to `settings.json`.
3. `prepare-mr --create` opens the MR/PR with `glab` or `gh`, depending on the remote.

## Add to or update an existing repo

```bash
node init.mjs --into ../my-repo          # or: node init.mjs medium --into ../my-repo
```

Run it from a clone of this template; the template itself is not changed. It shows a plan (`+` add, `~` update, `-` remove) and asks before applying:

- Template-managed files (`.claude/agents`, `skills`, `hooks`, `settings.json`) are added or updated to the template version. Files the template no longer has for this preset are removed; your own agents/skills are never touched.
- Project files (`CLAUDE.md`, `docs/`, `.gitattributes`, and the Rust profile's `rust-toolchain.toml`, `rustfmt.toml`, `.cargo/`, `.github/`) are only created if missing. `.gitignore` and `.mcp.json` get missing entries merged in.
- The installed preset is remembered in `.claude/template.json`, so a later `git pull` here + `node init.mjs --into ../my-repo` updates it (pass another preset to switch).
- Nothing is committed in the target: review with `git diff` and commit yourself. Put personal settings in `.claude/settings.local.json` – `settings.json` is overwritten on update.

## AI attribution

Off (default): `settings.json` hides Claude Code's `Co-Authored-By` trailer and PR footer, `guard-git` blocks commits that contain them, and `CLAUDE.md` says so. On: Claude Code's defaults stay, `guard-git` allows them (`"aiAttribution": true` in `.claude/hooks/git-rules.json`), and `CLAUDE.md` asks to keep them. The choice is stored in `.claude/template.json` and reused by `--into` updates; switching an existing project does not touch its `CLAUDE.md`, so edit that line yourself.

## Limits of the safety hooks

The hooks parse command lines with regular expressions: they stop accidents, not a determined bypass (for example `node -e` reading a file by a built-up name). The `deny` rules are the same kind of guard (`rm -rf` is denied, `rm -fr` is not). For a real boundary use Claude Code's sandbox (`"sandbox": { "enabled": true }` in `settings.local.json`). It works on macOS, Linux and WSL2, not on native Windows, so the template does not turn it on.

## Context7

`.mcp.json` connects the free Context7 server without a key; Claude Code asks once to approve project MCP servers. For higher rate limits get a free key at context7.com and add `"headers": { "Authorization": "Bearer ${CONTEXT7_API_KEY}" }` to the `context7` entry, with `CONTEXT7_API_KEY` set in your environment (never in the file).

## Changing the template

- Add a preset: create `presets/<name>/` with the files that differ and an optional `remove.txt`, and add a line to `PRESETS` in `init.mjs`.
- After changing presets, `init.mjs` or hooks, run `node test.mjs` (installs every preset into a temp folder, tests `--into` install/update, and checks every hook).

Requirements: Node.js 20+ and git (hooks and scripts are plain `.mjs`, no dependencies).
