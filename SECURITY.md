# Security

Colmeia holds salaries, health data and reports of harassment. Please tell us about a problem in private, never in an issue or a pull request.

## Report a vulnerability

Open a private report in the **Security** tab of this repository ("Report a vulnerability"). Say what an attacker can do, the steps to reproduce it and the version or commit you tested. Use invented data only.

We read every report and tell you when the fix is out.

## Supported version

Only the latest commit of `main` gets fixes.

## If you run Colmeia

- Keep it behind your company network or an access proxy. Only the routes under `/public`, `/careers` and `/hooks` are meant to be reached from outside.
- Use the key management service in production. `FIELD_KEY_LOCAL` is for a developer machine and the server refuses it when `NODE_ENV` is `production`.
- Turn on the audit copy (`AUDIT_COPY_BUCKET`) with object lock.
- `docs/architecture.md` explains the tiers, the keys and the sealed listening channel.
