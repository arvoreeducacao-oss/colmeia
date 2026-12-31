<p align="center"><img src="web/public/assets/apple-touch-icon.png" alt="Colmeia logo" width="96"></p>

<h1 align="center">Colmeia</h1>

<p align="center"><b>People operations where AI agents run the steps and people approve what matters.</b></p>

<p align="center">
  <a href="../../releases/download/demo/demo.mp4"><img src="assets/demo-cover.jpg" alt="Watch the Colmeia video" width="720"></a>
</p>

- **Hiring.** Agents write the opening, read the applications and schedule the interviews, and the people team chooses where a person must approve.
- **Arrivals and exits.** Documents, contract, e-mails, equipment and accesses, prepared in order for the people team to approve.
- **The everyday.** Time off, goals, reviews, development plans, training, policies and the org chart.
- **A safe place to speak.** Reports to the listening channel are sealed end to end, and only the chosen recipients can open them.
- **Data in tiers.** Salary, health and personal data are encrypted with separate keys, and each reading is recorded.

The screens are in Brazilian Portuguese and follow Brazilian labor rules.

## Run it

With Node.js 22 or newer and pnpm 10:

```bash
pnpm install
pnpm web:dev
```

Open the address in the terminal. It shows an invented company and needs no database, key or sign-in. To run it for real, follow [the install guide](docs/install.md).

More: [architecture](docs/architecture.md), [configuration](docs/configuration.md), [security](SECURITY.md), [rules for contributors](AGENTS.md).

## License

[MIT](LICENSE)
