Userscript codebase only.

## Project Structure

```text
Dev/
├── src/
│   ├── AlexQuant.ts   Userscript entry
│   ├── boot/          Init-context discovery + DOM-ready waiter
│   ├── backend/       Runtime orchestration, transport, persistence, computation
│   ├── frontend/      Page renderers, shared UI scaffolding, chart rendering
│   └── shared/        Cross-layer types, utilities, logging
├── .dist/             Built userscript output
├── node_modules/      Local userscript dependencies
└── package.json       Userscript tooling root
```

## Commands

```bash
cd Dev && npm run lint
cd Dev && npm run typecheck
cd Dev && npm run build
```

## Core Working Rules

- Use the language used by the user in conversational replies, unless the user explicitly requests another language. All code, identifiers, code comments, documentation, and persistent memory entries must be written in English.
- Always edit source files under `Dev/src/`.
- Before making changes, inspect the relevant source files and understand the local logic before editing.
- Before any time/timestamp/timezone-related change, first read `.docs/devPlan/regulation/Timezone.md`.
- When a contract, invariant, or workflow changes, update the related local docs in the same change.

## Validation

- After code changes, run `cd Dev && npm run lint && npm run typecheck && npm run build`.
## Shared Agent Skills

- The canonical shared catalog is `/Users/xuanbomiao/Code/0_devControl/agent-skills` on macOS and `D:\Code\0_devControl\agent-skills` on Windows. Do not infer its location relative to this project.
- Read `CATALOG.md` in that catalog and refer to workflows by canonical skill name; `skills/` is source, while `dist/` is generated host output.
- Codex discovers user skills in `~/.agents/skills` on macOS or `%USERPROFILE%\.agents\skills` on Windows, and project skills in `<project-root>/.agents/skills`.
- Claude Code discovers user skills in `~/.claude/skills` on macOS or `%USERPROFILE%\.claude\skills` on Windows, and project skills in `<project-root>/.claude/skills`.
- Git synchronization updates the catalog checkout only; it does not install discovery entries. Use `python3 scripts/install_skills.py --host <codex|claude> --mode symlink` on macOS and `py -3 scripts\install_skills.py --host <codex|claude> --mode copy --update` on Windows from the catalog root.
- Invoke a shared skill explicitly as `$skill-name` in Codex or `/skill-name` in Claude Code.
- A documented path or skill mention is not standing authorization to install, generate, commit, merge, rebase, push, deploy, or perform another mutation.
