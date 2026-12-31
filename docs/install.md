# Install

Three ways to run Colmeia, from a look at the screens to a company running on it. You need Node 22 and pnpm (`corepack enable`).

## See it with invented people

```bash
pnpm install
pnpm web:dev
```

Open the address in the terminal. With no server behind it, every screen shows an invented company. Nothing is saved, and there is no database, key or sign-in.

## Run it on your machine

Colmeia needs PostgreSQL (the tests run on version 17) and a Google sign-in client. In Google Cloud, create an OAuth client of type "Web application" with the redirect `http://localhost:3000/auth/google/callback`.

```bash
docker run -d --name colmeia-db -p 5432:5432 -e POSTGRES_PASSWORD=colmeia -e POSTGRES_DB=colmeia postgres:17

export DATABASE_URL=postgres://postgres:colmeia@localhost:5432/colmeia
export SESSION_SECRET=$(openssl rand -base64 32)
export FIELD_KEY_LOCAL=$(openssl rand -base64 32)
export ORG_NAME=Northwind
export GOOGLE_CLIENT_ID=...
export GOOGLE_CLIENT_SECRET=...
export GOOGLE_ALLOWED_DOMAINS=northwind.example
export ROLE_GRANTS=ana@northwind.example:people_team,ana@northwind.example:admin

pnpm build
pnpm start
```

The tables are created at the first start. Keep the value of `FIELD_KEY_LOCAL`: it opens what the database stores sealed, and without it those fields are lost. The server refuses it when `NODE_ENV` is `production`.

Open `http://localhost:3000` and sign in with the e-mail of `ROLE_GRANTS`. Whoever signs in from an allowed domain enters as an employee, and `ROLE_GRANTS` is the only source of the people team, payroll and admin roles.

At start, the server logs each part that is off and the setting that turns it on.

## Run it in production

### The six keys

Colmeia seals personal data before it reaches the database, with one AWS KMS key for each kind of data. All six are required, so nobody runs with salary or health data in the open.

| Setting | What it seals |
|---|---|
| `KMS_KEY_ARN_PERSONAL` | documents, address, phone, birth date and emergency contact |
| `KMS_KEY_ARN_PAY` | salary and its history |
| `KMS_KEY_ARN_HEALTH` | medical certificates and leaves |
| `KMS_KEY_ARN_SELF_DECLARED` | the diversity self-declaration |
| `KMS_KEY_ARN_DEVELOPMENT` | feedback, review drafts and the development plan |
| `KMS_KEY_ARN_LISTENING` | reports of the listening channel, on top of their end-to-end seal |

```bash
export AWS_REGION=us-east-1
for tier in PERSONAL PAY HEALTH SELF_DECLARED DEVELOPMENT LISTENING; do
  arn=$(aws kms create-key --description "colmeia $tier" --query KeyMetadata.Arn --output text)
  aws kms enable-key-rotation --key-id "$arn"
  echo "KMS_KEY_ARN_$tier=$arn"
done
```

Give the role that runs Colmeia `kms:GenerateDataKey` and `kms:Decrypt` on these six keys, and nothing else on them. Do not schedule the deletion of a key in use: what it sealed cannot be read again.

### The service

Build the image and run it behind HTTPS, with PostgreSQL in a private network:

```bash
docker build -t colmeia .
```

- `DATABASE_URL`, `BASE_URL` (the public `https` address), `SESSION_SECRET`, `ORG_NAME`, the Google settings, `ROLE_GRANTS`, `AWS_REGION` and the six keys are the minimum.
- Keep the secrets in the secret manager of your platform.
- On Amazon RDS, set `NODE_EXTRA_CA_CERTS=/etc/ssl/rds/global-bundle.pem`. The image already has the file.
- Add the redirect `<BASE_URL>/auth/google/callback` to the Google client.
- New tables are created at start, so back up the database before an update.

## First steps

1. Sign in with a `people_team` account and set the brand, the journeys and the policies in Settings. A text in square brackets, such as `[cole aqui ...]`, is waiting for your company's data, and the step cannot be approved while it is there.
2. Bring the people: see [people-import.md](people-import.md).
3. Turn on what you need, one part at a time, from [configuration.md](configuration.md): the AI, Slack ([slack-app.md](slack-app.md)), the careers page ([careers-pages.md](careers-pages.md)), signatures, WhatsApp and the access readers.
