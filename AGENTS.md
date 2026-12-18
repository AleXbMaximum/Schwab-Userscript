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

## Execution approval

- Default to reading source and reviewing diffs. Edits, handoffs, commits, pushes, PRs and tags do not authorize runs. Report what remains unverified.
- Before any check, test, install, generation, build, debug session, launch or packaging, ask for approval with the reason, smallest useful scope and host. A direct request covers that scope only. Do not repeat after each edit, retry, expand to a full suite or start a watcher without approval.
- Prefer local tools. Run shared checks once. For approved platform work, use the Mac for Apple targets and the Windows PC for Windows (`ssh mac` or `ssh win` from the other host). Match revisions and pending changes first. Report unavailable or mismatched hosts.
- GitHub Actions and other cloud runs need separate explicit approval for the run and target. Never fall back to the cloud automatically. Commands below are references. Keep release requirements intact and flag any missing evidence before release.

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

- From `Dev/`, choose the approved lint or type check. Build the userscript only when explicitly requested.
## Shared Agent Skills

- The shared skill catalog is `/Users/xuanbomiao/Code/0_devControl/agent-skills` on macOS and `D:\Code\0_devControl\agent-skills` on Windows; do not infer its location relative to this project. Its `CATALOG.md` lists the canonical skill names and the install, discovery and invocation rules.
- A documented path or skill mention is not standing authorization to install, generate, commit, merge, rebase, push, deploy, or perform another mutation.
