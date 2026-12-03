# Coding guidelines

- TypeScript `strict`. No `any` (use `unknown` + schema parse). No non-null `!` without a comment.
- TypeScript: every promise is awaited or returned (no floating promises); no `as` casts to silence the compiler (narrow or parse instead); `switch` over a union ends with an exhaustiveness check (`x satisfies never`).
- Errors are never swallowed: no empty `catch`; a `catch` either handles the error, adds context and rethrows, or turns it into the API error shape. No `?? []` / `|| ''` defaults that hide a failed call.
- Validate all external input with schemas (API bodies, third-party responses, model output, env).
- Business logic in a framework-free core package (pure, testable). Route handlers: parse → call core → return. Workers: jobs call core.
- API errors have one shape, e.g. `{ code, message, details? }`; every user-data query is filtered by owner.
- Jobs are idempotent (safe to re-run) and have deadlines/retries.
- Money/limits/thresholds come from config, not constants.
- UI texts live in resource files. Never render raw HTML from external or model output – always escape.
- External services only through thin modules/interfaces; never call them directly from components.
- Dependencies: prefer what is already installed and the standard library; ask before adding a new package.
- Names: English, descriptive; files kebab-case; one export concept per file. Comments explain why, not what.
- Formatting and lint are enforced by tools (Prettier, ESLint); do not hand-format.
- Migrations only via the migration tool; never edit an applied migration.
