# Claude configuration

Reusable Claude Code setup for spec-driven TypeScript projects: subagents, skills, safety hooks and doc templates. Extracted from a real project (Next.js + pnpm monorepo) and made project-agnostic.

## What's inside

| Path | Purpose |
|------|---------|
| `CLAUDE.md` | Project instructions template – fill the `{{…}}` placeholders |
| `.claude/agents/` | `planner` (opus) → `coder` (sonnet) → `qa` (sonnet) → `reviewer` (opus) |
| `.claude/skills/spec` | `/spec [idea]` – interviews you in rounds (with suggested answers) until there is enough to build, then writes `docs/SPEC.md` (lite: `docs/PLAN.md`) and fills `CLAUDE.md` |
| `.claude/skills/run-stage` | `/run-stage <stage\|ID>` – runs the whole plan → code → qa → review loop with human checkpoints |
| `.claude/skills/prepare-mr` | `/prepare-mr [--create]` – checks, commit/diff validation, MR text |
| `.claude/hooks/guard-secrets.mjs` | Blocks reading/writing `.env*`, keys, and commands that dump env vars |
| `.claude/hooks/guard-git.mjs` | Blocks `reset --hard`, `clean -f`, rebase, force push, pushes/commits on `main`/`develop`; enforces Conventional Commits + `(Sx-Ty)` task id |
| `.claude/hooks/format-lint.mjs` | After edits: Prettier + ESLint `--fix` (no-op until installed) |
| `.claude/hooks/stop-check.mjs` | Before finishing a turn: `pnpm typecheck` + `test:fast`/`test` if code changed |
| `.claude/settings.json` | Wires the hooks, denies `.env` reads, asks before `*eval*` commands, enables plugins |
| `docs/` | `SPEC.md` stub, `tasks/`, `decisions.md`, `questions.md`, `guidelines/` |

## Presets

| Preset | For | What you get |
|--------|-----|--------------|
| `lite` | portfolio, landing, small apps | `coder` + `reviewer`, short `docs/PLAN.md`, commits on `main` allowed, no task ids, no stages/skills |
| `hard` | spec-driven projects, teams | everything above the table: SPEC, stages, 4 agents, `/run-stage`, `/prepare-mr`, protected `main`/`develop`, `(Sx-Ty)` in commits |

The repo root is the `hard` preset; `presets/lite/` is an overlay (files copied over the root, `remove.txt` lists what to delete). Git rules per preset live in `.claude/hooks/git-rules.json` (`protected` branches, `requireTaskId`).

## Use in a new project

```bash
git clone https://github.com/Illia-Ivanilov/Claude-configuration.git my-project
cd my-project
node init.mjs
```

`init.mjs` asks for the preset (or pass it: `node init.mjs lite`), the project name and whether to start a fresh git history, then applies the preset and deletes itself and `presets/`. Finally it offers to start Claude Code with `/spec`, which asks about the project and writes the spec; you can also run `/spec` later (re-running it fills gaps in an existing spec).

To add a preset: create `presets/<name>/` with the files that differ and an optional `remove.txt`, and add a line to `PRESETS` in `init.mjs`.

Then:

1. Fill the `{{…}}` placeholders in `CLAUDE.md` and replace `docs/SPEC.md` with the real spec (requirement IDs + acceptance criteria + Stages).
2. Adjust to your stack if it is not pnpm/TypeScript: commands in `CLAUDE.md`, the agents and skills (`pnpm lint && pnpm typecheck && pnpm test`), `stop-check.mjs`, and the `typescript-lsp` plugin in `settings.json`.
3. Adjust protected branches (`main|master|develop`) in `guard-git.mjs` and the `ask` rules in `settings.json` if needed.
4. `prepare-mr --create` opens the MR/PR with `glab` or `gh`, depending on the remote.
5. Optional: connect the Context7 MCP server (agents use it for library docs).

Requirements: Node.js (hooks are plain `.mjs`, no dependencies).
