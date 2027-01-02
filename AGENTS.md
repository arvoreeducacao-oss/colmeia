# Rules for agents working on Colmeia

This file and `docs/` are the shared memory of everyone who builds Colmeia, people and coding agents. Read them before every task.

## Before you start

1. Read `docs/contract.md`. It says what each module offers and what each side can call.
2. Read `docs/decisions.md`. A decision listed there is settled. Do not reopen it in code.
3. Check the open pull requests that touch the same folders as your task.

`.github/CODEOWNERS` says who reviews each folder.

## The contract

- A module reads people, teams and reporting lines only through `src/core`. Never query another module's tables.
- Sensitive fields are read only through `src/core/policy.ts`. Never decrypt or select them directly.
- A change to `src/core`, `src/db/migrations` or `docs/contract.md` is a contract change. Open it as its own pull request and wait for a code owner to approve it.

## Data rules

Write everything as if anyone could read it.

- No personal data of real people: no names, emails, documents, salaries, transcripts or screenshots. Tests and examples use invented people.
- Nothing of one company: no company name, tax id, domain, supplier, internal tool, internal URL or channel name. Whatever changes from company to company is configuration, listed in `docs/configuration.md`, or a text the people team edits on screen.
- No secrets and no tokens.
- Sensitive data lives only in the database, encrypted per tier (see `docs/architecture.md`). Logs never contain field values of a tier above `general`.
- A security problem never goes in an issue or a pull request. See `SECURITY.md`.

## Code rules

- TypeScript, English everywhere: files, identifiers, logs, tests, commit messages and pull requests.
- No code comments.
- Text that people read on screen is Brazilian Portuguese and lives in the web i18n files.
- The inbox, conversations, people, time off, office, tracks, apps, settings, search and writing have their own drawings in `web/src/ui/bar-icons.tsx`. Use them on the phone and on the computer, never the Phosphor icon for the same thing.
- Every other icon with a drawing in `web/src/ui/icon-drawings.ts` comes from `web/src/ui/icons.tsx`. Phosphor stays for what has no drawing: arrows, carets, plus, check, close and brand logos.
- Every pull request has tests for the behavior it adds. Run `pnpm lint` and `pnpm test` before you push.
- The CI starts the real server with fictional settings and no network (`pnpm boot:check`, needs `TEST_DATABASE_URL`). A new integration gets its fictional setting in `src/boot-check/settings.ts`.
- Small pull requests. Merge when the CI is green.
