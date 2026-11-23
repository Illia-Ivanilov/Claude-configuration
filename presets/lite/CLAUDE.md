# {{PROJECT_NAME}}

{{ONE_LINE_DESCRIPTION}}. What to build is in `docs/PLAN.md` – read it before starting a feature.

## Hard constraints

- Never read, write or print real secrets: `.env`, `.env.*` (except `.env.example`), key files. Secrets only come from environment variables.
- Commits and PR descriptions carry no AI attribution: no `Co-Authored-By: Claude`, no "Generated with Claude Code" lines. The author is the human git user.
- No new dependency without asking the user.
- Keep it simple: no abstractions, config or scaffolding the plan does not need.

## Stack and layout

{{STACK}}

```
{{DIRECTORY_LAYOUT}}
docs/           PLAN.md, decisions.md, guidelines/
```

## Commands

```
pnpm install
pnpm dev
```

**Check command** (run before every commit; the only place to change it): `pnpm lint && pnpm typecheck && pnpm test` (whatever scripts exist)

(Update this section as the scripts are actually created. The Stop hook runs the `typecheck` and `test:fast`/`test` scripts from package.json when they exist, with the package manager of the lockfile.)

## Workflow

- `/spec` interviews the user and writes or extends `docs/PLAN.md`.
- Work on one item from `docs/PLAN.md` at a time; tick it off when done.
- Small changes: do them directly. Larger ones: the **coder** subagent implements, the **reviewer** subagent checks before deploy/merge.
- Commits: Conventional Commits, e.g. `feat(projects): add project cards`. Committing on `main` is fine; branches are optional.
- Unclear requirement or two reasonable designs: ask the user. Small decisions go to `docs/decisions.md` (date – decision – reason).

## Tools

- **TypeScript LSP** (plugin `typescript-lsp`): use it first for definitions, references and type errors; fall back to Grep/Glob.
- **Context7** (MCP): fetch current library docs before writing code against their APIs. If it is not connected, say so.

## Guidelines

`docs/guidelines/coding.md`, `docs/guidelines/testing.md`.
