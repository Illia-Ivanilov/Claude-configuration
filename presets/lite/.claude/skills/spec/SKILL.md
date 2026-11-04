---
name: spec
description: Interviews the user about the project and writes docs/PLAN.md (pages/features with "done when") plus fills the CLAUDE.md placeholders. Asks follow-up rounds until the plan is enough to start building. Use when the user says "/spec", "write the plan", "let's define the project".
argument-hint: "[short project idea]"
disable-model-invocation: true
---

# spec

Turn the user's idea into `docs/PLAN.md` that the coder can build from. You interview, analyze, and write; you do not write code. Keep it light: this is a small project.

Talk to the user in their language. Write `docs/` and `CLAUDE.md` in English, quoting site texts in the site's language.

## 0. Start

- If `docs/PLAN.md` already has real items (not `{{…}}` placeholders), read it and `CLAUDE.md` and go to step 2 to fill the gaps.
- Otherwise ask one open question (skip it if `$ARGUMENTS` already covers it): what the project is, who it is for, what it should achieve, and anything already decided (stack, hosting, deadline, sites they like).

## 1. Analyze

After each answer, update a checklist (keep it to yourself) with each item **known**, **assumed** or **open**:

1. Goal and audience: who visits (recruiters, clients…), what they should do (contact, download CV…).
2. Pages/sections and what each shows.
3. Content: texts, projects list, photos, CV – who provides them, what is missing.
4. Look and feel: references, colors, dark mode, animations, branding.
5. Languages of the site.
6. Interactive parts: contact form (where do messages go?), filters, blog, CMS.
7. Stack and hosting: framework or plain HTML, free hosting (GitHub Pages, Vercel, Netlify…), domain.
8. Must-haves: SEO, analytics, accessibility, performance, mobile.
9. Deadline and out of scope.

## 2. Ask in rounds

- One round = at most 5 questions, most blocking first.
- Every question comes with your recommended answer or 2–4 options, so the user can reply "ok" or pick one. Use the AskUserQuestion tool when options are clear-cut.
- Decide small things yourself and state them as assumptions instead of asking.
- After each round: a 2–3 line summary, then the next round. After 3 rounds, offer to proceed with your assumptions.

## 3. Readiness check

Stop when every checklist item is known, assumed (the user saw it) or not applicable, and every plan item has a clear "Done when". Show the outline and ask the user to confirm or correct it.

## 4. Write

- `docs/PLAN.md`: goal and audience (2–3 lines), stack and hosting, pages/features as `- [ ]` items each with "Done when: …", content checklist (what the user still has to provide), out of scope.
- Fill the `{{…}}` placeholders in `CLAUDE.md` (description, stack, directory layout).
- Accepted assumptions → `docs/decisions.md` (date – decision – reason).
- Do not commit; tell the user which files changed.

## 5. Next step

Tell the user: review `docs/PLAN.md`, commit it, then ask Claude to build the first item (or "use the coder agent for item 1").
