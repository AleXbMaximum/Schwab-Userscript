# Local development

## Action

Choose the smallest local check that can answer the question. A documentation edit may only need a diff and link review.

- Run relevant lint, type, design and architecture checks, unit tests, integration tests with isolated fixtures, development builds and debugging without asking. Regenerate affected local code or bindings when needed.
- Use existing tools and dependencies. A temporary development server, simulator or debug process is fine when isolated. Stop processes you started when finished. Leave existing sessions alone.
- Both personal machines are local, including `ssh win` and `ssh mac`. Use Windows for Windows behavior and the Mac for Apple targets. Compare the revision and relevant working changes before relying on a result from the other machine. If they differ, report the gap and preserve both worktrees.
- Run shared checks once. After a fix, rerun the affected cases without asking. Skip unchanged checks, blind retries and duplicate platform runs. Editing, committing, pushing or tagging does not require a full pass.

## Limits

Ask once for the specific scope below if the user has not already authorized it. Give the reason, target and material cost or side effect. A direct request covers that scope. A routine local failure does not require fresh approval to investigate or retest.

- Full suites, unusually long or resource-intensive jobs, and watchers left running after the task.
- Installing software or dependencies, replacing a running app, disrupting another session, physical device operations, release builds, signing, packaging, publishing or deployment.
- Paid APIs, private production data, live transactions, external writes and destructive actions. Use fixtures and disposable resources for routine tests.
- GitHub Actions and other cloud runs require explicit authorization for the target and run, including reruns. Never dispatch automatically when a host is unavailable or a local test fails.
- Commit only on an explicit request in the current message. Push only when requested. Local test permission does not authorize either.

## Verify

Report what ran, the host, the result and any meaningful gaps. Preserve release checks and identify missing evidence before release.

## Project commands

Choose the affected lint or type check. Build the userscript locally when needed. Run each example from the repository root. Keep release packaging separate.

```bash
cd Dev && npm run lint
cd Dev && npm run typecheck
cd Dev && npm run build
```
