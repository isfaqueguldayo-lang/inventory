# Hostinger VPS Deployment

## Requirements

- Hostinger VPS with a supported Node.js LTS release
- PostgreSQL reachable from the application host
- A domain pointed at the VPS

Create a dedicated PostgreSQL database and user. Keep PostgreSQL bound to
localhost if it runs on the same VPS; otherwise restrict network access to the
application server.

## Environment

Create a production environment file outside version control and configure:

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string, including `?schema=public` |
| `NEXTAUTH_SECRET` | Long random signing secret |
| `NEXTAUTH_URL` | Public HTTPS URL, for example `https://inventory.example.com` |
| `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD` | Initial platform Super Admin |
| `RESEND_API_KEY` / `EMAIL_FROM` | Optional password-reset email delivery |
| `BLOB_READ_WRITE_TOKEN` | Optional product image uploads |

Use `.env.example` as the template. Do not commit the production environment
file or expose it through the web server.

## Install and initialize

From the repository directory:

```bash
npm ci
npx prisma generate
npx prisma db push
npm run db:seed
npm run build
```

`db push` creates the initial PostgreSQL schema. Review and back up the database
before applying later schema changes; use versioned Prisma migrations for
ongoing production schema evolution. The seed creates the global roles and one
Super Admin only. It does not create sample shops or inventory data.

## Run the application

Run `npm run start` under a process manager such as systemd or PM2. Configure
the reverse proxy (for example, Nginx) to forward HTTPS traffic to the
application's local port and enable automatic TLS renewal. Keep the process
manager configured to restart the app after reboots and failures.

After signing in as the Super Admin, provision shops at `/super-admin`. Shop
Admins can then create Manager and Staff accounts from the shop's Users page.

## Existing data

The previous SQLite database is not migrated automatically. Before cutover,
export and transform any existing records into PostgreSQL with a valid shop
assignment for every tenant-scoped row. Do not run the old demo seed against a
production database.
