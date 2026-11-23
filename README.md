# Claude configuration

Reusable Claude Code setup for spec-driven TypeScript projects: subagents, skills, safety hooks and doc templates. Extracted from a real project (Next.js + pnpm monorepo) and made project-agnostic.

## What's inside

| Path | Purpose |
|------|---------|
| `CLAUDE.md` | Project instructions template – `/spec` fills the `{{…}}` placeholders. Holds the single **check command** all agents and skills use |
| `.claude/agents/` | `planner` (opus) → `coder` (sonnet) → `qa` (sonnet) → `reviewer` (opus) |
| `.claude/skills/spec` | `/spec [idea]` – interviews you in rounds (with suggested answers) until there is enough to build, then writes `docs/SPEC.md` (lite: `docs/PLAN.md`) and fills `CLAUDE.md` |
| `.claude/skills/run-stage` | `/run-stage <stage\|ID>` – runs the whole plan → code → qa → review loop with human checkpoints |
| `.claude/skills/prepare-mr` | `/prepare-mr [--create]` – checks, commit/diff validation, MR/PR text |
| `.claude/hooks/guard-secrets.mjs` | Blocks reading/writing `.env*` and keys, commands that dump env vars, and recursive searches that would read `.env` (`grep -r`, `rg -uu`, `Select-String -Recurse`, …) |
| `.claude/hooks/guard-git.mjs` | Blocks `reset --hard`, `clean -f`, rebase, force push, commits/pushes on protected branches (incl. `push origin HEAD`); enforces Conventional Commits + `(Sx-Ty)` task id. Rules come from the repo the command targets (`cd …`/`git -C …`) |
| `.claude/hooks/format-lint.mjs` | After edits: Prettier + ESLint `--fix` (no-op until installed) |
| `.claude/hooks/stop-check.mjs` | Before finishing a turn: `typecheck` + `test:fast`/`test` scripts if code changed, with the package manager of the lockfile (pnpm/yarn/bun/npm) |
| `.claude/settings.json` | Wires the hooks, denies `.env` reads, enables the TypeScript LSP plugin |
| `.mcp.json` | Context7 MCP server (current library docs for the agents; free, no key needed) |
| `.claude/template.json` | Written on install: preset and template version, used by `--into` updates |
| `docs/` | `SPEC.md` stub, `tasks/`, `decisions.md`, `questions.md`, `guidelines/` |
| `init.mjs` / `test.mjs` | Preset installer / template self-test (both removed from new projects) |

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
| `web` (default) | websites, web apps | TypeScript + pnpm commands, `typescript-lsp`, impeccable, frontend-design, modern-web-guidance, Playwright check in `qa` |
| `generic` | anything else | no stack or UI plugins; `{{INSTALL_COMMAND}}`/`{{DEV_COMMAND}}`/`{{CHECK_COMMAND}}` in `CLAUDE.md` are filled by `/spec` |

The repo root is the `web` profile; `profiles/<name>.json` lists what another profile removes or replaces (plugins, marketplaces, permissions, text lines). Add a profile: create the JSON and run `node test.mjs`.

## Use in a new project

Either click **Use this template** on GitHub (new repo with a clean history), clone it and run `node init.mjs`, or:

```bash
git clone https://github.com/Illia-Ivanilov/Claude-configuration.git my-project
cd my-project
node init.mjs
```

`init.mjs` asks for the preset (or pass it: `node init.mjs lite`), the project name and whether to start a fresh git history (default: yes for a plain clone of this repo, no for a repo made from the template). It applies the preset, deletes itself, `test.mjs` and `presets/`, and makes the first commit on `main` (hard: then switches to a new `develop` branch). Finally it offers to start Claude Code with `/spec`, which interviews you and writes the spec; you can run `/spec` again later to fill gaps.

Then:

1. Review the spec `/spec` wrote and commit it (hard: from a `chore/*` branch – Claude may not commit on `main`/`develop`).
2. Not a web project? Choose the `generic` profile; `/spec` fills the commands and **check command** in `CLAUDE.md`. Add your language-server plugin to `settings.json`.
3. `prepare-mr --create` opens the MR/PR with `glab` or `gh`, depending on the remote.

## Add to or update an existing repo

```bash
node init.mjs --into ../my-repo          # or: node init.mjs medium --into ../my-repo
```

Run it from a clone of this template; the template itself is not changed. It shows a plan (`+` add, `~` update, `-` remove) and asks before applying:

- Template-managed files (`.claude/agents`, `skills`, `hooks`, `settings.json`) are added or updated to the template version. Files the template no longer has for this preset are removed; your own agents/skills are never touched.
- Project files (`CLAUDE.md`, `docs/`, `.gitattributes`) are only created if missing. `.gitignore` and `.mcp.json` get missing entries merged in.
- The installed preset is remembered in `.claude/template.json`, so a later `git pull` here + `node init.mjs --into ../my-repo` updates it (pass another preset to switch).
- Nothing is committed in the target: review with `git diff` and commit yourself. Put personal settings in `.claude/settings.local.json` – `settings.json` is overwritten on update.

## Context7

`.mcp.json` connects the free Context7 server without a key; Claude Code asks once to approve project MCP servers. For higher rate limits get a free key at context7.com and add `"headers": { "Authorization": "Bearer ${CONTEXT7_API_KEY}" }` to the `context7` entry, with `CONTEXT7_API_KEY` set in your environment (never in the file).

## Changing the template

- Add a preset: create `presets/<name>/` with the files that differ and an optional `remove.txt`, and add a line to `PRESETS` in `init.mjs`.
- After changing presets, `init.mjs` or hooks, run `node test.mjs` (installs every preset into a temp folder, tests `--into` install/update, and checks every hook).

Requirements: Node.js 20+ and git (hooks and scripts are plain `.mjs`, no dependencies).
