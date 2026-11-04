# {{PROJECT_NAME}} – Specification

Replace this file with the real spec. The agents and skills expect:

- **Requirements with IDs** (e.g. `FR-1.2`, `DATA-3`), each with **acceptance criteria** – planner, qa and reviewer map tests to them.
- A **Stages** section: stages (0 = setup, 1, 2, …), the requirements in each, and a transition criterion.
- **Testing levels** (unit / integration / E2E) and what belongs where.
- Items marked **after MVP** are never implemented.

## Stages

| Stage | Requirements | Transition criterion |
|-------|--------------|----------------------|
| 0     | setup        | `pnpm lint && pnpm typecheck && pnpm test` green |
