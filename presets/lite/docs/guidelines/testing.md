# Testing guidelines

- Test logic (helpers, data transforms, forms); markup and styling need no unit tests.
- Optional: one Playwright smoke test that the main pages load and links work.
- Tests are deterministic: no network, fixed clock.
- A bug fix starts with a failing test when the bug is in logic.
- Never delete or weaken a test to get green.
