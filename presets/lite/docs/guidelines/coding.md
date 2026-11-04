# Coding guidelines

- TypeScript `strict` where TS is used. No `any`.
- Smallest thing that works: native HTML/CSS before JS, installed packages before new ones.
- Content (texts, project list) lives in data/content files, not hardcoded in components.
- Never render raw HTML from external input – always escape.
- Accessibility basics: semantic tags, alt text, visible focus, sufficient contrast.
- Optimize images; no unused dependencies.
- Names: English, descriptive; files kebab-case. Comments explain why, not what.
- Formatting and lint are enforced by tools (Prettier, ESLint); do not hand-format.
