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
| `docs/` | `SPEC.md` stub, `tasks/`, `decisions.md`, `questions.md`, `guidelines/` |
| `init.mjs` / `test.mjs` | Preset installer / template self-test (both removed from new projects) |

## Presets

| Preset | For | What you get |
|--------|-----|--------------|
| `lite` | portfolio, landing, small apps | `coder` + `reviewer`, `/spec` → short `docs/PLAN.md`, commits on `main` allowed, no task ids, no stages |
| `hard` | spec-driven projects, teams | `/spec` → full SPEC with requirement IDs, stages, 4 agents, `/run-stage`, `/prepare-mr`, protected `main`/`develop`, `(Sx-Ty)` in commits |

The repo root is the `hard` preset; `presets/lite/` is an overlay (files copied over the root, `remove.txt` lists what to delete). Git rules per preset live in `.claude/hooks/git-rules.json` (`protected` branches, `requireTaskId`; defaults: `main`/`master`/`develop`, `true`).

## Use in a new project

```bash
git clone https://github.com/Illia-Ivanilov/Claude-configuration.git my-project
cd my-project
node init.mjs
```

`init.mjs` asks for the preset (or pass it: `node init.mjs lite`), the project name and whether to start a fresh git history. It applies the preset, deletes itself, `test.mjs` and `presets/`, and makes the first commit on `main` (hard: then switches to a new `develop` branch). Finally it offers to start Claude Code with `/spec`, which interviews you and writes the spec; you can run `/spec` again later to fill gaps.

Then:

1. Review the spec `/spec` wrote and commit it (hard: from a `chore/*` branch – Claude may not commit on `main`/`develop`).
2. Not pnpm/TypeScript? Change the commands and the **check command** in `CLAUDE.md`, and the `typescript-lsp` plugin in `settings.json`.
3. `prepare-mr --create` opens the MR/PR with `glab` or `gh`, depending on the remote.
4. Optional: connect the Context7 MCP server (agents use it for library docs).

## Changing the template

- Add a preset: create `presets/<name>/` with the files that differ and an optional `remove.txt`, and add a line to `PRESETS` in `init.mjs`.
- After changing presets, `init.mjs` or hooks, run `node test.mjs` (installs both presets into a temp folder and checks init and every hook).

Requirements: Node.js 20+ and git (hooks and scripts are plain `.mjs`, no dependencies).
