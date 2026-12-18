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

## Local development

Run focused local checks, tests, code generation, development builds and debugging as needed without asking, including retries after fixes. Both `ssh win` and `ssh mac` count as local. Skip duplicate runs.
Ask before cloud runs, full suites, installs, release work or external changes unless already authorized. See [local development](docs/local-development.md) for commands and limits.

## Core Working Rules

- Use the language used by the user in conversational replies, unless the user explicitly requests another language. All code, identifiers, code comments, documentation, and persistent memory entries must be written in English.
- Always edit source files under `Dev/src/`.
- Before making changes, inspect the relevant source files and understand the local logic before editing.
- Before any time/timestamp/timezone-related change, first read `.docs/devPlan/regulation/Timezone.md`.
- When a contract, invariant, or workflow changes, update the related local docs in the same change.

## Shared Agent Skills

- The shared skill catalog is `/Users/xuanbomiao/Code/0_devControl/agent-skills` on macOS and `D:\Code\0_devControl\agent-skills` on Windows; do not infer its location relative to this project. Its `CATALOG.md` lists the canonical skill names and the install, discovery and invocation rules.
- A documented path or skill mention is not standing authorization to install, commit, merge, rebase, push, deploy, or modify external state.
