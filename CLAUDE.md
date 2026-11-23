# {{PROJECT_NAME}}

{{ONE_LINE_DESCRIPTION}}. The full specification is `docs/SPEC.md` – it is the single source of truth for scope and requirements. Read the relevant section before starting any task; do not rely on memory of it.

## Hard constraints

<!-- Replace with the project's non-negotiable rules. Defaults that fit most projects: -->
- Never read, write or print real secrets: `.env`, `.env.*` (except `.env.example`), key files. Secrets only come from environment variables.
- Commits and PR descriptions carry no AI attribution: no `Co-Authored-By: Claude`, no "Generated with Claude Code" lines. The author is the human git user.
- UI texts and user-facing errors are in {{UI_LANGUAGE}}, kept in resource files (not in components). Code, comments, commits, docs are English.
- Thresholds, limits, prices and other tunables are configuration, never hardcoded.
- Do not implement anything the spec marks "after MVP" / out of scope.

## Stack and layout

{{STACK}}

```
{{DIRECTORY_LAYOUT}}
docs/           SPEC.md, tasks/, decisions.md, questions.md, guidelines/
```

{{LAYERING_RULES, e.g. "Business logic lives in packages/core; route handlers stay thin."}}

## Commands

```
pnpm install
pnpm dev
```

**Check command** (agents and skills run it before every commit; the only place to change it): `pnpm lint && pnpm typecheck && pnpm test`

(Update this section as the scripts are actually created. The Stop hook runs the `typecheck` and `test:fast`/`test` scripts from package.json when they exist, with the package manager of the lockfile.)

## Workflow

Work is done per stage (spec "Stages" section) and per requirement ID (e.g. `FR-x.y`; add your own prefixes).

1. **planner** splits a requirement into atomic tasks `S<stage>-T<n>` in `docs/tasks/s<stage>-<id>.md`, each with its own tests. Wait for the user to approve the plan.
2. **coder** implements one task at a time with its tests, one commit per task (code + tests).
3. **qa** runs once per requirement, after its last task: runs the suite and checks every acceptance criterion is covered; gaps go back to the coder.
4. **reviewer** reviews the whole branch before the merge request.

Use `/agents` roles via subagents; do not skip qa for logic changes. At stage 0 only coder + qa are used. `/spec` interviews the user and writes or extends `docs/SPEC.md`; `/run-stage <stage|ID>` drives the whole loop; `/prepare-mr` gets a branch ready for review.

## When to stop and ask

Stop and ask the user (do not guess) when: the spec is unclear or contradicts reality; two reasonable designs exist; a change touches scope, security, data model or cost; a new dependency is needed. Use this template in `docs/questions.md` and in chat:

```
Problem:
Options (pros/cons):
Recommendation:
What is blocked:
```

Small decisions that do not need approval go to `docs/decisions.md` (date, decision, reason, one line each).

## Git

`main` stable (finished stages only, tagged) · `develop` integration, must always build and pass tests · `feat/<id>-<slug>` short branches from fresh `develop` (e.g. `feat/fr-4-3-search`), one per requirement or a complete part of it; `chore/<slug>` for setup work.
One commit per atomic task, Conventional Commits with task id: `feat(search): tsvector migration (S3-T12)`.
One MR per branch into `develop`, ideally under 400–500 changed lines, regular merge commit; do not rebase. Push only to your own branch; never to `main`/`develop`; never force-push shared branches. Merges are done by humans.

## Tools

- **TypeScript LSP** (plugin `typescript-lsp`, enabled in `.claude/settings.json`): use it first to find definitions, references/callers and type errors; fall back to Grep/Glob for text search, non-TS files, or when the LSP is not available (say so).
- **Context7** (MCP): fetch current library docs with Context7 before writing code against their APIs. Do not rely on remembered APIs. If it is not connected, say so.

## Guidelines

Short rules live in `docs/guidelines/`: `coding.md`, `testing.md` (add domain-specific ones as needed). Follow them; if a rule is wrong or blocks you, ask.
