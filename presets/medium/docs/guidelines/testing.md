# Testing guidelines

- Test against requirement acceptance criteria in `docs/SPEC.md`; name tests after the requirement ID (e.g. `FR-4.3 prefix search finds "laptops"`).
- The coder writes the tests for a task and commits them together with the code; the reviewer checks that every acceptance criterion has a passing test.
- Levels (see spec): unit (pure rules and logic) · integration (real database, recorded third-party responses, API routes) · E2E with Playwright (main user flows).
- Paid/external APIs (LLMs, payments) are never called in automated tests: use recorded responses in `fixtures/`. Real calls only in an explicit opt-in script, run on request.
- Every feature that touches user data has a data-isolation test (another account gets 403/404).
- Tests must be deterministic: fixed clock, no network, no shared state between tests.
- A bug fix starts with a failing test that reproduces it.
- Never delete or weaken a test to get green; if a test is wrong, say why.
- Before a commit: the check command from `CLAUDE.md` must pass.
