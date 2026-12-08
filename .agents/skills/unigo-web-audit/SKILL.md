---
name: unigo-web-audit
description: Audit the UniGO web application for defects and interaction problems that lead to user mistakes, failed tasks, lost work, or confusing recovery. Use when asked to inspect, audit, or troubleshoot the website from a user's point of view; distinguish confirmed defects from risks and do not modify the product unless asked.
metadata:
  short-description: Audit UniGO for user-facing bugs
---

# UniGO Web Audit

Audit the UniGO system as a student or administrator trying to complete a real task. Find defects that make a reasonable action easy to get wrong, silently fail, lose data, produce an unexpected result, or leave the user unsure how to recover. Treat human error as a design and system-resilience problem; do not blame users for predictable mistakes.

## Project context

- Frontend pages and browser JavaScript live in `frontend/`.
- The backend is Node.js and Express under `backend/src/`, with MariaDB access through `mysql2`, server-side sessions, REST endpoints, and Socket.IO chat.
- Shared contracts and system behavior are described in `docs/api-contract.md`, `docs/architecture.md`, and `docs/database-schema.md`. Check relevant pages and tests before drawing conclusions.
- Keep existing API contracts, DOM selectors, script load order, session and CSRF protections, database safeguards, and migration checksums intact when recommending a fix.

## Audit workflow

1. **Set the scope.** Use the pages, flows, roles, devices, and environments the user specified. If scope is broad, start with high-impact journeys visible in the project and report what was covered. Ask only when missing context prevents a meaningful audit; continue independent inspection meanwhile.
2. **Map a task to its full path.** Follow each relevant journey from entry point through form/UI state, client validation, request, server validation and authorization, persistence, and user-visible confirmation or recovery. Trace code and existing tests; use a browser or running local app when available and appropriate.
3. **Look for error-prone interactions.** Check whether the system helps users avoid and recover from:
   - unclear labels, choices, field requirements, defaults, or irreversible actions;
   - missing, late, contradictory, or inaccessible validation and error messages;
   - duplicate submission, stale state, race conditions, optimistic updates that do not roll back, or unclear loading states;
   - lost form input, drafts, uploads, or progress after errors, refreshes, navigation, or session expiry;
   - confusing authentication, permissions, CSRF failures, or expired-session recovery;
   - destructive actions without a clear consequence, confirmation where warranted, or a practical undo/recovery path;
   - keyboard, focus, small-screen, contrast, language, date/time, and assistive-technology barriers that can cause a mistaken action;
   - mismatches among frontend assumptions, API responses, backend rules, and stored data.
4. **Verify each finding.** Seek a concrete reproduction path and supporting code, test, or observed behavior. Check plausible alternate explanations. Label an unverified concern as a risk or question, not a confirmed bug. Do not infer a defect from visual preference alone.
5. **Report by user impact.** Put the highest-impact findings first. For each finding include severity, affected journey, reproduction steps or triggering condition, actual versus expected behavior, user consequence, evidence with file and line references (or browser observation), and a focused repair direction. Explain coverage and limitations briefly.

## Severity guide

- **Critical:** a common path exposes or corrupts sensitive data, causes broad data loss, or blocks essential use for most users, with no workable recovery.
- **High:** a core task is blocked or data/work is lost for a meaningful group of users; a workaround is difficult or unclear.
- **Medium:** a task can be completed but predictable mistakes, retries, or support needs are likely, or recovery is awkward.
- **Low:** limited friction or a narrow edge case with an easy workaround and no meaningful loss.

Use the severity that matches demonstrated impact and reach. Do not inflate severity for hypothetical outcomes.

## Boundaries

- Audit and report by default. Do not change product code, database contents, user accounts, external services, or production state unless the user asked for that action.
- Do not use real user credentials or destructive actions to test. Prefer static tracing, isolated fixtures, and read-only checks; ask before an action that could affect real data.
- Do not run tests, migrations, load tests, or other commands with side effects unless requested. Inspect existing test coverage and report which checks were actually run.
- Never expose passwords, session secrets, tokens, personal data, or raw database dumps in findings or command output.
- Separate verified defects from suspected risks, and state environmental or coverage limits that affect confidence.

## Finding format

### [Severity] Short description

- **Journey:** …
- **Reproduction:** …
- **Observed:** …
- **Expected:** …
- **Impact:** …
- **Evidence:** `[path/to/file.js:line]` …
- **Repair direction:** …

If no confirmed defects are found, say so plainly, list the journeys and evidence inspected, and call out any unverified risks separately.
